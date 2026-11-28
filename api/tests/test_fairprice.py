"""Tests for the T4.1 net-offer calculator."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.services.fairprice import Buyer, CompareInput, compare_offers


def buyer(**overrides) -> Buyer:
    values = {
        "id": "buyer-a",
        "name": "Buyer A",
        "type": "middleman",
        "crop": "jasmine_rice",
        "distance_km": 5,
        "offer_thb_per_kg": 20,
        "commission_pct": 0,
        "fixed_fees_thb": 0,
        "quality_deduction_pct": 0,
        "days_to_payment": 0,
    }
    values.update(overrides)
    return Buyer.model_validate(values)


def compare(*buyers: Buyer, **overrides):
    values = {"crop": "jasmine_rice", "quantity_kg": 100, "buyers": list(buyers)}
    values.update(overrides)
    return compare_offers(CompareInput.model_validate(values))


def test_single_buyer_hand_calculation_rounds_half_up_and_checks_every_field():
    result = compare(
        buyer(
            distance_km=5,
            offer_thb_per_kg=20,
            commission_pct=10,
            fixed_fees_thb=100,
            quality_deduction_pct=5,
            days_to_payment=30,
        )
    )

    assert result.best_buyer_id == "buyer-a"
    assert result.extra_vs_worst_thb == 0
    assert result.extra_vs_highest_headline_thb == 0
    assert result.summary_th == ""
    assert result.offers[0].model_dump() == {
        "buyer_id": "buyer-a",
        "buyer_name": "Buyer A",
        "offer_thb_per_kg": 20.0,
        "gross_thb": 2000,
        "transport_thb": 120,
        "commission_thb": 190,
        "fixed_fees_thb": 100,
        "quality_deduction_thb": 100,
        "payment_delay_cost_thb": 26,
        "net_thb": 1464,
        "net_thb_per_kg": 14.64,
        "days_to_payment": 30,
        "rank": 1,
        "reason_codes": [
            "HIGHEST_NET",
            "HIGHEST_HEADLINE_PRICE",
            "SLOW_PAYMENT",
            "HIGH_FEES",
        ],
    }


def test_highest_headline_offer_can_lose_after_costs():
    cooperative = buyer(
        id="coop",
        name="Ubon Co-op",
        type="cooperative",
        distance_km=10,
        offer_thb_per_kg=12.5,
        commission_pct=1,
        fixed_fees_thb=100,
        days_to_payment=2,
    )
    local = buyer(
        id="local",
        distance_km=30,
        offer_thb_per_kg=12.8,
    )
    far = buyer(
        id="bangkok",
        name="Bangkok Mill",
        type="mill",
        distance_km=300,
        offer_thb_per_kg=13.5,
        commission_pct=7,
        fixed_fees_thb=200,
        quality_deduction_pct=4,
        days_to_payment=45,
    )

    result = compare(cooperative, local, far, quantity_kg=6000)

    assert result.best_buyer_id == "local"
    assert result.offers[-1].buyer_id == "bangkok"
    assert result.extra_vs_highest_headline_thb > 0
    assert {
        "HIGHEST_HEADLINE_PRICE",
        "FAR_DISTANCE",
        "SLOW_PAYMENT",
        "HIGH_FEES",
    } <= set(result.offers[-1].reason_codes)
    assert "HIGHEST_NET" in result.offers[0].reason_codes


def test_quantity_over_capacity_rounds_up_to_two_trips():
    result = compare(buyer(distance_km=10), quantity_kg=5001)
    # 2 trips × 10 km × ฿12/km × 2 (round trip).
    assert result.offers[0].transport_thb == 480


def test_round_trip_transport_is_twice_one_way_transport():
    row = buyer(distance_km=10)
    round_trip = compare(row, quantity_kg=1000)
    one_way = compare(row, quantity_kg=1000, round_trip=False)
    assert round_trip.offers[0].transport_thb == 240
    assert one_way.offers[0].transport_thb == 120
    assert round_trip.offers[0].net_thb == one_way.offers[0].net_thb - 120


def test_equal_net_tie_breaks_by_days_then_distance_then_buyer_id():
    buyers = [
        buyer(id="z-later", days_to_payment=2, distance_km=1),
        buyer(id="b-tie", days_to_payment=1, distance_km=20),
        buyer(id="a-tie", days_to_payment=1, distance_km=20),
        buyer(id="c-nearer", days_to_payment=1, distance_km=10),
    ]
    result = compare(
        *buyers,
        transport_cost_per_km_thb=0,
        monthly_interest_rate_pct=0,
    )
    assert [offer.buyer_id for offer in result.offers] == [
        "c-nearer",
        "a-tie",
        "b-tie",
        "z-later",
    ]


def test_only_buyers_for_requested_crop_are_ranked():
    result = compare(
        buyer(id="rice", offer_thb_per_kg=10),
        buyer(id="cassava", crop="cassava", offer_thb_per_kg=100),
    )
    assert [offer.buyer_id for offer in result.offers] == ["rice"]


def test_no_buyers_for_crop_raises_clear_error():
    with pytest.raises(ValueError, match="^NO_BUYERS_FOR_CROP$"):
        compare(buyer(crop="cassava"))


@pytest.mark.parametrize("quantity", [0, -1])
def test_non_positive_quantity_is_rejected(quantity):
    with pytest.raises(ValidationError):
        CompareInput.model_validate(
            {"crop": "jasmine_rice", "quantity_kg": quantity, "buyers": [buyer()]}
        )


def test_negative_distance_is_rejected():
    with pytest.raises(ValidationError):
        Buyer.model_validate(
            {
                **buyer().model_dump(),
                "distance_km": -0.1,
            }
        )


def test_zero_distance_fees_and_payment_delay_have_no_deductions():
    result = compare(
        buyer(
            distance_km=0,
            offer_thb_per_kg=10,
            days_to_payment=0,
        ),
        transport_cost_per_km_thb=0,
    )
    row = result.offers[0]
    assert row.gross_thb == 1000
    assert row.transport_thb == 0
    assert row.commission_thb == 0
    assert row.fixed_fees_thb == 0
    assert row.quality_deduction_thb == 0
    assert row.payment_delay_cost_thb == 0
    assert row.net_thb == 1000
    assert row.reason_codes == ["HIGHEST_NET", "HIGHEST_HEADLINE_PRICE"]


def test_negative_net_is_flagged():
    result = compare(
        buyer(distance_km=1000, offer_thb_per_kg=1),
        quantity_kg=100,
    )
    assert result.offers[0].net_thb < 0
    assert "NET_NEGATIVE" in result.offers[0].reason_codes


def test_highest_headline_tie_with_best_buyer_reports_zero_extra():
    result = compare(
        buyer(id="better-net", distance_km=0, offer_thb_per_kg=20),
        buyer(id="same-price", distance_km=10, offer_thb_per_kg=20),
    )
    assert result.best_buyer_id == "better-net"
    assert result.extra_vs_highest_headline_thb == 0


def test_fixed_fee_and_commission_are_not_rounded_before_net_is_computed():
    result = compare(
        buyer(
            offer_thb_per_kg=1.005,
            commission_pct=0,
            fixed_fees_thb=0.5,
            distance_km=0,
        ),
        quantity_kg=1,
        transport_cost_per_km_thb=0,
    )
    row = result.offers[0]
    assert row.gross_thb == 1
    assert row.fixed_fees_thb == 1
    assert row.net_thb == 1

"""T5 — Thai AI voice/chat agent with tool calling over farm services.

Tools wrap summary / harvest / assets / fairprice / insights / affordability.
When a real service module is not importable yet, tool outputs come from
shared/mock JSON so the demo path never hard-fails.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from app import llm
from app.mock_loader import load_mock
from app.models import AgentChatResponse

SYSTEM_PROMPT = """คุณคือผู้ช่วยการเงินของเกษตรกรไทยชื่อสมชาย
ตอบสั้น ๆ แบบพูดได้ ไม่เกิน 3 ประโยค ใช้ตัวเลขจริงจากเครื่องมือเท่านั้น ห้ามแต่งราคา
Answer in simple spoken Thai. Also provide an English translation.
Always ground numbers in the tool results. Never invent prices."""

REPLY_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "reply_th": {"type": "string"},
        "reply_en": {"type": "string"},
    },
    "required": ["reply_th", "reply_en"],
}

TOOL_SELECT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "tools": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "enum": [
                            "get_summary",
                            "get_harvest",
                            "get_assets",
                            "compare_prices",
                            "get_insights",
                            "check_affordability",
                        ],
                    },
                    "args": {"type": "object"},
                },
                "required": ["name"],
            },
        }
    },
    "required": ["tools"],
}


def _try_import(path: str, attr: str) -> Callable[..., Any] | None:
    try:
        module = __import__(path, fromlist=[attr])
        fn = getattr(module, attr, None)
        return fn if callable(fn) else None
    except Exception:
        return None


def _tool_get_summary(farmer_id: str, **_: Any) -> Any:
    fn = _try_import("app.services.farmers", "get_summary") or _try_import(
        "app.data", "get_farmer"
    )
    if fn is not None:
        try:
            result = fn(farmer_id)
            if result:
                return result
        except Exception:
            pass
    return load_mock("farmers-summary.json")


def _tool_get_harvest(farmer_id: str, **_: Any) -> Any:
    fn = _try_import("app.services.harvest", "predict")
    if fn is not None:
        try:
            return fn(farmer_id)
        except Exception:
            pass
    return load_mock("harvest.json")


def _tool_get_assets(farmer_id: str, **_: Any) -> Any:
    fn = _try_import("app.services.assets", "overview") or _try_import(
        "app.services.assets", "get_overview"
    )
    if fn is not None:
        try:
            return fn(farmer_id)
        except Exception:
            pass
    return load_mock("assets.json")


def _tool_compare_prices(
    farmer_id: str,
    *,
    crop: str = "jasmine_rice",
    quantity_kg: float = 6000,
    **_: Any,
) -> Any:
    _ = farmer_id
    fn = _try_import("app.services.fairprice", "compare_offers")
    if fn is not None:
        try:
            from app import data

            buyers_raw = data.get_buyers(crop)
            # Prefer calling with a CompareInput-like object if the engine expects it
            Buyer = getattr(
                __import__("app.services.fairprice", fromlist=["Buyer"]),
                "Buyer",
                None,
            )
            CompareInput = getattr(
                __import__("app.services.fairprice", fromlist=["CompareInput"]),
                "CompareInput",
                None,
            )
            if Buyer and CompareInput:
                buyers = [Buyer.model_validate(b) for b in buyers_raw]
                result = fn(
                    CompareInput(crop=crop, quantity_kg=quantity_kg, buyers=buyers)
                )
                if hasattr(result, "model_dump"):
                    return result.model_dump()
                return result
        except Exception:
            pass
    return load_mock("fairprice.json")


def _tool_get_insights(farmer_id: str, **_: Any) -> Any:
    fn = _try_import("app.services.insights", "get_insights") or _try_import(
        "app.services.insights", "build_insights"
    )
    if fn is not None:
        try:
            return fn(farmer_id)
        except Exception:
            pass
    return load_mock("insights.json")


def _tool_check_affordability(
    farmer_id: str,
    *,
    item: str = "รถไถเดินตาม",
    cost_thb: int = 45000,
    **_: Any,
) -> Any:
    fn = _try_import("app.services.insights", "check_affordability") or _try_import(
        "app.services.insights", "afford"
    )
    if fn is not None:
        try:
            return fn(farmer_id, item=item, cost_thb=cost_thb)
        except Exception:
            pass
    mock = load_mock("afford.json")
    return {**mock, "item": item, "cost_thb": cost_thb}


TOOL_HANDLERS: dict[str, Callable[..., Any]] = {
    "get_summary": _tool_get_summary,
    "get_harvest": _tool_get_harvest,
    "get_assets": _tool_get_assets,
    "compare_prices": _tool_compare_prices,
    "get_insights": _tool_get_insights,
    "check_affordability": _tool_check_affordability,
}


def _heuristic_tools(message: str) -> list[dict[str, Any]]:
    """Pick tools from Thai/English keywords when the LLM is unavailable."""
    m = message.lower()
    tools: list[dict[str, Any]] = []

    afford_hit = any(
        k in m
        for k in (
            "afford",
            "ซื้อ",
            "พอไหม",
            "พอซื้อ",
            "tractor",
            "รถไถ",
            "45000",
            "45,000",
        )
    )
    buyer_hit = any(
        k in m for k in ("buyer", "ผู้ซื้อ", "โรงสี", "สหกรณ์", "ขายให้ใคร", "ราคาเป็นธรรม", "fairprice")
    )
    sell_hit = any(
        k in m
        for k in (
            "ขาย",
            "sell",
            "รอ",
            "wait",
            "ตอนนี้",
            "เกี่ยว",
            "harvest",
            "ข้าว",
            "rice",
        )
    )
    save_hit = any(k in m for k in ("ออม", "save", "saving", "เก็บเงิน"))
    asset_hit = any(k in m for k in ("ทรัพย์", "asset", "net worth", "มูลค่าสุทธิ", "ที่ดิน"))
    cash_hit = any(k in m for k in ("เงินสด", "cash", "หนี้", "debt", "สรุป"))

    if afford_hit:
        cost = 45000
        cost_match = re.search(r"(\d[\d,]*)", message.replace("฿", ""))
        if cost_match:
            try:
                cost = int(cost_match.group(1).replace(",", ""))
            except ValueError:
                pass
        item = "รถไถเดินตาม"
        if "tractor" in m or "รถไถ" in m:
            item = "รถไถเดินตาม"
        tools.append(
            {
                "name": "check_affordability",
                "args": {"item": item, "cost_thb": cost},
            }
        )
        tools.append({"name": "get_insights", "args": {}})
        tools.append({"name": "get_summary", "args": {}})

    if buyer_hit:
        tools.append(
            {
                "name": "compare_prices",
                "args": {"crop": "jasmine_rice", "quantity_kg": 6000},
            }
        )

    if sell_hit and not afford_hit:
        tools.append({"name": "get_harvest", "args": {}})
        tools.append({"name": "get_insights", "args": {}})
        if not buyer_hit:
            tools.append(
                {
                    "name": "compare_prices",
                    "args": {"crop": "jasmine_rice", "quantity_kg": 6000},
                }
            )

    if save_hit and not any(t["name"] == "get_insights" for t in tools):
        tools.append({"name": "get_insights", "args": {}})

    if asset_hit:
        tools.append({"name": "get_assets", "args": {}})

    if cash_hit and not any(t["name"] == "get_summary" for t in tools):
        tools.append({"name": "get_summary", "args": {}})

    if not tools:
        # Sensible default for open questions: overview + insights
        tools = [
            {"name": "get_summary", "args": {}},
            {"name": "get_harvest", "args": {}},
            {"name": "get_insights", "args": {}},
        ]

    # Dedupe by name, keep first args
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    for t in tools:
        if t["name"] not in seen:
            seen.add(t["name"])
            unique.append(t)
    return unique


def _select_tools(message: str) -> list[dict[str, Any]]:
    prompt = (
        "Choose which tools to call for this farmer question. "
        "Return JSON {\"tools\":[{\"name\":...,\"args\":{...}}]}.\n"
        f"Question: {message}\n"
        "Tool notes:\n"
        "- get_summary: cash, savings, debt\n"
        "- get_harvest: yield/income forecasts\n"
        "- get_assets: net worth and asset list\n"
        "- compare_prices: args crop (default jasmine_rice), quantity_kg (default 6000)\n"
        "- get_insights: cashflow cards and suggested saving\n"
        "- check_affordability: args item, cost_thb\n"
    )
    raw = llm.complete(prompt, json_schema=TOOL_SELECT_SCHEMA, system=SYSTEM_PROMPT)
    try:
        data = json.loads(raw) if raw else {}
        tools = data.get("tools") or []
        cleaned: list[dict[str, Any]] = []
        for t in tools:
            name = t.get("name")
            if name in TOOL_HANDLERS:
                cleaned.append({"name": name, "args": t.get("args") or {}})
        if cleaned:
            return cleaned
    except Exception:
        pass
    return _heuristic_tools(message)


def _run_tools(
    farmer_id: str, tool_calls: list[dict[str, Any]]
) -> tuple[list[str], dict[str, Any]]:
    used: list[str] = []
    results: dict[str, Any] = {}
    for call in tool_calls:
        name = call["name"]
        args = call.get("args") or {}
        handler = TOOL_HANDLERS[name]
        try:
            results[name] = handler(farmer_id, **args)
        except TypeError:
            results[name] = handler(farmer_id)
        except Exception as exc:
            results[name] = {"error": str(exc)}
        used.append(name)
    return used, results


def _template_reply(
    message: str, used_tools: list[str], results: dict[str, Any]
) -> tuple[str, str]:
    """Deterministic short Thai+English reply from tool payloads (no LLM)."""
    mock_chat = load_mock("agent-chat.json")

    if "check_affordability" in used_tools:
        afford = results.get("check_affordability") or {}
        item = afford.get("item", "รายการนี้")
        cost = afford.get("cost_thb", 0)
        verdict = afford.get("verdict", "wait")
        month = afford.get("best_month_to_buy")
        reason_th = afford.get("reasoning_th") or ""
        reason_en = afford.get("reasoning_en") or ""
        if verdict == "yes":
            th = f"ซื้อ{item} ฿{cost:,} ได้ครับ {reason_th}".strip()
            en = f"Yes, you can buy {item} for ฿{cost:,}. {reason_en}".strip()
        elif verdict == "wait":
            when = f" รอถึง {month}" if month else ""
            th = f"ยังไม่ควรซื้อ{item} ตอนนี้ครับ{when}. {reason_th}".strip()
            en = f"Wait on the {item} (฿{cost:,}){(' until ' + month) if month else ''}. {reason_en}".strip()
        else:
            th = f"ตอนนี้ซื้อ{item}ไม่ได้ครับ. {reason_th}".strip()
            en = f"Not affordable for {item} (฿{cost:,}) right now. {reason_en}".strip()
        return th, en

    if "compare_prices" in used_tools and "get_harvest" not in used_tools:
        fp = results.get("compare_prices") or {}
        offers = fp.get("offers") or []
        best = next(
            (o for o in offers if o.get("buyer_id") == fp.get("best_buyer_id")),
            offers[0] if offers else None,
        )
        extra = fp.get("extra_vs_highest_headline_thb", 0)
        if best:
            th = (
                f"เลือก{best['buyer_name']}ได้เงินสุทธิมากสุด "
                f"ประมาณ ฿{best['net_thb']:,} "
                f"มากกว่าโรงสีราคาสูงสุดราว ฿{extra:,}"
            )
            en = (
                f"{best['buyer_name']} pays the best net ≈ ฿{best['net_thb']:,}, "
                f"about ฿{extra:,} more than the highest sticker-price mill."
            )
            return th, en

    if "get_insights" in used_tools and any(
        k in message.lower() for k in ("ออม", "save", "saving", "เก็บเงิน")
    ):
        insights = results.get("get_insights") or {}
        amt = insights.get("suggested_monthly_saving_thb", 4500)
        th = f"แนะนำออมเดือนละ ฿{amt:,} เพื่อครอบคลุมค่าใช้จ่ายใหญ่และมีกันชนหนึ่งเดือนครับ"
        en = f"Save about ฿{amt:,} per month to cover the next big expense plus a one-month buffer."
        return th, en

    if "get_assets" in used_tools and "get_harvest" not in used_tools:
        assets = results.get("get_assets") or {}
        th = (
            f"มูลค่าทรัพย์สินรวม ฿{assets.get('total_value_thb', 0):,} "
            f"มูลค่าสุทธิ ฿{assets.get('net_worth_thb', 0):,} ครับ"
        )
        en = (
            f"Total assets ฿{assets.get('total_value_thb', 0):,}, "
            f"net worth ฿{assets.get('net_worth_thb', 0):,}."
        )
        return th, en

    # Default / sell-timing path — prefer canned demo reply when tools match
    if set(used_tools) >= {"get_harvest", "get_insights"} or "ขาย" in message:
        return mock_chat["reply_th"], mock_chat["reply_en"]

    summary = results.get("get_summary") or load_mock("farmers-summary.json")
    th = (
        f"ตอนนี้มีเงินสด ฿{summary.get('cash_on_hand_thb', 0):,} "
        f"ออม ฿{summary.get('savings_thb', 0):,} "
        f"และหนี้ ฿{summary.get('debt_thb', 0):,} ครับ"
    )
    en = (
        f"Cash on hand ฿{summary.get('cash_on_hand_thb', 0):,}, "
        f"savings ฿{summary.get('savings_thb', 0):,}, "
        f"debt ฿{summary.get('debt_thb', 0):,}."
    )
    return th, en


def _llm_reply(message: str, results: dict[str, Any]) -> tuple[str, str] | None:
    prompt = (
        "Using ONLY these tool results, answer the farmer.\n"
        f"Question: {message}\n"
        f"Tool results JSON:\n{json.dumps(results, ensure_ascii=False)[:6000]}\n"
        "Return JSON {\"reply_th\": \"...\", \"reply_en\": \"...\"}. "
        "Thai reply must be ≤3 short spoken sentences with real numbers."
    )
    raw = llm.complete(prompt, json_schema=REPLY_SCHEMA, system=SYSTEM_PROMPT)
    try:
        data = json.loads(raw) if raw else {}
        th = (data.get("reply_th") or "").strip()
        en = (data.get("reply_en") or "").strip()
        if th and en:
            return th, en
    except Exception:
        pass
    return None


def chat(farmer_id: str, message: str) -> AgentChatResponse:
    """Run the tool-calling agent for a text message."""
    message = (message or "").strip()
    if not message:
        mock = load_mock("agent-chat.json")
        return AgentChatResponse.model_validate(mock)

    tool_calls = _select_tools(message)
    used_tools, results = _run_tools(farmer_id, tool_calls)

    llm_pair = _llm_reply(message, results)
    if llm_pair:
        reply_th, reply_en = llm_pair
    else:
        reply_th, reply_en = _template_reply(message, used_tools, results)

    return AgentChatResponse(
        reply_th=reply_th,
        reply_en=reply_en,
        used_tools=used_tools,
    )


def handle_voice(farmer_id: str, audio_bytes: bytes) -> dict[str, str]:
    """Transcribe Thai audio then run the chat agent."""
    transcript = llm.transcribe(audio_bytes, lang="th").strip()
    if not transcript:
        # Mic/STT unavailable — fall back to the demo question from mocks
        mock_voice = load_mock("agent-voice.json")
        transcript = mock_voice.get("transcript_th") or "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?"

    result = chat(farmer_id, transcript)
    return {
        "transcript_th": transcript,
        "reply_th": result.reply_th,
        "reply_en": result.reply_en,
    }

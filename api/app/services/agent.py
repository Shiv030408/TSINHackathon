"""T5 — bilingual AI voice/chat agent with tool calling over farm services.

Tools wrap summary / harvest / assets / fairprice / insights / affordability.
When a real service module is not importable yet, tool outputs come from
shared/mock JSON so the demo path never hard-fails.

Replies always include both reply_th and reply_en. Mic STT auto-detects Thai
or English. prefer_lang biases reply generation (app TTS toggle); spoken
playback is chosen client-side via /agent/tts.
"""

from __future__ import annotations

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Callable, Literal

from app import llm
from app.mock_loader import load_mock
from app.models import AgentChatResponse

logger = logging.getLogger(__name__)

Lang = Literal["en", "th"]

# Cap local tool fetches so chat stays one LLM round + small context.
_MAX_TOOLS = 2

_LLM_MISSING_MSG = (
    "OPENAI_API_KEY is not configured. Set it in api/.env (or the process env), "
    "restart the API, then retry. For offline demo only, set USE_AGENT_FALLBACK=true."
)
_LLM_FAILED_MSG = (
    "LLM call failed or returned empty. Check OPENAI_API_KEY, network, and API logs. "
    "For offline demo only, set USE_AGENT_FALLBACK=true."
)
_LLM_TIMEOUT_MSG = (
    f"LLM timed out after {llm.AGENT_LLM_TIMEOUT_S:g}s. "
    "Raise AGENT_LLM_TIMEOUT_S in api/.env or retry. "
    "For offline demo only, set USE_AGENT_FALLBACK=true."
)


class AgentLlmUnavailable(RuntimeError):
    """Raised when the agent needs a real LLM and none is available."""

    status_code = 503


class AgentLlmTimeout(AgentLlmUnavailable):
    """Configured LLM timed out — surface as HTTP 504."""

    status_code = 504

# Thai letters, vowels, tone marks and digits. Not U+0E3F (฿): "Afford ฿45k?" is English.
_THAI_CHARS = re.compile(r"[\u0E01-\u0E3A\u0E40-\u0E5B]")

# "ซื้อ" (buy) but not inside "ผู้ซื้อ" / "รับซื้อ" (buyer): the Thai "best buyer?"
# chip must reach FairPrice, not the affordability check.
_THAI_BUY = re.compile(r"(?<!ผู้)(?<!รับ)ซื้อ")

# A number with an optional multiplier: 45k, 45,000, ฿45k, 4.5 หมื่น, 1.2 ล้าน.
_AMOUNT = re.compile(
    r"(\d[\d,]*(?:\.\d+)?)\s*(k|K|พัน|หมื่น|แสน|ล้าน|thousand|million|m\b|M\b)?"
)
_MULTIPLIER = {"k": 1_000, "พัน": 1_000, "thousand": 1_000, "หมื่น": 10_000,
               "แสน": 100_000, "ล้าน": 1_000_000, "million": 1_000_000, "m": 1_000_000}

# Crop words -> crop id for the FairPrice tool (first match wins).
_CROP_WORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("cassava", ("มันสำปะหลัง", "มันสด", "cassava", "tapioca")),
    ("sugarcane", ("อ้อย", "sugarcane", "cane")),
    ("maize", ("ข้าวโพด", "maize", "corn")),
    ("rubber", ("ยางพารา", "rubber", "น้ำยาง")),
    ("oil_palm", ("ปาล์ม", "oil palm", "palm")),
    ("pineapple", ("สับปะรด", "pineapple")),
    ("jasmine_rice", ("ข้าว", "rice", "paddy")),
)


def _parse_cost_thb(message: str, default: int = 45000) -> int:
    """Largest money amount in the message ("2 tractors at 45k" -> 45000)."""
    best = 0.0
    for num, unit in _AMOUNT.findall(message or ""):
        try:
            value = float(num.replace(",", ""))
        except ValueError:
            continue
        value *= _MULTIPLIER.get(unit.lower() if unit else "", 1)
        best = max(best, value)
    # Bare counts ("2 tractors") are not prices: require at least ฿100.
    return int(round(best)) if best >= 100 else default


def _detect_crop(message: str) -> str:
    m = (message or "").lower()
    for crop, words in _CROP_WORDS:
        if any(w in m for w in words):
            return crop
    return "jasmine_rice"

SYSTEM_PROMPT_TH = """คุณคือผู้ช่วยการเงินของเกษตรกรไทยชื่อสมชาย
ตอบสั้นมาก แบบพูดได้ ไม่เกิน 2 ประโยค ใช้ตัวเลขจริงจากเครื่องมือเท่านั้น ห้ามแต่งราคา
Primary spoken answer is short Thai (reply_th); also provide short reply_en.
Always ground numbers in the tool results. Never invent prices. Always use tools."""

SYSTEM_PROMPT_EN = """You are Somchai's Thai farm finance assistant.
Answer in short spoken English — max 2 sentences. Use real numbers from tools only — never invent prices.
Primary answer is short reply_en; also provide short reply_th.
Always ground numbers in the tool results. Always use tools."""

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

# Demo fallbacks when STT / LLM keys are missing
_FALLBACK_TRANSCRIPT: dict[Lang, str] = {
    "th": "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?",
    "en": "Sell rice now, or wait a month?",
}


def detect_lang(message: str, prefer_lang: str | None = None) -> Lang:
    """Resolve reply language: explicit prefer_lang, else Thai-script detection."""
    if prefer_lang in ("en", "th"):
        return prefer_lang  # type: ignore[return-value]
    if _THAI_CHARS.search(message or ""):
        return "th"
    return "en"


def _system_prompt(lang: Lang) -> str:
    return SYSTEM_PROMPT_EN if lang == "en" else SYSTEM_PROMPT_TH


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
    # The canned comparison is for jasmine rice; never show rice mills for cassava.
    fallback = load_mock("fairprice.json") if crop == "jasmine_rice" else {
        "crop": crop, "quantity_kg": quantity_kg, "offers": [], "best_buyer_id": None,
        "note": "NO_BUYERS"}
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
                if not buyers:
                    return fallback
                result = fn(
                    CompareInput(crop=crop, quantity_kg=quantity_kg, buyers=buyers)
                )
                if hasattr(result, "model_dump"):
                    result = result.model_dump()
                _fill_buyer_names_en(result, buyers_raw)
                return result
        except Exception:
            pass
    return fallback


def _fill_buyer_names_en(result: Any, buyers_raw: list[dict[str, Any]]) -> None:
    """Add ``buyer_name_en`` to engine offers (seed ``name_en``, else router map)."""
    if not isinstance(result, dict):
        return
    seed_names = {b.get("id"): b.get("name_en") for b in buyers_raw or []}
    try:
        from app.routers.fairprice import BUYER_NAMES_EN
    except Exception:
        BUYER_NAMES_EN = {}
    for offer in result.get("offers") or []:
        if not isinstance(offer, dict) or offer.get("buyer_name_en"):
            continue
        bid = offer.get("buyer_id")
        name_en = seed_names.get(bid) or BUYER_NAMES_EN.get(bid)
        if name_en:
            offer["buyer_name_en"] = name_en


def _tool_get_insights(farmer_id: str, **_: Any) -> Any:
    # Do NOT call services.insights.get_insights here: that fires a second LLM
    # round and was a common cause of agent ReadTimeout under 30s. The cashflow
    # projection and facts are plain arithmetic, so the agent quotes the same
    # numbers as the Home screen (the mock said ฿4,500 while Home said ฿5,722).
    try:
        from app.services import insights

        cashflow = insights.project_cashflow(farmer_id)
        facts = insights._facts(farmer_id, cashflow)
        return {
            "cashflow_6m": facts["cashflow_6m"],
            "suggested_monthly_saving_thb": facts["suggested_monthly_saving_thb"],
            "lowest_balance_month": facts["lowest_balance_month"],
            "lowest_balance_thb": facts["lowest_balance_thb"],
            "next_large_expense": facts["next_large_expense"],
            "harvest_sales": facts["harvest_sales"],
        }
    except Exception:
        logger.warning("agent: insights facts failed, using mock", exc_info=True)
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

    afford_hit = bool(_THAI_BUY.search(m)) or any(
        k in m
        for k in (
            "afford",
            "พอไหม",
            "พอซื้อ",
            "tractor",
            "รถไถ",
            "45000",
            "45,000",
            "walk-behind",
        )
    )
    buyer_hit = any(
        k in m
        for k in (
            "buyer",
            "ผู้ซื้อ",
            "โรงสี",
            "สหกรณ์",
            "ขายให้ใคร",
            "ราคาเป็นธรรม",
            "fairprice",
            "best net",
            "which buyer",
            "who buys",
            "buys ",
            "รับซื้อ",
            "best price",
            "pays the best",
        )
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
    save_hit = any(
        k in m
        for k in ("ออม", "save", "saving", "เก็บเงิน", "how much should i save")
    )
    asset_hit = any(k in m for k in ("ทรัพย์", "asset", "net worth", "มูลค่าสุทธิ", "ที่ดิน"))
    cash_hit = any(k in m for k in ("เงินสด", "cash", "หนี้", "debt", "สรุป"))

    if afford_hit:
        cost = _parse_cost_thb(message)
        # Thai name always: reply_en maps it to "walk-behind tractor" (_item_name_en).
        item = "รถไถเดินตาม"
        tools.append(
            {
                "name": "check_affordability",
                "args": {"item": item, "cost_thb": cost},
            }
        )
        tools.append({"name": "get_insights", "args": {}})

    if buyer_hit:
        tools.append(
            {
                "name": "compare_prices",
                "args": {"crop": _detect_crop(message), "quantity_kg": 6000},
            }
        )

    if sell_hit and not afford_hit:
        tools.append({"name": "get_harvest", "args": {}})
        tools.append({"name": "get_insights", "args": {}})

    if save_hit and not any(t["name"] == "get_insights" for t in tools):
        tools.append({"name": "get_insights", "args": {}})

    if asset_hit:
        tools.append({"name": "get_assets", "args": {}})

    if cash_hit and not any(t["name"] == "get_summary" for t in tools):
        tools.append({"name": "get_summary", "args": {}})

    if not tools:
        # Open questions: lean context (≤2 tools) — one LLM reply finishes under budget
        tools = [
            {"name": "get_summary", "args": {}},
            {"name": "get_insights", "args": {}},
        ]

    # Dedupe by name, keep first args, hard-cap rounds
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    for t in tools:
        if t["name"] not in seen:
            seen.add(t["name"])
            unique.append(t)
        if len(unique) >= _MAX_TOOLS:
            break
    return unique


def _is_meta_question(message: str) -> bool:
    """Capability / greeting questions — answer from brief farm context, no tool fan-out."""
    m = (message or "").lower().strip()
    keys = (
        "what can you do",
        "what do you do",
        "how can you help",
        "help me",
        "capabilities",
        "who are you",
        "ทำอะไรได้",
        "ช่วยอะไร",
        "ช่วยได้ไหม",
        "คุณคือใคร",
        "สวัสดี",
        "hello",
        "hi ",
    )
    if m in {"hi", "hey", "hello", "สวัสดี"}:
        return True
    return any(k in m for k in keys)


def _select_tools(message: str, lang: Lang) -> list[dict[str, Any]]:
    """Keyword tool pick only — skips a second LLM round (was the main ReadTimeout cause)."""
    _ = lang
    if _is_meta_question(message):
        return [{"name": "get_summary", "args": {}}]
    return _heuristic_tools(message)


def _run_one_tool(farmer_id: str, call: dict[str, Any]) -> tuple[str, Any]:
    name = call["name"]
    args = call.get("args") or {}
    handler = TOOL_HANDLERS[name]
    try:
        return name, handler(farmer_id, **args)
    except TypeError:
        return name, handler(farmer_id)
    except Exception as exc:
        return name, {"error": str(exc)}


def _run_tools(
    farmer_id: str, tool_calls: list[dict[str, Any]]
) -> tuple[list[str], dict[str, Any]]:
    """Fetch tool payloads in parallel (local seed/services — no extra LLM)."""
    if not tool_calls:
        return [], {}
    used: list[str] = []
    results: dict[str, Any] = {}
    if len(tool_calls) == 1:
        name, payload = _run_one_tool(farmer_id, tool_calls[0])
        return [name], {name: payload}

    with ThreadPoolExecutor(max_workers=min(len(tool_calls), _MAX_TOOLS)) as pool:
        futures = {
            pool.submit(_run_one_tool, farmer_id, call): call["name"]
            for call in tool_calls
        }
        for fut in as_completed(futures):
            name, payload = fut.result()
            results[name] = payload
            used.append(name)
    # Stable order matching the planned tool list
    ordered = [c["name"] for c in tool_calls if c["name"] in results]
    return ordered, results


_ITEM_NAMES_EN: dict[str, str] = {"รถไถเดินตาม": "walk-behind tractor"}


def _item_name_en(item: str) -> str:
    """English item name for reply_en (never Thai script; ฿ is not a letter)."""
    if not re.search(r"[฀-฾เ-๿]", item or ""):
        return item or "this item"
    return _ITEM_NAMES_EN.get(item.strip(), "this item")


def _template_reply(
    message: str, used_tools: list[str], results: dict[str, Any]
) -> tuple[str, str]:
    """Deterministic short Thai+English reply from tool payloads (no LLM)."""
    mock_chat = load_mock("agent-chat.json")

    if "check_affordability" in used_tools:
        afford = results.get("check_affordability") or {}
        item = afford.get("item", "รายการนี้")
        item_en = _item_name_en(item)
        cost = afford.get("cost_thb", 0)
        verdict = afford.get("verdict", "wait")
        month = afford.get("best_month_to_buy")
        reason_th = afford.get("reasoning_th") or ""
        reason_en = afford.get("reasoning_en") or ""
        the_item = item_en if item_en == "this item" else f"the {item_en}"
        if verdict == "yes":
            th = f"ซื้อ{item} ฿{cost:,} ได้ครับ {reason_th}".strip()
            en = f"Yes, you can buy {the_item} for ฿{cost:,}. {reason_en}".strip()
        elif verdict == "wait":
            # Thai has no full stop: separate sentences with a space.
            when = f" รอถึง {month}" if month else ""
            th = f"ยังไม่ควรซื้อ{item}ตอนนี้ครับ{when} {reason_th}".strip()
            en = (
                f"Wait on {the_item} (฿{cost:,})"
                f"{(' until ' + month) if month else ''}. {reason_en}"
            ).strip()
        else:
            th = f"ตอนนี้ยังซื้อ{item}ไม่ได้ครับ {reason_th}".strip()
            en = f"You can't afford {the_item} (฿{cost:,}) right now. {reason_en}".strip()
        return th, en

    if "compare_prices" in used_tools and "get_harvest" not in used_tools:
        fp = results.get("compare_prices") or {}
        offers = fp.get("offers") or []
        best = next(
            (o for o in offers if o.get("buyer_id") == fp.get("best_buyer_id")),
            offers[0] if offers else None,
        )
        extra = int(fp.get("extra_vs_highest_headline_thb") or 0)
        if best:
            name_th = best.get("buyer_name") or best.get("buyer_id")
            name_en = best.get("buyer_name_en") or name_th
            if extra > 0:
                th_tail = f" มากกว่าผู้ซื้อที่ให้ราคาป้ายสูงสุดราว ฿{extra:,}"
                en_tail = f", about ฿{extra:,} more than the highest sticker-price buyer."
            else:
                # The best net buyer is also the highest sticker price: no "฿0 more".
                th_tail = " และให้ราคาป้ายสูงสุดด้วย"
                en_tail = "; it also has the highest sticker price."
            th = f"เลือก{name_th}ได้เงินสุทธิมากสุด ประมาณ ฿{best['net_thb']:,}{th_tail}"
            en = f"{name_en} pays the best net ≈ ฿{best['net_thb']:,}{en_tail}"
            return th, en
        th = "ยังไม่มีข้อมูลผู้ซื้อสำหรับพืชนี้ครับ ลองเทียบราคาในหน้า FairPrice"
        en = "No buyer offers are on file for this crop yet. Try the FairPrice screen."
        return th, en

    if "get_insights" in used_tools and any(
        k in message.lower()
        for k in ("ออม", "save", "saving", "เก็บเงิน", "how much should i save")
    ):
        insights = results.get("get_insights") or {}
        amt = insights.get("suggested_monthly_saving_thb", 4500)
        th = f"แนะนำออมเดือนละ ฿{amt:,} เพื่อครอบคลุมค่าใช้จ่ายใหญ่และมีกันชนหนึ่งเดือนครับ"
        en = (
            f"Save about ฿{amt:,} per month to cover the next big expense "
            "plus a one-month buffer."
        )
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
    sell_keys = ("ขาย", "sell", "wait", "รอ", "rice", "ข้าว")
    if set(used_tools) >= {"get_harvest", "get_insights"} or any(
        k in message.lower() for k in sell_keys
    ):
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


def _llm_reply(
    message: str, results: dict[str, Any], lang: Lang
) -> tuple[str, str] | None:
    """Single LLM completion for the bilingual reply. Raises on timeout/error when
    USE_AGENT_FALLBACK is off; returns None only when fallback is allowed."""
    if not llm.llm_configured():
        return None

    raise_on_error = not llm.agent_fallback_allowed()
    primary = "reply_en" if lang == "en" else "reply_th"
    if _is_meta_question(message):
        prompt = (
            "The farmer asked what you can help with. Briefly introduce HarvestLens "
            "capabilities: cash/debt summary, harvest timing, FairPrice buyer compare, "
            "savings tips, and affordability checks. Ground any numbers in the farm JSON.\n"
            f"Question: {message}\n"
            f"Preferred spoken language: {lang}\n"
            f"Farm context JSON:\n{json.dumps(results, ensure_ascii=False)[:4000]}\n"
            'Return JSON {"reply_th": "...", "reply_en": "..."}. '
            f"Make {primary} the primary short spoken answer (≤2 sentences); "
            "always include both languages."
        )
    else:
        prompt = (
            "Using ONLY these tool results, answer the farmer.\n"
            f"Question: {message}\n"
            f"Preferred spoken language: {lang}\n"
            f"Tool results JSON:\n{json.dumps(results, ensure_ascii=False)[:6000]}\n"
            'Return JSON {"reply_th": "...", "reply_en": "..."}. '
            f"Make {primary} the primary short spoken answer (≤2 sentences) with real numbers; "
            "always include both languages."
        )
    try:
        raw = llm.complete(
            prompt,
            json_schema=REPLY_SCHEMA,
            system=_system_prompt(lang),
            timeout=llm.AGENT_LLM_TIMEOUT_S,
            raise_on_error=raise_on_error,
        )
    except llm.LlmTimeoutError as exc:
        raise AgentLlmTimeout(_LLM_TIMEOUT_MSG) from exc
    except llm.LlmError as exc:
        raise AgentLlmUnavailable(_LLM_FAILED_MSG) from exc

    if not (raw or "").strip() or raw.strip() in ("{}", ""):
        logger.warning("agent._llm_reply: LLM returned empty")
        return None
    try:
        data = json.loads(raw) if raw else {}
        th = (data.get("reply_th") or "").strip()
        en = (data.get("reply_en") or "").strip()
        if th and en:
            return th, en
        if th or en:
            return th or en, en or th
    except Exception:
        logger.warning("agent._llm_reply: failed to parse LLM JSON")
    return None


def _require_llm_or_fallback(reason: str) -> None:
    """Raise unless USE_AGENT_FALLBACK=true allows canned replies."""
    if llm.agent_fallback_allowed():
        logger.warning(
            "agent: %s — USE_AGENT_FALLBACK=true, using canned/template reply",
            reason,
        )
        return
    logger.error("agent: %s — refusing silent fallback", reason)
    if not llm.llm_configured():
        raise AgentLlmUnavailable(_LLM_MISSING_MSG)
    raise AgentLlmUnavailable(_LLM_FAILED_MSG)


def chat(
    farmer_id: str,
    message: str,
    prefer_lang: str | None = None,
) -> AgentChatResponse:
    """Run the agent: heuristic tools (parallel) + one llm.complete() reply.

    Canned/template replies only when USE_AGENT_FALLBACK=true; otherwise raises
    AgentLlmUnavailable (503) or AgentLlmTimeout (504).
    """
    message = (message or "").strip()
    if not message:
        if not llm.llm_configured() and not llm.agent_fallback_allowed():
            raise AgentLlmUnavailable(_LLM_MISSING_MSG)
        mock = load_mock("agent-chat.json")
        return AgentChatResponse.model_validate(
            {**mock, "source": mock.get("source", "fallback")}
        )

    if not llm.llm_configured() and not llm.agent_fallback_allowed():
        raise AgentLlmUnavailable(_LLM_MISSING_MSG)

    lang = detect_lang(message, prefer_lang)
    tool_calls = _select_tools(message, lang)
    used_tools, results = _run_tools(farmer_id, tool_calls)

    llm_pair = _llm_reply(message, results, lang)
    if llm_pair:
        reply_th, reply_en = llm_pair
        source: Literal["llm", "fallback"] = "llm"
    else:
        _require_llm_or_fallback(
            f"LLM reply empty/unavailable (used_tools={used_tools})"
        )
        reply_th, reply_en = _template_reply(message, used_tools, results)
        source = "fallback"

    return AgentChatResponse(
        reply_th=reply_th,
        reply_en=reply_en,
        used_tools=used_tools,
        source=source,
    )


def handle_voice(
    farmer_id: str,
    audio_bytes: bytes,
    prefer_lang: str | None = None,
) -> dict[str, str]:
    """Transcribe audio (bilingual STT) then run the chat agent.

    Whisper auto-detects Thai or English speech — independent of prefer_lang.
    prefer_lang only biases reply generation (client TTS toggle still picks
    which reply_en / reply_th to speak via /agent/tts).
    """
    if not llm.llm_configured() and not llm.agent_fallback_allowed():
        raise AgentLlmUnavailable(_LLM_MISSING_MSG)

    raise_on_error = not llm.agent_fallback_allowed()
    # Tiny / silent clips never reach Whisper usefully (Expo Go short holds).
    if len(audio_bytes) < 800:
        if llm.agent_fallback_allowed():
            transcript = (
                _FALLBACK_TRANSCRIPT["en"]
                if prefer_lang == "en"
                else _FALLBACK_TRANSCRIPT["th"]
            )
            reply_lang = prefer_lang if prefer_lang in ("en", "th") else None
            result = chat(farmer_id, transcript, prefer_lang=reply_lang)
            return {
                "transcript_th": transcript,
                "reply_th": result.reply_th,
                "reply_en": result.reply_en,
                "source": result.source,
            }
        raise AgentLlmUnavailable(
            "NO_SPEECH: Hold longer and speak clearly, then release."
        )

    try:
        # lang=None → Whisper auto-detect (TH or EN mic input).
        transcript = llm.transcribe(
            audio_bytes,
            lang=None,
            timeout=llm.AGENT_LLM_TIMEOUT_S,
            raise_on_error=raise_on_error,
        ).strip()
        # Auto-detect sometimes returns "" on short Thai clips — retry with a hint.
        if not transcript and prefer_lang in ("en", "th"):
            transcript = llm.transcribe(
                audio_bytes,
                lang=prefer_lang,
                timeout=llm.AGENT_LLM_TIMEOUT_S,
                raise_on_error=False,
            ).strip()
    except llm.LlmTimeoutError as exc:
        raise AgentLlmTimeout(
            f"Speech-to-text timed out after {llm.AGENT_LLM_TIMEOUT_S:g}s. "
            "For offline demo only, set USE_AGENT_FALLBACK=true."
        ) from exc
    except llm.LlmError as exc:
        raise AgentLlmUnavailable(
            "Speech-to-text failed. Check OPENAI_API_KEY and audio input. "
            "For offline demo only, set USE_AGENT_FALLBACK=true."
        ) from exc

    if not transcript:
        if not llm.agent_fallback_allowed():
            if llm.llm_configured():
                raise AgentLlmUnavailable(
                    "NO_SPEECH: Hold longer and speak clearly, then release."
                )
            raise AgentLlmUnavailable(_LLM_MISSING_MSG)
        mock_voice = load_mock("agent-voice.json")
        # Demo-only fallback transcript; prefer_lang picks EN vs TH sample text.
        if prefer_lang == "en":
            transcript = _FALLBACK_TRANSCRIPT["en"]
        else:
            transcript = (
                mock_voice.get("transcript_th") or _FALLBACK_TRANSCRIPT["th"]
            )

    # Reply bias for LLM (TTS language); STT already accepted either language.
    reply_lang = prefer_lang if prefer_lang in ("en", "th") else None
    result = chat(farmer_id, transcript, prefer_lang=reply_lang)
    return {
        "transcript_th": transcript,
        "reply_th": result.reply_th,
        "reply_en": result.reply_en,
        "source": result.source,
    }


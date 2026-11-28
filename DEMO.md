# HarvestLens — Demo Runbook

The presenter follows this on stage. Owner: Tanishq (MASTER_PLAN §8). Target: **3:00 total**, demoed in **English** on a **real phone or emulator**.

---

## 0. Before anything: is `main` demo-ready?

The FairPrice numbers in this runbook (co-op ฿81,540, Bangkok mill last, **฿14,031**) need **both** of these merged:

- [ ] **PR #15** `t4.1-codex-fairprice` (the FairPrice engine, `api/app/services/fairprice.py`)
- [ ] **PR #8** `t4-contract-seed-fix` (Bangkok mill `distance_km` 80 → 400, and regenerated `shared/mock/fairprice.json`)

If the engine is missing, the endpoint falls back to `shared/mock/fairprice.json`, which now holds the same numbers as the engine (co-op ฿81,540, Bangkok last, "฿14,031 more"). If only the engine is merged, the Bangkok mill comes out **#1** and there's no wow moment. Check before you rehearse: open FairPrice, tap Compare, and **Bangkok Charoen Mill must be rank 4**.

---

## 1. Setup checklist

### The night before

- [ ] Run through the full script twice, end to end, on the demo phone, timing it.
- [ ] Record the **backup video** (section 4) and copy it to the laptop, the phone and the shared drive.
- [ ] `api/.env` has the LLM key set (`LLM_PROVIDER=openai` + `OPENAI_API_KEY`). Insights and the FairPrice summary fall back to templates without it, but **the voice/chat agent does not** (see the next item).
- [ ] **`api/.env` has `USE_AGENT_FALLBACK=true`.** Since PR #18 the agent returns **HTTP 503** ("OPENAI_API_KEY is not configured" / "LLM call failed") instead of a canned answer. That happens with no key, and also when an LLM or Whisper call fails mid-demo. With the key set **and** `USE_AGENT_FALLBACK=true`, you get real AI answers, plus a template answer if a call fails on stage. Restart the API after editing `.env`. Check: `<API_URL>/agent/status` should show `"llm_configured": true`.
- [ ] `app/.env` has `EXPO_PUBLIC_API_URL=https://harvestlens-api-3rqn.onrender.com` (or omit — app default) and `EXPO_PUBLIC_USE_MOCKS=false`.
- [ ] Phone charged. Charger and USB cable in the bag.
- [ ] Android: `scrcpy` installed on the laptop and tested over USB. iOS: AirPlay / QuickTime mirroring tested.
- [ ] Mobile hotspot tested as Wi-Fi backup.

### 15 minutes before

- [ ] **API reachable:** open `<API_URL>/health` in a browser and check you get `{"ok":true}`. **If it's on Render, hit it again ~2 min before going on.** The free tier sleeps and the first request takes 30–60 s.
- [ ] **Network:** phone and laptop on the same Wi-Fi, **or** start Expo with `npx expo start --tunnel`. Venue Wi-Fi is flaky? Switch both to the hotspot.
- [ ] **Warm the caches:** open the app, let **Home** load fully (this warms the insights cache), then open Harvest, FairPrice (tap Compare once), Assets and the 🎤 modal (tap one chip). Go back to Home.
- [ ] **Language:** app set to **EN** (toggle at the top right of the header). You'll flip to TH once during Home and back again.
- [ ] **Phone:** brightness at max, **Do Not Disturb on**, auto-lock off (or set to 10 min), notifications silenced, volume up (the reply is spoken aloud).
- [ ] **Mirroring running:** `scrcpy` (Android, USB is more reliable than Wi-Fi) or AirPlay / QuickTime (iOS). Check the projector shows the phone.
- [ ] **Backup video** open in a paused player on the laptop, one Alt-Tab away.
- [ ] **Last-resort fallback ready:** know how to restart Expo with `EXPO_PUBLIC_USE_MOCKS=true` in `app/.env`. Then every screen renders bundled mock JSON with no API at all. (In mock mode the FairPrice numbers are whatever `shared/mock/fairprice.json` holds. They match this runbook only after PR #8.)

---

## 2. The 3-minute script

The ⚖️ FairPrice step is the wow moment. Slow down there. Say numbers clearly and point at the screen.

| Time | Screen | What to tap | What to say |
|---|---|---|---|
| **0:00–0:20** Hook | Home (already open) | Nothing | "Thailand has millions of smallholder farmers. Most sell at the wrong time, to the wrong buyer, and have no clear picture of their own money. Meet Somchai, a jasmine rice and cassava farmer in Ubon. This is HarvestLens, his AI financial copilot." |
| **0:20–1:00** Home | 🏠 Home | Point at the **Net worth** tile → the **six-month cash flow** bars → scroll to the **Cash short** card and the **save ฿X/month** card. Tap **EN→TH** in the header for 2–3 s, then back to **EN**. | "First, his whole financial picture: net worth, including land, equipment and crops in the field. Here's his cash for the next six months, with harvest money in and expenses out. HarvestLens spots the problem: the rice money arrives in December, but school fees and the family's normal spending use it up by April, and the cassava isn't sold until June. Cash runs about ฿22,000 short. So it suggests saving about ฿5,700 a month. And it all works in Thai, the language Somchai actually uses." |
| **1:00–1:20** Harvest | 🌾 Harvest | Tap the **Harvest** tab. Point at the rice card: countdown, yield range, income range. | "His rice harvest is due in a few days. Hom Mali flowers when the days shorten in October, so it's ready in early December. Based on 15 rai in good condition, we expect around 6,600 kilos. At today's real farm-gate price for Hom Mali paddy, that's between roughly ฿83,000 and ฿123,000 of income. That's a range, not a promise: it covers both the harvest and the price, and our price model was tested against real Thai farm prices going back 15 years." |
| **1:20–2:00** FairPrice ⭐ | ⚖️ FairPrice | Tap the **FairPrice** tab. Crop = **Rice**, quantity **6000** (auto-compares). Point at the **Best deal** callout (+฿14,031), then scroll the ranked buyers — **Bangkok Charoen Mill** is last; open its **breakdown bar**. | "Now he has to sell 6,000 kilos. Four buyers. The obvious choice is Bangkok Charoen Mill: ฿15.80 a kilo, the highest price. But look at the bar: it's 400 km away, that's ฿19,200 in trucking. He waits 30 days to get paid, plus fees. Net, it comes **last**: ฿67,509. The Ubon co-op offers less per kilo, ฿14.20, but he takes home ฿81,540. **That's ฿14,031 more**, almost a month of the family's spending. The highest price isn't the best deal." |
| **2:00–2:40** Voice | 🎤 modal | Tap the floating **🎤** button. Tap the chip **"Sell rice now, or wait a month?"** and let the answer be spoken. Then tap **"Which buyer pays the best net?"** *or* **"Can I afford a ฿45,000 walk-behind tractor?"** (pick one, rehearsed). | "Somchai doesn't need to read charts. He can just ask. *(tap)* It answers with his own numbers: when to sell, and that the co-op pays about ฿14,000 more. *(tap second chip)* Every answer comes from his real data. No invented prices. He can hold the mic and ask in Thai, or tap a question." |
| **2:40–3:00** Close | 📦 Assets | Close the modal. Tap the **Assets** tab and point at **Total value** / **Net worth**. | "And this is everything he owns, a real asset profile. That's the next step: real market price feeds, partnerships with co-ops, and using this profile to unlock fair credit instead of loan sharks. HarvestLens: right time, right buyer, clear money. Thank you." |

**Chip text (exact), in case you need to type it:**

| Chip | English (EN mode) | Thai (TH mode) |
|---|---|---|
| Sell or wait | Sell rice now, or wait a month? | ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน? |
| Best buyer | Which buyer pays the best net? | ขายให้ใครดี ได้เงินสุทธิมากสุด? |
| Tractor | Can I afford a ฿45,000 walk-behind tractor? | ซื้อรถไถเดินตาม ฿45,000 ได้ไหม? |
| Saving | How much should I save each month? | ควรออมเดือนละเท่าไหร่? |

Tip: use the **chips** on stage, not hold-to-talk. They're one tap and immune to room noise. Use live speech only if the room is quiet and you've practised with the phone close to your mouth.

---

## 3. If something breaks on stage

Don't apologise at length. Say one line ("Let me show you the backup") and move on.

| Problem | What you see | Do this | Say |
|---|---|---|---|
| Mic / speech-to-text fails | Clear error bubble (permission denied, mic not ready, simulator hint, or API/STT error) | Tap a **chip**, or type in the **"Or type"** box and tap **Send** | "Noisy room. Same thing by text." |
| No spoken audio | Reply bubble appears, no sound | Phone volume up, silent switch off. Otherwise just read the bubble aloud | (read the answer) |
| API down / Render asleep | Spinner, then error + **Retry** | Tap Retry once. If it still fails, restart Expo with `EXPO_PUBLIC_USE_MOCKS=true` (or switch to the backup video) | "Let me switch to offline mode." |
| LLM slow or down | Short wait | Home and FairPrice: nothing to do. They have an **8 s timeout** and fall back to cached/template answers, and Home shows the "Fallback insights" label | (keep talking over it) |
| Voice/chat shows an error about the AI / OPENAI_API_KEY | Agent returned 503 | `USE_AGENT_FALLBACK=true` was not set (or no key). Skip the voice step: go to Assets/close, or play that part of the backup video. Fix `api/.env` before the next run | "Let me skip ahead." |
| Wi-Fi / phone can't reach laptop | Expo "network request failed" / app won't load | Switch phone + laptop to the **hotspot**, restart with `npx expo start --tunnel` | — |
| FairPrice shows wrong ranking | Bangkok mill not last / "฿11,352" | `main` is missing PR #8 / #15 (section 0). Narrate from the cheat-sheet numbers, or play the video | — |
| Total failure / app crash | — | **Play the backup video** and narrate over it live | "Here's the recording from this afternoon." |

---

## 4. Backup video (record at 4:30)

1. **Record the phone screen:**
   - Android: Quick Settings → **Screen recorder** (turn on "record audio / microphone" if you narrate).
   - iOS: Control Centre → **Screen Recording** (long-press to turn the microphone on).
   - Or record the laptop showing the mirrored phone: **Win+G** (Xbox Game Bar) → Capture → Record, or **OBS** (Display/Window capture of the scrcpy window).
2. **Follow the exact script in section 2**, same taps, same order, **≤ 3:00**. Do Not Disturb on, so no notifications appear in the recording.
3. Narrate while recording, or record silently and narrate live over it on stage (safer if the room is loud).
4. **Export MP4** (H.264). Trim dead time at the start and end.
5. **Store three copies:** laptop desktop (`HarvestLens-demo.mp4`), the demo phone's gallery, and the team shared drive. Test that it plays offline on the laptop.

---

## 5. Known issues to avoid on stage

Be aware of these. Don't discover them live.

- **(a) Seed dates are a year behind.** The cashflow starts at **2025-12**, the rice harvest is **2025-12-01**, school fees are due **2026-02**, and cash goes below zero in **April–May 2026**. **Say "this season", "in a few days", "by April"**, and don't read dates aloud unless the seed has been shifted forward. The Harvest countdown is safe: it counts from a pinned demo "today" (`2025-11-28`, override with `EXPO_PUBLIC_DEMO_TODAY`), so rice shows **"in 3 days"**.
- **(b) Without a working LLM, the voice agent errors (503) unless `USE_AGENT_FALLBACK=true`. With it, it partly answers from canned text.** "Sell rice now, or wait a month?" returns the fixed reply in `shared/mock/agent-chat.json` (now says the co-op nets roughly **฿14,000** more). The buyer and tractor chips are filled from templates with real numbers. The tractor answer is now **"not affordable"**: the purchase is checked against every later month, and the projection dips below zero in May, so it no longer says "wait until 2025-12". Prefer the **"Which buyer pays the best net?"** chip as the second question if there's no key.
- **(c) Don't demo in the web browser.** The web build needs `web.output: "single"` in `app/app.json` locally (main has `"server"`). Use the phone (Expo Go) or an Android emulator.
- **(d) Don't tap the Cassava chip on FairPrice.** There are no cassava buyers in the seed, so it shows "No buyers for Cassava yet". Stay on Jasmine rice.

---

## 6. Numbers cheat-sheet

**FairPrice: 6,000 kg jasmine rice, defaults** (฿12/km, 5,000 kg truck → 2 round trips, payment-delay cost at the BAAC farmer loan rate: MRR 6.575%/year = 0.548%/month). All values in ฿.

| Rank | Buyer | Sticker ฿/kg | Gross | Quality ded. | Commission | Fixed fees | Transport | Payment delay | Days to pay | **Net** |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Ubon Agricultural Coop (`buyer-coop-ubon`) | 14.2 | 85,200 | 852 | 1,687 | 500 | 576 | 45 | 3 | **81,540** |
| 2 | Korat Thong Mill (`buyer-mill-korat`) | 14.0 | 84,000 | 1,680 | 2,470 | 1,000 | 1,728 | 204 | 14 | **76,918** |
| 3 | Ban Don middleman (`buyer-middle-local`) | 13.5 | 81,000 | 1,620 | 2,381 | 0 | 96 | 14 | 1 | **76,889** |
| 4 | Bangkok Charoen Mill (`buyer-mill-bangkok`) | **15.8** (highest) | 94,800 | 2,844 | 2,759 | 2,000 | **19,200** (400 km) | 489 | 30 | **67,509** |

- **Extra vs the highest sticker price (and vs worst): ฿14,031** (81,540 − 67,509). Voice answer rounds it to "about ฿14,000".
- Bangkok transport: 2 trips × 400 km × 2 (round trip) × ฿12 = ฿19,200.
- Formula (if a judge asks): net = gross − quality deduction − commission − fixed fees − transport − payment-delay cost. Ranked by net. The engine rounds only at the end, so columns can be ±1 off when added by hand.

**Other screens (seed data, no LLM key; LLM wording may differ):**

| What | Value |
|---|---|
| Net worth (Assets / Home tile) | ฿1,200,013 (total assets ฿1,221,813) |
| Cash / savings / debt | ฿8,200 / ฿15,000 / ฿45,000 |
| Rice harvest (15 rai, good) | **2025-12-01, "in 3 days"** (Hom Mali flowers in October by day length; harvest ~30 days later). ~6,600 kg expected (5,610–7,590). Income ฿83,252–฿122,654 (expected ฿102,300 at ฿15.50/kg, the real NABC Hom Mali paddy price) |
| Cassava harvest (8 rai) | ~26,400 kg (FAOSTAT yield 3,300 kg/rai), June. Income ฿37,250–฿85,615 (expected ฿59,400 at ฿2.25/kg real price). Home card: "Sell cassava at harvest", fresh roots spoil |
| School fees (term 2) | ฿18,000, due 2026-02 |
| Home "Cash short" card | **"Cash short by ฿22,364 in 2026-05"**: cash goes negative from April, before the cassava sale in June |
| Suggested monthly saving | ฿5,722 |
| Monthly running costs | ~฿16,644: household ฿12,344 (NSO 2024 Northeast average, excluding transport) + fuel ฿1,800 + loan ฿2,500. So ฿14,031 ≈ 0.8 months |
| Livestock / crop in field | ฿49,477 (cows at FAOSTAT live-weight price) / ฿120,502 (low end of each income range) |

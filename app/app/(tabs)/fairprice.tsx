import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError, client } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { BreakdownBar } from '@/src/components/BreakdownBar';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenScroll } from '@/src/components/ScreenScroll';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import type { Lang, Strings } from '@/src/i18n';
import { containsThai, localize } from '@/src/i18n';
import { buyerDisplayName } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { primaryFairPriceDefaults } from '@/src/onboarding/storage';
import {
  colors,
  fonts,
  formatThb,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type {
  AnalyseOfferResponse,
  FairPriceRequest,
  FairPriceResult,
  MarketPriceQuote,
  OfferBreakdown,
} from '@/src/types';

const CROPS = [
  'jasmine_rice',
  'cassava',
  'maize',
  'sugarcane',
  'rubber',
  'oil_palm',
  'pineapple',
] as const;
type Crop = (typeof CROPS)[number];

const DEFAULT_CROP: Crop = 'jasmine_rice';
const DEFAULT_QTY_KG = 6000;
const DEFAULT_TRANSPORT = '1200';
const SLOW_PAYMENT_DAYS = 14;

/** Default offer THB/kg per crop (near NABC / demo levels). */
const DEFAULT_OFFERS: Record<Crop, string> = {
  jasmine_rice: '15.50',
  cassava: '3.85',
  maize: '10.50',
  sugarcane: '1.10',
  rubber: '81.55',
  oil_palm: '7.00',
  pineapple: '12.10',
};

/** ± THB/kg band treated as “around” market. */
const AROUND_BAND_THB = 0.5;

type FpStrings = Strings['fairprice'];
type AdviceBand = 'below' | 'around' | 'above';
type CompareError = { kind: 'noBuyers'; crop: string } | { kind: 'generic' };

/** Demo quotes when NABC API is empty/unreachable — always labelled Sample. */
const SAMPLE_QUOTES: MarketPriceQuote[] = [
  {
    crop: 'jasmine_rice',
    product: 'rice_hommali',
    product_name_th: 'ข้าวเปลือกหอมมะลิ',
    product_name_en: 'Jasmine rice (paddy)',
    market_th: 'ตลาดกลางอุบล',
    market_en: 'Ubon central market',
    province_th: 'อุบลราชธานี',
    province_en: 'Ubon Ratchathani',
    price_thb_per_kg: 14.2,
    low_thb_per_kg: 13.8,
    high_thb_per_kg: 14.6,
    price_raw: 14200,
    unit_raw: 'THB/tonne',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 3,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'cassava',
    product: 'cassava25',
    product_name_th: 'มันสำปะหลังสด',
    product_name_en: 'Fresh cassava',
    market_th: 'ลานมันโคราช',
    market_en: 'Korat cassava yard',
    province_th: 'นครราชสีมา',
    province_en: 'Nakhon Ratchasima',
    price_thb_per_kg: 3.65,
    low_thb_per_kg: 3.4,
    high_thb_per_kg: 3.9,
    price_raw: 3.65,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 2,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'maize',
    product: 'maize145',
    product_name_th: 'ข้าวโพดเลี้ยงสัตว์',
    product_name_en: 'Maize 14.5% moisture',
    market_th: 'ตลาดนครสวรรค์',
    market_en: 'Nakhon Sawan market',
    province_th: 'นครสวรรค์',
    province_en: 'Nakhon Sawan',
    price_thb_per_kg: 10.5,
    low_thb_per_kg: 10.0,
    high_thb_per_kg: 11.0,
    price_raw: 10.5,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 4,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'sugarcane',
    product: 'sugarcane',
    product_name_th: 'อ้อยโรงงาน',
    product_name_en: 'Factory sugarcane',
    market_th: 'โรงงานน้ำตาลสุรินทร์',
    market_en: 'Surin sugar mill',
    province_th: 'สุรินทร์',
    province_en: 'Surin',
    price_thb_per_kg: 1.1,
    low_thb_per_kg: 1.0,
    high_thb_per_kg: 1.2,
    price_raw: 1.1,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 2,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'rubber',
    product: 'rubber_sheet3',
    product_name_th: 'ยางพาราแผ่นดิบ ชั้น 3',
    product_name_en: 'RSS3 rubber sheet',
    market_th: 'ตลาดยางสงขลา',
    market_en: 'Songkhla rubber market',
    province_th: 'สงขลา',
    province_en: 'Songkhla',
    price_thb_per_kg: 81.55,
    low_thb_per_kg: 79.0,
    high_thb_per_kg: 84.0,
    price_raw: 81.55,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 5,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'oil_palm',
    product: 'palm_ffb15',
    product_name_th: 'ปาล์มน้ำมัน',
    product_name_en: 'Oil palm FFB',
    market_th: 'ลานเทสุราษฎร์',
    market_en: 'Surat palm yard',
    province_th: 'สุราษฎร์ธานี',
    province_en: 'Surat Thani',
    price_thb_per_kg: 7.0,
    low_thb_per_kg: 6.5,
    high_thb_per_kg: 7.4,
    price_raw: 7.0,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 3,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
  {
    crop: 'pineapple',
    product: 'pineapple',
    product_name_th: 'สับปะรดโรงงาน',
    product_name_en: 'Factory pineapple',
    market_th: 'ตลาดประจวบ',
    market_en: 'Prachuap market',
    province_th: 'ประจวบคีรีขันธ์',
    province_en: 'Prachuap Khiri Khan',
    price_thb_per_kg: 12.1,
    low_thb_per_kg: 11.0,
    high_thb_per_kg: 13.0,
    price_raw: 12.1,
    unit_raw: 'THB/kg',
    unit: 'THB/kg',
    date: '2026-11-27',
    n_markets: 2,
    source: 'sample',
    source_url: '',
    period: 'daily',
  },
];

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in vars ? String(vars[k]) : m,
  );
}

function formatPerKg(n: number, f: FpStrings): string {
  return `฿${Number.isFinite(n) ? n.toFixed(2) : '—'}${f.perKg}`;
}

function parseQty(text: string): number {
  const n = Number(text.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
}

function isCrop(value: string): value is Crop {
  return (CROPS as readonly string[]).includes(value);
}

function isNoBuyersError(e: unknown): boolean {
  if (e instanceof ApiError) {
    if (e.status === 404) return true;
    return /NO_BUYERS_FOR_CROP/i.test(e.message);
  }
  const msg = e instanceof Error ? e.message : String(e);
  return /NO_BUYERS_FOR_CROP/i.test(msg) || /\b404\b/.test(msg);
}

function reasonLabel(code: string, f: FpStrings): string {
  return (f.reasons as Record<string, string>)[code] ?? code.replace(/_/g, ' ');
}

function buyerLabel(o: OfferBreakdown, lang: Lang): string {
  return buyerDisplayName(o, lang);
}

/** Buyer flagged HIGHEST_HEADLINE_PRICE, else the max sticker price. */
function findHeadlineBuyer(offers: OfferBreakdown[]): OfferBreakdown | undefined {
  return (
    offers.find((o) => o.reason_codes.includes('HIGHEST_HEADLINE_PRICE')) ??
    offers.reduce<OfferBreakdown | undefined>(
      (best, o) => (!best || o.offer_thb_per_kg > best.offer_thb_per_kg ? o : best),
      undefined,
    )
  );
}

/** One newest quote per crop, stable crop order. */
function latestPerCrop(quotes: MarketPriceQuote[]): MarketPriceQuote[] {
  const byCrop = new Map<string, MarketPriceQuote>();
  for (const q of quotes) {
    const key = q.crop || q.product;
    const prev = byCrop.get(key);
    if (!prev || (q.date && prev.date && q.date > prev.date) || !prev.date) {
      byCrop.set(key, q);
    }
  }
  const ordered: MarketPriceQuote[] = [];
  for (const c of CROPS) {
    const hit = byCrop.get(c);
    if (hit) {
      ordered.push(hit);
      byCrop.delete(c);
    }
  }
  for (const q of byCrop.values()) ordered.push(q);
  return ordered;
}

/** Prefer live NABC rows; fill missing crops from sample so the list stays rich. */
function mergeWithSample(live: MarketPriceQuote[]): MarketPriceQuote[] {
  const byCrop = new Map<string, MarketPriceQuote>();
  for (const q of latestPerCrop(live)) {
    byCrop.set(q.crop || q.product, q);
  }
  for (const s of SAMPLE_QUOTES) {
    const key = s.crop || s.product;
    if (!byCrop.has(key)) byCrop.set(key, s);
  }
  return latestPerCrop([...byCrop.values()]);
}

function adviceBand(
  result: AnalyseOfferResponse,
  sampleRef?: number | null,
): AdviceBand | null {
  const ref =
    result.reference_thb_per_kg ??
    (sampleRef != null && Number.isFinite(sampleRef) ? sampleRef : null);
  if (ref == null || ref <= 0) return null;
  const offer = result.offer_thb_per_kg;
  const diff = result.vs_reference_thb_per_kg ?? offer - ref;
  if (Math.abs(diff) <= AROUND_BAND_THB) return 'around';
  return diff > 0 ? 'above' : 'below';
}

export default function FairPriceScreen() {
  const { t, lang } = useLanguage();
  const { profile } = useOnboarding();
  const f = t.fairprice;
  const seeded = primaryFairPriceDefaults(profile?.parcels ?? []);
  const initialCrop: Crop =
    seeded && isCrop(seeded.crop) ? seeded.crop : DEFAULT_CROP;
  const initialQty = seeded?.quantity_kg ?? DEFAULT_QTY_KG;

  const [crop, setCrop] = useState<Crop>(initialCrop);
  const [qtyText, setQtyText] = useState(String(initialQty));
  const [offerText, setOfferText] = useState(DEFAULT_OFFERS[initialCrop]);
  const [transportText, setTransportText] = useState(DEFAULT_TRANSPORT);

  const [quotes, setQuotes] = useState<MarketPriceQuote[]>([]);
  const [usingSample, setUsingSample] = useState(false);
  const [marketDisclaimer, setMarketDisclaimer] = useState('');
  const [marketLoading, setMarketLoading] = useState(true);

  const [compareResult, setCompareResult] = useState<FairPriceResult | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<CompareError | null>(null);

  const [analyse, setAnalyse] = useState<AnalyseOfferResponse | null>(null);
  const [analyseLoading, setAnalyseLoading] = useState(false);
  const [analyseError, setAnalyseError] = useState(false);

  const qty = parseQty(qtyText);
  const qtyValid = qty > 0;
  const offer = parseQty(offerText);
  const offerValid = offer > 0;
  const transport = parseQty(transportText);
  const transportValid = Number.isFinite(transport) && transport >= 0;

  const displayQuotes = latestPerCrop(quotes);
  const marketRef =
    displayQuotes.find((q) => q.crop === crop && q.price_thb_per_kg != null)
      ?.price_thb_per_kg ??
    displayQuotes.find((q) => q.price_thb_per_kg != null)?.price_thb_per_kg ??
    null;

  const loadMarket = useCallback(async () => {
    setMarketLoading(true);
    try {
      const res = await client.getMarketPrices({ limit: 1 });
      const list = res.quotes ?? [];
      if (list.length === 0) {
        setQuotes(SAMPLE_QUOTES);
        setUsingSample(true);
        setMarketDisclaimer('');
      } else {
        const merged = mergeWithSample(list);
        setQuotes(merged);
        setUsingSample(merged.some((q) => q.source === 'sample'));
        setMarketDisclaimer(localize(lang, res.disclaimer_en, res.disclaimer_th));
      }
    } catch {
      setQuotes(SAMPLE_QUOTES);
      setUsingSample(true);
      setMarketDisclaimer('');
    } finally {
      setMarketLoading(false);
    }
  }, [lang]);

  const runCompare = useCallback(
    async (body: FairPriceRequest) => {
      setCompareLoading(true);
      setCompareError(null);
      try {
        const res = await client.compareFairPrice(body);
        if (!res.offers?.length) {
          setCompareResult(null);
          setCompareError({ kind: 'noBuyers', crop: body.crop });
          return;
        }
        setCompareResult(res);
      } catch (e) {
        setCompareResult(null);
        setCompareError(
          isNoBuyersError(e)
            ? { kind: 'noBuyers', crop: body.crop }
            : { kind: 'generic' },
        );
      } finally {
        setCompareLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadMarket();
  }, [loadMarket]);

  // Demo path: auto-rank buyers when crop changes (rice wow on first paint).
  // Qty edits use the Compare button so we don't hammer the API while typing.
  useEffect(() => {
    if (!qtyValid) return;
    void runCompare({ crop, quantity_kg: qty });
    // qty intentionally omitted — captured from latest render when crop changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crop, runCompare]);

  const onSelectCrop = useCallback((c: Crop) => {
    setCrop(c);
    setOfferText(DEFAULT_OFFERS[c]);
    setAnalyse(null);
  }, []);

  const onAnalyse = useCallback(async () => {
    if (!qtyValid || !offerValid || !transportValid) return;
    setAnalyseLoading(true);
    setAnalyseError(false);
    try {
      setAnalyse(
        await client.analyseOffer({
          crop,
          quantity_kg: qty,
          offer_thb_per_kg: offer,
          transport_thb: transport,
        }),
      );
    } catch {
      setAnalyse(null);
      setAnalyseError(true);
    } finally {
      setAnalyseLoading(false);
    }
  }, [crop, offer, offerValid, qty, qtyValid, transport, transportValid]);

  const onCompareTap = useCallback(() => {
    if (!qtyValid) return;
    void runCompare({ crop, quantity_kg: qty });
  }, [crop, qty, qtyValid, runCompare]);

  const band = analyse ? adviceBand(analyse, marketRef) : null;
  const totalSale = analyse?.gross_thb ?? null;
  const afterTransport =
    analyse != null ? analyse.gross_thb - analyse.transport_thb : null;

  const compareErrorMessage =
    compareError?.kind === 'noBuyers'
      ? fill(f.noBuyers, { crop: f.crops[crop] ?? compareError.crop })
      : compareError
        ? t.common.error
        : null;

  return (
    <ScreenBackground>
      <ScreenScroll>
        <Enter>
          <ScreenTopBar />
          <BrandHeader title={f.title} />
        </Enter>

        {/* 1 — Market Prices */}
        <Enter delayMs={40}>
          <Text style={styles.section}>{f.marketSection}</Text>
          {usingSample ? (
            <Text style={styles.sampleBadge}>{f.marketSample}</Text>
          ) : null}
          {marketLoading ? (
            <LoadingState bare />
          ) : displayQuotes.length === 0 ? (
            <Card>
              <Text style={styles.helper}>{f.marketEmpty}</Text>
            </Card>
          ) : (
            <Card elevated>
              <View style={styles.tableHeader}>
                <Text style={[styles.colCrop, styles.headerCell]}>{f.marketColCrop}</Text>
                <Text style={[styles.colPrice, styles.headerCell]}>{f.marketColPrice}</Text>
                <Text style={[styles.colMarket, styles.headerCell]}>{f.marketColMarket}</Text>
              </View>
              {displayQuotes.map((q, i) => (
                <MarketTableRow
                  key={`${q.crop}-${q.product}-${q.date}`}
                  quote={q}
                  f={f}
                  lang={lang}
                  last={i === displayQuotes.length - 1}
                />
              ))}
              {marketDisclaimer ? (
                <Text style={[styles.helper, { marginTop: spacing.sm }]}>
                  {marketDisclaimer}
                </Text>
              ) : null}
            </Card>
          )}
        </Enter>

        {/* 2 — Compare buyers (demo wow: co-op nets more than Bangkok mill) */}
        <Enter delayMs={60}>
          <Text style={styles.section}>{f.ranking}</Text>
          <Card elevated>
            <Text style={styles.label}>{f.crop}</Text>
            <View style={styles.chips}>
              {CROPS.map((c) => {
                const active = c === crop;
                return (
                  <Pressable
                    key={c}
                    onPress={() => onSelectCrop(c)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {f.crops[c]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Field
              label={f.quantity}
              value={qtyText}
              onChange={setQtyText}
              invalid={!qtyValid}
            />
            <Text style={qtyValid ? styles.helper : styles.helperError}>
              {qtyValid
                ? fill(f.tonnes, { t: (qty / 1000).toFixed(1) })
                : f.invalidQuantity}
            </Text>

            <Pressable
              onPress={onCompareTap}
              disabled={!qtyValid || compareLoading}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.btn,
                (!qtyValid || compareLoading) && styles.btnDisabled,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.btnText}>
                {compareLoading ? f.comparing : f.compare}
              </Text>
            </Pressable>
          </Card>
        </Enter>

        {compareErrorMessage ? (
          <Enter delayMs={70}>
            <ErrorState bare message={compareErrorMessage} onRetry={onCompareTap} />
          </Enter>
        ) : null}

        {compareResult ? (
          <CompareResults result={compareResult} f={f} lang={lang} />
        ) : null}

        {/* 3 — Analyse an Offer */}
        <Enter delayMs={90}>
          <Text style={styles.section}>{f.analyseSection}</Text>
          <Card elevated>
            <Field
              label={f.offerPrice}
              value={offerText}
              onChange={setOfferText}
              invalid={!offerValid}
            />
            <Field
              label={f.transportTotal}
              value={transportText}
              onChange={setTransportText}
              invalid={!transportValid}
            />

            <Pressable
              onPress={() => void onAnalyse()}
              disabled={!qtyValid || !offerValid || !transportValid || analyseLoading}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.btn,
                (!qtyValid || !offerValid || !transportValid || analyseLoading) &&
                  styles.btnDisabled,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.btnText}>
                {analyseLoading ? f.analysing : f.analyse}
              </Text>
            </Pressable>

            {analyseError ? (
              <ErrorState bare message={t.common.error} onRetry={() => void onAnalyse()} />
            ) : null}

            {analyse && totalSale != null && afterTransport != null ? (
              <View style={styles.resultBlock}>
                <View style={styles.resultRow}>
                  <Text style={styles.meta}>{f.totalSale}</Text>
                  <Money amount={totalSale} />
                </View>
                <View style={styles.resultRow}>
                  <Text style={styles.meta}>{f.afterTransport}</Text>
                  <Money amount={Math.round(afterTransport)} />
                </View>
                {analyse.reference_thb_per_kg != null ? (
                  <Text style={styles.helper}>
                    {fill(f.reference, {
                      price: analyse.reference_thb_per_kg.toFixed(2),
                      date: analyse.reference_date ?? '—',
                    })}
                  </Text>
                ) : marketRef != null ? (
                  <Text style={styles.helper}>
                    {fill(f.reference, {
                      price: marketRef.toFixed(2),
                      date: usingSample ? f.marketSampleShort : '—',
                    })}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </Card>
        </Enter>

        {/* 4 — AI Advice */}
        {analyse ? (
          <Enter delayMs={110}>
            <Text style={styles.section}>{f.adviceSection}</Text>
            <AdviceCard result={analyse} band={band} f={f} lang={lang} />
          </Enter>
        ) : null}
      </ScreenScroll>
    </ScreenBackground>
  );
}

function CompareResults({
  result,
  f,
  lang,
}: {
  result: FairPriceResult;
  f: FpStrings;
  lang: Lang;
}) {
  const best =
    result.offers.find((o) => o.buyer_id === result.best_buyer_id) ?? result.offers[0];
  const headline = findHeadlineBuyer(result.offers);
  const extra = Math.round(result.extra_vs_highest_headline_thb ?? 0);
  const showExtra = extra > 0 && headline && headline.buyer_id !== best.buyer_id;
  const summary = localize(lang, result.summary_en, result.summary_th);
  const showSummary = Boolean(summary) && !(lang === 'en' && containsThai(summary));

  return (
    <>
      <StaggerIn index={0}>
        <Card style={styles.callout} elevated>
          <Text style={styles.calloutLabel}>{f.bestDeal}</Text>
          {showExtra ? (
            <>
              <Text style={styles.calloutTitle}>
                {fill(f.calloutExtra, {
                  buyer: buyerLabel(best, lang),
                  amount: formatThb(extra, lang),
                })}
              </Text>
              <Text style={styles.calloutSub}>
                {fill(f.calloutVsHeadline, { buyer: buyerLabel(headline, lang) })}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.calloutTitle}>
                {fill(f.calloutSimple, { buyer: buyerLabel(best, lang) })}
              </Text>
              <Text style={styles.calloutSub}>
                {fill(f.calloutNet, { amount: formatThb(best.net_thb, lang) })}
              </Text>
            </>
          )}
          {showSummary ? <Text style={styles.summary}>{summary}</Text> : null}
        </Card>
      </StaggerIn>

      {result.offers.map((o, index) => (
        <StaggerIn key={o.buyer_id} index={index + 1}>
          <OfferCard
            offer={o}
            f={f}
            lang={lang}
            isBest={o.buyer_id === best.buyer_id}
            isHeadline={o.buyer_id === headline?.buyer_id}
          />
        </StaggerIn>
      ))}
    </>
  );
}

function OfferCard({
  offer: o,
  f,
  lang,
  isBest,
  isHeadline,
}: {
  offer: OfferBreakdown;
  f: FpStrings;
  lang: Lang;
  isBest: boolean;
  isHeadline: boolean;
}) {
  const slow = o.days_to_payment > SLOW_PAYMENT_DAYS;
  const reasons = o.reason_codes.filter((c) => c !== 'HIGHEST_HEADLINE_PRICE');

  return (
    <Card style={isBest ? styles.bestCard : undefined}>
      <View style={styles.row}>
        <View style={[styles.rank, isBest && styles.rankBest]}>
          <Text style={[styles.rankText, isBest && styles.rankTextBest]}>{o.rank}</Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {buyerLabel(o, lang)}
        </Text>
        {isBest ? (
          <View style={styles.bestBadge}>
            <Text style={styles.bestBadgeText}>{f.bestBadge}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.tags}>
        <View style={[styles.tag, slow ? styles.tagWarning : styles.tagNeutral]}>
          <Text style={[styles.tagText, slow && styles.tagTextWarning]}>
            {o.days_to_payment === 1
              ? f.paymentDaysOne
              : fill(f.paymentDays, { days: o.days_to_payment })}
          </Text>
        </View>
        {isHeadline ? (
          <View style={[styles.tag, styles.tagAccent]}>
            <Text style={[styles.tagText, styles.tagTextAccent]}>{f.headlineTag}</Text>
          </View>
        ) : null}
        {reasons.map((c) => (
          <View
            key={c}
            style={[styles.tag, c === 'HIGHEST_NET' ? styles.tagGood : styles.tagNeutral]}>
            <Text
              style={[
                styles.tagText,
                c === 'HIGHEST_NET' && styles.tagTextGood,
                c === 'NET_NEGATIVE' && styles.tagTextDanger,
              ]}>
              {reasonLabel(c, f)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.priceRow}>
        <View>
          <Text style={styles.meta}>{f.sticker}</Text>
          <Text style={styles.sticker}>{formatPerKg(o.offer_thb_per_kg, f)}</Text>
        </View>
        <Text style={styles.arrow}>→</Text>
        <View>
          <Text style={styles.meta}>{f.netPerKg}</Text>
          <Text style={styles.netPerKg}>{formatPerKg(o.net_thb_per_kg, f)}</Text>
        </View>
        <View style={styles.netTotal}>
          <Text style={styles.meta}>{f.netTotal}</Text>
          <Money amount={o.net_thb} />
        </View>
      </View>

      <BreakdownBar offer={o} />
    </Card>
  );
}

function MarketTableRow({
  quote,
  f,
  lang,
  last,
}: {
  quote: MarketPriceQuote;
  f: FpStrings;
  lang: Lang;
  last: boolean;
}) {
  const cropLabel =
    quote.crop && isCrop(quote.crop)
      ? f.crops[quote.crop]
      : localize(lang, quote.product_name_en, quote.product_name_th);

  return (
    <View style={[styles.tableRow, !last && styles.tableRowBorder]}>
      <Text style={styles.colCrop} numberOfLines={1}>
        {cropLabel}
      </Text>
      <Text style={styles.colPrice}>
        {quote.price_thb_per_kg != null
          ? formatPerKg(quote.price_thb_per_kg, f)
          : '—'}
      </Text>
      <Text style={styles.colMarket} numberOfLines={2}>
        {localize(lang, quote.market_en, quote.market_th)}
      </Text>
    </View>
  );
}

function AdviceCard({
  result,
  band,
  f,
  lang,
}: {
  result: AnalyseOfferResponse;
  band: AdviceBand | null;
  f: FpStrings;
  lang: Lang;
}) {
  const explanation = localize(lang, result.explanation_en, result.explanation_th);
  const bandLabel =
    band === 'above'
      ? f.adviceAbove
      : band === 'below'
        ? f.adviceBelow
        : band === 'around'
          ? f.adviceAround
          : f.adviceUnknown;
  const bandStyle =
    band === 'above'
      ? styles.bandAbove
      : band === 'below'
        ? styles.bandBelow
        : band === 'around'
          ? styles.bandAround
          : styles.bandUnknown;

  return (
    <Card style={{ ...styles.adviceCard, ...bandStyle }} elevated>
      <Text style={styles.adviceBand}>{bandLabel}</Text>
      {explanation ? <Text style={styles.adviceBody}>{explanation}</Text> : null}
    </Card>
  );
}

function Field({
  label,
  value,
  onChange,
  invalid = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        inputMode="numeric"
        style={[styles.input, invalid && styles.inputInvalid]}
        placeholderTextColor={colors.tabInactive}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: { ...typography.subtitle },
  sampleBadge: {
    ...typography.caption,
    color: colors.accentDeep,
    fontFamily: fonts.sansMedium,
    marginTop: -spacing.sm,
  },
  label: { ...typography.label, color: colors.textSecondary },
  helper: { ...typography.caption },
  helperError: { ...typography.caption, color: colors.danger },
  meta: { ...typography.caption, fontSize: 12, color: colors.textSecondary },
  summary: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },

  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  tableRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
  },
  headerCell: {
    ...typography.caption,
    color: colors.textSecondary,
    fontFamily: fonts.sansMedium,
  },
  colCrop: {
    flex: 1.2,
    ...typography.body,
    fontFamily: fonts.sansMedium,
    color: colors.text,
  },
  colPrice: {
    flex: 0.9,
    ...typography.body,
    fontFamily: fonts.money,
    color: colors.primary,
    textAlign: 'right',
  },
  colMarket: {
    flex: 1.1,
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'right',
  },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: {
    ...typography.body,
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  chipTextActive: { color: colors.textOnPrimary, fontFamily: fonts.sansBold },

  input: {
    ...typography.subtitle,
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.white,
  },
  inputInvalid: { borderColor: colors.danger },

  btn: {
    backgroundColor: colors.primary,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  btnDisabled: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { color: colors.textOnPrimary, fontFamily: fonts.sansBold, fontSize: 16 },

  callout: {
    backgroundColor: colors.primarySoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    gap: spacing.xs,
  },
  calloutLabel: { ...typography.label, color: colors.primary },
  calloutTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
  },
  calloutSub: { ...typography.caption, color: colors.textSecondary, fontSize: 14 },

  bestCard: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  rankBest: { backgroundColor: colors.primary },
  rankText: { fontFamily: fonts.sansBold, color: colors.textSecondary },
  rankTextBest: { color: colors.textOnPrimary },
  cardTitle: {
    flex: 1,
    ...typography.subtitle,
    fontSize: 16,
  },
  bestBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  bestBadgeText: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  tag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  tagNeutral: {},
  tagWarning: { backgroundColor: colors.warningSoft },
  tagAccent: { backgroundColor: colors.accentSoft },
  tagGood: { backgroundColor: colors.successSoft },
  tagText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
  },
  tagTextWarning: { color: colors.accentDeep },
  tagTextAccent: { color: colors.accentDeep },
  tagTextGood: { color: colors.primary },
  tagTextDanger: { color: colors.danger },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  sticker: {
    fontFamily: fonts.money,
    fontSize: 16,
    color: colors.textSecondary,
  },
  netPerKg: {
    fontFamily: fonts.money,
    fontSize: 16,
    color: colors.primary,
  },
  arrow: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: 2,
  },
  netTotal: { marginLeft: 'auto', alignItems: 'flex-end' },

  resultBlock: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },

  adviceCard: {
    borderWidth: 1.5,
  },
  bandAbove: {
    backgroundColor: colors.successSoft,
    borderColor: colors.primary,
  },
  bandAround: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  bandBelow: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
  },
  bandUnknown: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.borderSoft,
  },
  adviceBand: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
  },
  adviceBody: {
    ...typography.body,
    color: colors.textSecondary,
  },
});

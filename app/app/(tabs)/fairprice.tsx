import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { client } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenScroll } from '@/src/components/ScreenScroll';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import type { Lang, Strings } from '@/src/i18n';
import { localize } from '@/src/i18n';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { primaryFairPriceDefaults } from '@/src/onboarding/storage';
import {
  colors,
  fonts,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type { AnalyseOfferResponse, MarketPriceQuote } from '@/src/types';

const CROPS = ['jasmine_rice', 'cassava'] as const;
type Crop = (typeof CROPS)[number];

const DEFAULT_CROP: Crop = 'jasmine_rice';
const DEFAULT_QTY_KG = 6000;
const DEFAULT_OFFER_RICE = '15.50';
const DEFAULT_OFFER_CASSAVA = '3.85';
const DEFAULT_TRANSPORT = '1200';

/** ± THB/kg band treated as “around” market. */
const AROUND_BAND_THB = 0.5;

type FpStrings = Strings['fairprice'];
type AdviceBand = 'below' | 'around' | 'above';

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
    seeded && (seeded.crop === 'jasmine_rice' || seeded.crop === 'cassava')
      ? seeded.crop
      : DEFAULT_CROP;
  const initialQty = seeded?.quantity_kg ?? DEFAULT_QTY_KG;

  const [crop, setCrop] = useState<Crop>(initialCrop);
  const [qtyText, setQtyText] = useState(String(initialQty));
  const [offerText, setOfferText] = useState(
    initialCrop === 'cassava' ? DEFAULT_OFFER_CASSAVA : DEFAULT_OFFER_RICE,
  );
  const [transportText, setTransportText] = useState(DEFAULT_TRANSPORT);

  const [quotes, setQuotes] = useState<MarketPriceQuote[]>([]);
  const [usingSample, setUsingSample] = useState(false);
  const [marketDisclaimer, setMarketDisclaimer] = useState('');
  const [marketLoading, setMarketLoading] = useState(true);

  const [analyse, setAnalyse] = useState<AnalyseOfferResponse | null>(null);
  const [analyseLoading, setAnalyseLoading] = useState(false);
  const [analyseError, setAnalyseError] = useState(false);

  const qty = parseQty(qtyText);
  const qtyValid = qty > 0;
  const offer = parseQty(offerText);
  const offerValid = offer > 0;
  const transport = parseQty(transportText);
  const transportValid = Number.isFinite(transport) && transport >= 0;

  const cropQuotes = quotes.filter((q) => !q.crop || q.crop === crop);
  const displayQuotes = cropQuotes.length > 0 ? cropQuotes : quotes;
  const marketRef =
    displayQuotes.find((q) => q.price_thb_per_kg != null)?.price_thb_per_kg ?? null;

  const loadMarket = useCallback(
    async (c: Crop) => {
      setMarketLoading(true);
      try {
        const res = await client.getMarketPrices({ crop: c, limit: 5 });
        const list = res.quotes ?? [];
        if (list.length === 0) {
          setQuotes(SAMPLE_QUOTES.filter((q) => q.crop === c));
          setUsingSample(true);
          setMarketDisclaimer('');
        } else {
          setQuotes(list);
          setUsingSample(false);
          setMarketDisclaimer(localize(lang, res.disclaimer_en, res.disclaimer_th));
        }
      } catch {
        setQuotes(SAMPLE_QUOTES.filter((q) => q.crop === c));
        setUsingSample(true);
        setMarketDisclaimer('');
      } finally {
        setMarketLoading(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    void loadMarket(crop);
  }, [crop, loadMarket]);

  const onSelectCrop = useCallback((c: Crop) => {
    setCrop(c);
    setOfferText(c === 'cassava' ? DEFAULT_OFFER_CASSAVA : DEFAULT_OFFER_RICE);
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

  const band = analyse ? adviceBand(analyse, marketRef) : null;
  const totalSale = analyse?.gross_thb ?? null;
  const afterTransport =
    analyse != null ? analyse.gross_thb - analyse.transport_thb : null;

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
            <View style={styles.marketList}>
              {displayQuotes.slice(0, 4).map((q, i) => (
                <MarketRow key={`${q.product}-${q.date}-${i}`} quote={q} f={f} lang={lang} />
              ))}
              {marketDisclaimer ? (
                <Text style={styles.helper}>{marketDisclaimer}</Text>
              ) : null}
            </View>
          )}
        </Enter>

        {/* 2 — Analyse an Offer */}
        <Enter delayMs={70}>
          <Text style={styles.section}>{f.analyseSection}</Text>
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

        {/* 3 — AI Advice */}
        {analyse ? (
          <Enter delayMs={100}>
            <Text style={styles.section}>{f.adviceSection}</Text>
            <AdviceCard result={analyse} band={band} f={f} lang={lang} />
          </Enter>
        ) : null}
      </ScreenScroll>
    </ScreenBackground>
  );
}

function MarketRow({
  quote,
  f,
  lang,
}: {
  quote: MarketPriceQuote;
  f: FpStrings;
  lang: Lang;
}) {
  return (
    <Card elevated>
      <Text style={styles.cardTitle}>
        {localize(lang, quote.product_name_en, quote.product_name_th)}
      </Text>
      <Text style={styles.priceHero}>
        {quote.price_thb_per_kg != null
          ? formatPerKg(quote.price_thb_per_kg, f)
          : '—'}
      </Text>
      <Text style={styles.helper}>
        {localize(lang, quote.market_en, quote.market_th)}
        {quote.province_en || quote.province_th
          ? ` · ${localize(lang, quote.province_en, quote.province_th)}`
          : ''}
      </Text>
      {quote.source === 'sample' ? null : (
        <Text style={styles.meta}>
          {fill(f.marketSource, { source: quote.source, date: quote.date })}
        </Text>
      )}
    </Card>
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

  marketList: { gap: spacing.md },
  cardTitle: { ...typography.subtitle },
  priceHero: {
    fontFamily: fonts.money,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: 0.3,
    color: colors.primary,
  },

  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.body, color: colors.text, fontFamily: fonts.sansMedium },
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

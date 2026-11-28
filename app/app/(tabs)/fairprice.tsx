import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { client } from '@/src/api/client';
import { BreakdownBar } from '@/src/components/BreakdownBar';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import type { Lang, Strings } from '@/src/i18n';
import { containsThai, localize } from '@/src/i18n';
import { buyerDisplayName } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { FairPriceRequest, FairPriceResult, OfferBreakdown } from '@/src/types';

const CROPS = ['jasmine_rice', 'cassava'] as const;
type Crop = (typeof CROPS)[number];

const DEFAULT_CROP: Crop = 'jasmine_rice';
const DEFAULT_QTY_KG = 6000;
const SLOW_PAYMENT_DAYS = 14;

type FpStrings = Strings['fairprice'];

/** Stored as a kind (not a string) so the message follows the EN/TH toggle. */
type LoadError = { kind: 'noBuyers'; crop: string } | { kind: 'generic' };

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in vars ? String(vars[k]) : m,
  );
}

function formatThb(n: number, lang: Lang): string {
  const locale = lang === 'en' ? 'en-US' : 'th-TH';
  return `฿${new Intl.NumberFormat(locale).format(Math.round(n))}`;
}

function formatPerKg(n: number, f: FpStrings): string {
  return `฿${Number.isFinite(n) ? n.toFixed(2) : '-'}${f.perKg}`;
}

function reasonLabel(code: string, f: FpStrings): string {
  return (f.reasons as Record<string, string>)[code] ?? code;
}

function cropLabel(crop: string, f: FpStrings): string {
  return (f.crops as Record<string, string>)[crop] ?? crop;
}

function buyerLabel(o: OfferBreakdown, lang: Lang): string {
  return buyerDisplayName(o, lang);
}

function parseQty(text: string): number {
  const n = Number(text.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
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

export default function FairPriceScreen() {
  const { t, lang } = useLanguage();
  const f = t.fairprice;
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [qtyText, setQtyText] = useState(String(DEFAULT_QTY_KG));
  const [result, setResult] = useState<FairPriceResult | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const qty = parseQty(qtyText);
  const qtyValid = qty > 0;

  const compare = useCallback(async (body: FairPriceRequest) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await client.compareFairPrice(body);
      if (id !== requestId.current) return;
      if (!res.offers?.length) throw new Error('API 404: no offers');
      setResult(res);
    } catch (e) {
      if (id !== requestId.current) return;
      const msg = e instanceof Error ? e.message : '';
      setResult(null);
      setError(/\b404\b/.test(msg) ? { kind: 'noBuyers', crop: body.crop } : { kind: 'generic' });
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Open the demo with results for the defaults.
  useEffect(() => {
    void compare({ crop: DEFAULT_CROP, quantity_kg: DEFAULT_QTY_KG });
  }, [compare]);

  const onCompare = useCallback(() => {
    if (!qtyValid) return;
    void compare({ crop, quantity_kg: qty });
  }, [compare, crop, qty, qtyValid]);

  const errorMessage =
    error?.kind === 'noBuyers'
      ? fill(f.noBuyers, { crop: cropLabel(error.crop, f) })
      : t.common.error;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <View>
        <Text style={styles.title}>{f.title}</Text>
        <Text style={styles.sub}>{f.subtitle}</Text>
      </View>

      {/* Inputs */}
      <Card>
        <Text style={styles.label}>{f.crop}</Text>
        <View style={styles.chips}>
          {CROPS.map((c) => {
            const active = c === crop;
            return (
              <Pressable
                key={c}
                onPress={() => setCrop(c)}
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

        <Text style={styles.label}>{f.quantity}</Text>
        <TextInput
          value={qtyText}
          onChangeText={setQtyText}
          keyboardType="numeric"
          inputMode="numeric"
          returnKeyType="done"
          onSubmitEditing={onCompare}
          style={[styles.input, !qtyValid && styles.inputInvalid]}
          placeholder={String(DEFAULT_QTY_KG)}
          placeholderTextColor={colors.tabInactive}
        />
        <Text style={qtyValid ? styles.helper : styles.helperError}>
          {qtyValid
            ? fill(f.tonnes, { t: (qty / 1000).toFixed(1) })
            : f.invalidQuantity}
        </Text>

        <Pressable
          onPress={onCompare}
          disabled={!qtyValid || loading}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.btn,
            (!qtyValid || loading) && styles.btnDisabled,
            pressed && styles.btnPressed,
          ]}>
          <Text style={styles.btnText}>{f.compare}</Text>
        </Pressable>
      </Card>

      {/* Results */}
      {loading ? (
        <View style={styles.stateBox}>
          <LoadingState />
        </View>
      ) : error || !result ? (
        <View style={styles.stateBox}>
          <ErrorState message={errorMessage} onRetry={onCompare} />
        </View>
      ) : (
        <Results result={result} f={f} lang={lang} />
      )}
    </ScrollView>
  );
}

function Results({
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
      <Card style={styles.callout}>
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

      <Text style={styles.section}>{f.ranking}</Text>
      {result.offers.map((o) => (
        <OfferCard
          key={o.buyer_id}
          offer={o}
          f={f}
          lang={lang}
          isBest={o.buyer_id === best.buyer_id}
          isHeadline={o.buyer_id === headline?.buyer_id}
        />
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
          <Money
            amount={o.net_thb}
            style={o.net_thb < 0 ? { color: colors.danger } : undefined}
          />
        </View>
      </View>

      <BreakdownBar offer={o} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title: { ...typography.title },
  sub: { ...typography.caption },
  label: { ...typography.caption, color: colors.text, fontWeight: '600' },

  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.body, color: colors.text },
  chipTextActive: { color: colors.white, fontWeight: '700' },

  input: {
    ...typography.subtitle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg,
  },
  inputInvalid: { borderColor: colors.danger },
  helper: { ...typography.caption },
  helperError: { ...typography.caption, color: colors.danger },

  btn: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  btnDisabled: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { color: colors.white, fontWeight: '700', fontSize: 16 },

  stateBox: { minHeight: 200 },

  callout: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  calloutLabel: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  calloutTitle: { ...typography.subtitle, fontSize: 18, color: colors.text },
  calloutSub: { ...typography.caption },
  summary: { ...typography.body, color: colors.textMuted },

  section: { ...typography.subtitle },

  bestCard: { borderColor: colors.primary, borderWidth: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  rankBest: { backgroundColor: colors.primary },
  rankText: { fontWeight: '700', color: colors.textMuted },
  rankTextBest: { color: colors.white },
  cardTitle: { ...typography.subtitle, flex: 1 },
  bestBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  bestBadgeText: { color: colors.white, fontWeight: '700', fontSize: 12 },

  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  tagNeutral: { backgroundColor: colors.surface },
  tagWarning: { backgroundColor: '#F6E7C1' },
  tagAccent: { backgroundColor: '#F3DFC4' },
  tagGood: { backgroundColor: colors.primarySoft },
  tagText: { fontSize: 12, color: colors.textMuted },
  tagTextWarning: { color: colors.warning, fontWeight: '700' },
  tagTextAccent: { color: colors.accent, fontWeight: '700' },
  tagTextGood: { color: colors.primary, fontWeight: '700' },
  tagTextDanger: { color: colors.danger, fontWeight: '700' },

  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  meta: { ...typography.caption, fontSize: 12 },
  sticker: { ...typography.body, color: colors.textMuted },
  arrow: { ...typography.body, color: colors.textMuted, paddingBottom: 1 },
  netPerKg: { ...typography.body, fontWeight: '700' },
  netTotal: { flex: 1, alignItems: 'flex-end' },
});

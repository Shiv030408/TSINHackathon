// T3 — Harvest Prediction tab.
import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { client } from '@/src/api/client';
import { Monogram } from '@/src/components/AppIcon';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn } from '@/src/components/motion';
import { SafeGradient } from '@/src/components/SafeGradient';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { localize } from '@/src/i18n';
import { cropDisplayName } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { newParcel, type OnboardingParcel } from '@/src/onboarding/storage';
import {
  colors,
  continuous,
  fonts,
  formatThb,
  layout,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type { HarvestIncomeResponse, HarvestPrediction } from '@/src/types';

// Crops with a NABC farm-gate price (the calculator's default price source).
const CALC_CROPS = ['jasmine_rice', 'cassava', 'maize', 'rubber', 'oil_palm'] as const;

// Seed data is anchored to this date (end of the 90-day price history), matching
// demo_today() in api/app/services/harvest.py. Override with EXPO_PUBLIC_DEMO_TODAY.
const DEMO_TODAY = process.env.EXPO_PUBLIC_DEMO_TODAY ?? '2025-11-28';

type Range = HarvestPrediction['yield_kg'];

type Lang = 'en' | 'th';

const CROP: Record<string, { mono: string; th: string; en: string; color: string }> = {
  jasmine_rice: { mono: 'JR', th: 'ข้าวหอมมะลิ', en: 'Jasmine rice', color: colors.accent },
  cassava: { mono: 'CS', th: 'มันสำปะหลัง', en: 'Cassava', color: colors.assetLivestock },
  sugarcane: { mono: 'SC', th: 'อ้อย', en: 'Sugarcane', color: colors.primaryMid },
  maize: { mono: 'MZ', th: 'ข้าวโพด', en: 'Maize', color: colors.accentDeep },
  pineapple: { mono: 'PA', th: 'สับปะรด', en: 'Pineapple', color: colors.assetCrop },
  rubber: { mono: 'RB', th: 'ยางพารา', en: 'Rubber', color: colors.assetEquipment },
  oil_palm: { mono: 'OP', th: 'ปาล์มน้ำมัน', en: 'Oil palm', color: colors.assetLand },
};

// T3-only labels (shared ones come from t.harvest via useLanguage)
const L = {
  th: {
    totalIncome: 'รายได้คาดการณ์',
    range: 'ช่วง',
    price: 'ราคา',
    perKg: 'บาท/กก.',
    empty: 'ยังไม่มีแปลง',
    kg: 'กก.',
    tonnes: 'ตัน',
  },
  en: {
    totalIncome: 'Expected income',
    range: 'Range',
    price: 'price',
    perKg: 'THB/kg',
    empty: 'No plots',
    kg: 'kg',
    tonnes: 't',
  },
};

function daysBetween(fromIso: string, toIso: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toIso) - toUtc(fromIso)) / 86_400_000);
}

function countdown(days: number, lang: Lang): string {
  if (lang === 'en') {
    if (days > 0) return `in ${days} days`;
    if (days === 0) return 'today';
    return `${-days} days overdue`;
  }
  if (days > 0) return `อีก ${days} วัน`;
  if (days === 0) return 'เก็บเกี่ยววันนี้';
  return `เลยกำหนด ${-days} วัน`;
}

const fmt = (n: number) => new Intl.NumberFormat('th-TH').format(Math.round(n));
const kgText = (n: number, lang: Lang) =>
  n >= 1000
    ? `${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(n / 1000)} ${L[lang].tonnes}`
    : `${fmt(n)} ${L[lang].kg}`;

function RangeBar({ range, color }: { range: Range; color: string }) {
  // Scale from 0 → high so band width is proportional to the real low–high span.
  const max = Math.max(range.high, range.expected, range.low, 1) * 1.08;
  const leftPct = Math.min(100, Math.max(0, (range.low / max) * 100));
  const widthPct = Math.min(
    100 - leftPct,
    Math.max(4, ((range.high - range.low) / max) * 100),
  );
  const markerPct = Math.min(100, Math.max(0, (range.expected / max) * 100));
  return (
    <View style={styles.track}>
      <View
        style={[
          styles.band,
          {
            left: `${leftPct}%`,
            width: `${widthPct}%`,
            backgroundColor: `${color}66`,
          },
        ]}
      />
      <View
        style={[
          styles.marker,
          { left: `${markerPct}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

function formatHarvestDate(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function HarvestCard({ p }: { p: HarvestPrediction }) {
  const { lang, t } = useLanguage();
  const l = L[lang];
  const known = CROP[p.crop];
  const c = known ?? {
    mono: cropDisplayName(p.crop, 'en').slice(0, 2),
    th: cropDisplayName(p.crop, 'th'),
    en: cropDisplayName(p.crop, 'en'),
    color: colors.primary,
  };
  const name = lang === 'th' ? c.th : c.en;
  const days = daysBetween(DEMO_TODAY, p.expected_harvest_date);
  return (
    <Card>
      <View style={styles.row}>
        <Monogram label={c.mono} color={c.color} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cropName}>{name}</Text>
          <Text style={styles.caption}>
            {p.area_rai} {t.harvest.rai} · {t.harvest.harvestDate}{' '}
            {formatHarvestDate(p.expected_harvest_date, lang)}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: c.color }]}>
          <Text style={styles.badgeText}>{countdown(days, lang)}</Text>
        </View>
      </View>

      <Text style={styles.label}>{t.harvest.yield}</Text>
      <RangeBar range={p.yield_kg} color={c.color} />
      <View style={styles.rowBetween}>
        <Text style={styles.caption}>{kgText(p.yield_kg.low, lang)}</Text>
        <Text style={styles.strong}>{kgText(p.yield_kg.expected, lang)}</Text>
        <Text style={styles.caption}>{kgText(p.yield_kg.high, lang)}</Text>
      </View>

      <Text style={styles.label}>
        {t.harvest.income} ({l.price} {p.forecast_price_thb_per_kg.toFixed(2)} {l.perKg})
      </Text>
      <Money amount={p.income_thb.expected} style={styles.income} />
      <Text style={styles.caption}>
        {l.range} {formatThb(p.income_thb.low, lang)} – {formatThb(p.income_thb.high, lang)}
      </Text>
    </Card>
  );
}

export default function HarvestScreen() {
  const { lang, t } = useLanguage();
  const { farmerId, recordIncomeCalc } = useFarmer();
  const { profile, saveParcelsToProfile } = useOnboarding();
  const [localParcels, setLocalParcels] = useState<OnboardingParcel[]>(
    () => profile?.parcels?.map((p) => ({ ...p, box: { ...p.box } })) ?? [],
  );
  const h = t.harvest;

  useEffect(() => {
    setLocalParcels(
      profile?.parcels?.map((p) => ({ ...p, box: { ...p.box } })) ?? [],
    );
  }, [profile?.parcels]);
  const [rows, setRows] = useState<HarvestPrediction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [crop, setCrop] = useState<(typeof CALC_CROPS)[number]>('jasmine_rice');
  const [qtyText, setQtyText] = useState('6000');
  const [priceText, setPriceText] = useState('');
  const [calc, setCalc] = useState<HarvestIncomeResponse | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);
  const [calcErr, setCalcErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await client.getHarvest(farmerId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    }
  }, [farmerId, t.common.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onCalc = async () => {
    const qty = Number(qtyText.replace(/,/g, ''));
    const priceRaw = priceText.trim();
    const price = priceRaw === '' ? undefined : Number(priceRaw.replace(/,/g, ''));
    if (!Number.isFinite(qty) || qty <= 0) {
      setCalcErr(h.calcQty);
      return;
    }
    if (price != null && (!Number.isFinite(price) || price <= 0)) {
      setCalcErr(h.calcPrice);
      return;
    }
    setCalcBusy(true);
    setCalcErr(null);
    try {
      const res = await client.calcHarvestIncome({
        crop,
        quantity_kg: qty,
        ...(price != null ? { price_thb_per_kg: price } : {}),
      });
      setCalc(res);
      await recordIncomeCalc({
        crop: res.crop,
        quantity_kg: res.quantity_kg,
        price_thb_per_kg: res.price_thb_per_kg,
        income_thb: res.income_thb,
        price_source: res.price_source,
      });
    } catch (e) {
      setCalc(null);
      setCalcErr(e instanceof Error ? e.message : t.common.error);
    } finally {
      setCalcBusy(false);
    }
  };

  if (error && !rows) return <ErrorState message={error} onRetry={load} />;
  if (!rows) return <LoadingState />;

  const total = rows.reduce((s, p) => s + p.income_thb.expected, 0);
  const fill = (template: string, vars: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

  return (
    <ScreenBackground>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <Enter>
        <BrandHeader title={t.harvest.title} />
      </Enter>

      <Enter delayMs={40}>
        <Card elevated>
          <Text style={styles.label}>{h.yourFields}</Text>
          {!localParcels.length ? (
            <Text style={styles.caption}>{h.noFields}</Text>
          ) : (
            localParcels.map((p, i) => {
              const profit =
                p.income_thb != null || p.costs_thb != null
                  ? (p.income_thb ?? 0) - (p.costs_thb ?? 0)
                  : null;
              return (
                <View key={p.id} style={{ gap: 6, marginTop: spacing.sm }}>
                  <Text style={styles.cropName}>
                    {t.onboarding.fieldLabel} {i + 1}:{' '}
                    {t.onboarding.plotCrops[p.crop]}
                  </Text>
                  <Text style={styles.caption}>
                    {t.onboarding.areaLabel}:{' '}
                    {p.area_rai != null ? String(p.area_rai) : '—'} ·{' '}
                    {t.onboarding.qtyLabel}:{' '}
                    {p.qty_kg != null ? String(p.qty_kg) : '—'}
                  </Text>
                  <TextInput
                    value={p.qty_kg != null ? String(p.qty_kg) : ''}
                    placeholder={t.onboarding.qtyLabel}
                    placeholderTextColor={colors.tabInactive}
                    keyboardType="numeric"
                    style={styles.input}
                    onChangeText={(v) => {
                      const n = Number(v.replace(/,/g, ''));
                      setLocalParcels((prev) =>
                        prev.map((x) =>
                          x.id === p.id
                            ? {
                                ...x,
                                qty_kg:
                                  v.trim() && Number.isFinite(n) ? n : null,
                              }
                            : x,
                        ),
                      );
                    }}
                  />
                  <TextInput
                    value={p.income_thb != null ? String(p.income_thb) : ''}
                    placeholder={t.onboarding.incomeLabel}
                    placeholderTextColor={colors.tabInactive}
                    keyboardType="number-pad"
                    style={styles.input}
                    onChangeText={(v) => {
                      const n = Number(v.replace(/[^\d]/g, ''));
                      setLocalParcels((prev) =>
                        prev.map((x) =>
                          x.id === p.id
                            ? {
                                ...x,
                                income_thb:
                                  v.trim() && Number.isFinite(n)
                                    ? Math.round(n)
                                    : null,
                              }
                            : x,
                        ),
                      );
                    }}
                  />
                  <TextInput
                    value={p.costs_thb != null ? String(p.costs_thb) : ''}
                    placeholder={t.onboarding.costsLabel}
                    placeholderTextColor={colors.tabInactive}
                    keyboardType="number-pad"
                    style={styles.input}
                    onChangeText={(v) => {
                      const n = Number(v.replace(/[^\d]/g, ''));
                      setLocalParcels((prev) =>
                        prev.map((x) =>
                          x.id === p.id
                            ? {
                                ...x,
                                costs_thb:
                                  v.trim() && Number.isFinite(n)
                                    ? Math.round(n)
                                    : null,
                              }
                            : x,
                        ),
                      );
                    }}
                  />
                  {profit != null ? (
                    <Text style={styles.strong}>
                      {t.onboarding.profitLabel}: {formatThb(profit, lang)}
                    </Text>
                  ) : null}
                </View>
              );
            })
          )}
          <Pressable
            onPress={() => void saveParcelsToProfile(localParcels)}
            style={[styles.btn, { marginTop: spacing.sm }]}>
            <Text style={styles.btnText}>{h.saveField}</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              setLocalParcels((prev) => [...prev, newParcel()])
            }
            style={[styles.btn, { marginTop: spacing.xs, backgroundColor: colors.surfaceMuted }]}>
            <Text style={[styles.btnText, { color: colors.text }]}>{h.addField}</Text>
          </Pressable>
        </Card>
      </Enter>

      <Enter delayMs={50}>
        <Card elevated>
          <Text style={styles.label}>{h.calcTitle}</Text>
          <View style={styles.chipRow}>
            {CALC_CROPS.map((c) => {
              const active = c === crop;
              return (
                <Pressable
                  key={c}
                  onPress={() => setCrop(c)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cropDisplayName(c, lang)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>{h.calcQty}</Text>
          <TextInput
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="numeric"
            style={styles.input}
          />
          <Text style={styles.label}>{h.calcPrice}</Text>
          <TextInput
            value={priceText}
            onChangeText={setPriceText}
            keyboardType="numeric"
            placeholder={h.calcPriceHint}
            placeholderTextColor={colors.tabInactive}
            style={styles.input}
          />
          <Pressable
            onPress={() => void onCalc()}
            disabled={calcBusy}
            style={[styles.btn, calcBusy && { opacity: 0.5 }]}>
            <Text style={styles.btnText}>{h.calcButton}</Text>
          </Pressable>
          {calcErr ? <Text style={styles.err}>{calcErr}</Text> : null}
          {calc ? (
            <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
              <Text style={styles.strong}>
                {fill(h.calcResult, {
                  amount: new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-GB').format(
                    calc.income_thb,
                  ),
                })}
              </Text>
              <Text style={styles.caption}>
                {calc.price_source === 'nabc'
                  ? fill(h.calcSourceNabc, { date: calc.price_date ?? '' })
                  : h.calcSourceFarmer}
              </Text>
              <Text style={styles.caption}>
                {localize(lang, calc.disclaimer_en, calc.disclaimer_th)}
              </Text>
            </View>
          ) : null}
        </Card>
      </Enter>

      <Enter delayMs={80}>
        <SafeGradient
          colors={[colors.heroGreen, colors.heroGreenDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}>
          <Text style={styles.headerLabel}>{L[lang].totalIncome}</Text>
          <Money amount={total} style={styles.headerValue} />
          <Text style={[styles.caption, { color: colors.accentSoft, marginTop: spacing.sm }]}>
            {h.seedPlotsNote}
          </Text>
        </SafeGradient>
      </Enter>
      {rows.length === 0 ? (
        <Text style={styles.caption}>{L[lang].empty}</Text>
      ) : (
        rows.map((p, i) => (
          <StaggerIn key={p.plot_id} index={i + 2}>
            <HarvestCard p={p} />
          </StaggerIn>
        ))
      )}
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    gap: spacing.lg,
    paddingBottom: layout.scrollBottomClearance,
  },
  caption: { ...typography.caption, color: colors.textSecondary },
  header: { borderRadius: radius.xl, ...continuous, padding: spacing.lg },
  headerLabel: {
    color: colors.textOnPrimaryMuted,
    fontSize: 13,
    letterSpacing: -0.08,
    fontFamily: fonts.sansSemi,
  },
  headerValue: {
    color: colors.textOnPrimary,
    fontSize: 34,
    lineHeight: 41,
    marginTop: spacing.xs,
    fontFamily: fonts.money,
    letterSpacing: 0.37,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  cropName: { ...typography.subtitle, fontSize: 17, letterSpacing: -0.4 },
  strong: { ...typography.body, fontFamily: fonts.sansBold },
  label: {
    ...typography.body,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
    marginTop: spacing.sm,
    color: colors.textSecondary,
  },
  income: { fontSize: 24 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: colors.white, fontFamily: fonts.sansBold, fontSize: 13 },
  track: {
    height: 10,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 5,
    overflow: 'hidden',
  },
  band: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1.5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.body, color: colors.text, fontFamily: fonts.sansMedium },
  chipTextActive: { color: colors.textOnPrimary, fontFamily: fonts.sansBold },
  input: {
    ...typography.subtitle,
    minHeight: touchTarget,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.bg,
  },
  btn: {
    backgroundColor: colors.primary,
    minHeight: Math.max(touchTarget, 50),
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  btnText: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.4,
  },
  err: { ...typography.caption, color: colors.danger },
});

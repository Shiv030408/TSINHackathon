// T3 — Harvest Prediction tab.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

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
import { cropDisplayName, harvestExplanation } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { colors, fonts, formatThb, layout, radius, spacing, typography } from '@/src/theme';
import type { HarvestPrediction } from '@/src/types';

// Seed data is anchored to this date (end of the 90-day price history), matching
// demo_today() in api/app/services/harvest.py. Override with EXPO_PUBLIC_DEMO_TODAY.
const DEMO_TODAY = process.env.EXPO_PUBLIC_DEMO_TODAY ?? '2025-11-28';

type Range = HarvestPrediction['yield_kg'];

type Lang = 'en' | 'th';

const CROP: Record<string, { mono: string; th: string; en: string; color: string }> = {
  jasmine_rice: { mono: 'JR', th: 'ข้าวหอมมะลิ', en: 'Jasmine rice', color: colors.accent },
  cassava: { mono: 'CS', th: 'มันสำปะหลัง', en: 'Cassava', color: colors.assetLivestock },
  sugarcane: { mono: 'SC', th: 'อ้อย', en: 'Sugarcane', color: colors.primaryMid },
};

// T3-only labels (shared ones come from t.harvest via useLanguage)
const L = {
  th: {
    totalIncome: 'รายได้จากการเก็บเกี่ยวที่คาดว่าจะได้',
    range: 'ช่วง',
    price: 'ราคาคาดการณ์',
    perKg: 'บาท/กก.',
    empty: 'ยังไม่มีแปลงเพาะปลูก',
    kg: 'กก.',
    tonnes: 'ตัน',
  },
  en: {
    totalIncome: 'Expected income from upcoming harvests',
    range: 'Range',
    price: 'forecast price',
    perKg: 'THB/kg',
    empty: 'No plots yet',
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

      <Text style={styles.explain}>{harvestExplanation(p, lang)}</Text>
    </Card>
  );
}

export default function HarvestScreen() {
  const { lang, t } = useLanguage();
  const [rows, setRows] = useState<HarvestPrediction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await client.getHarvest());
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    }
  }, [t.common.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (error && !rows) return <ErrorState message={error} onRetry={load} />;
  if (!rows) return <LoadingState />;

  const total = rows.reduce((s, p) => s + p.income_thb.expected, 0);
  return (
    <ScreenBackground>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <Enter>
        <BrandHeader title={t.harvest.title} subtitle={t.harvest.subtitle} />
      </Enter>
      <Enter delayMs={80}>
        <SafeGradient
          colors={[colors.heroGreen, colors.heroGreenDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}>
          <Text style={styles.headerLabel}>{L[lang].totalIncome}</Text>
          <Money amount={total} style={styles.headerValue} />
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
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: layout.scrollBottomClearance,
    paddingRight: spacing.md + 56,
  },
  caption: { ...typography.caption, color: colors.textSecondary },
  header: { borderRadius: radius.xl, padding: spacing.lg },
  headerLabel: {
    color: colors.accentSoft,
    fontSize: 13,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    fontFamily: fonts.sansSemi,
  },
  headerValue: { color: colors.textOnPrimary, fontSize: 32, marginTop: spacing.xs, fontFamily: fonts.money },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  cropName: { ...typography.subtitle, fontSize: 18 },
  strong: { ...typography.body, fontFamily: fonts.sansBold },
  label: {
    ...typography.body,
    fontFamily: fonts.sansSemi,
    marginTop: spacing.sm,
    color: colors.textSecondary,
  },
  income: { fontSize: 24 },
  explain: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 20 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: colors.white, fontFamily: fonts.sansBold, fontSize: 13 },
  track: { height: 12, backgroundColor: colors.surface, borderRadius: 6, overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, borderRadius: 6 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 4, marginLeft: -2 },
});

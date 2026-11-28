// T3 — Harvest Prediction tab.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { HarvestPrediction } from '@/src/types';

// Seed data is anchored to this date (end of the 90-day price history), matching
// demo_today() in api/app/services/harvest.py. Override with EXPO_PUBLIC_DEMO_TODAY.
const DEMO_TODAY = process.env.EXPO_PUBLIC_DEMO_TODAY ?? '2025-11-28';

type Range = HarvestPrediction['yield_kg'];

type Lang = 'en' | 'th';

const CROP: Record<string, { icon: string; th: string; en: string; color: string }> = {
  jasmine_rice: { icon: '🌾', th: 'ข้าวหอมมะลิ', en: 'Jasmine rice', color: '#C9A227' },
  cassava: { icon: '🥔', th: 'มันสำปะหลัง', en: 'Cassava', color: '#8B5E3C' },
  sugarcane: { icon: '🎋', th: 'อ้อย', en: 'Sugarcane', color: '#4C9A2A' },
};

// T3-only labels (shared ones come from t.harvest via useLanguage)
const L = {
  th: {
    totalIncome: 'รายได้จากการเก็บเกี่ยวที่คาดว่าจะได้',
    range: 'ช่วง',
    price: 'ราคาคาดการณ์',
    perKg: 'บาท/กก.',
    rai: 'ไร่',
    empty: 'ยังไม่มีแปลงเพาะปลูก',
    kg: 'กก.',
    tonnes: 'ตัน',
  },
  en: {
    totalIncome: 'Expected income from upcoming harvests',
    range: 'Range',
    price: 'forecast price',
    perKg: 'THB/kg',
    rai: 'rai',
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

/** API only returns explanation_th; build the English line from the same numbers. */
function explanation(p: HarvestPrediction, cropName: string, days: number, lang: Lang): string {
  if (lang === 'th') return p.explanation_th;
  return (
    `${p.area_rai} rai of ${cropName.toLowerCase()}, harvest ${countdown(days, 'en')} ` +
    `(${p.expected_harvest_date}). About ${fmt(p.yield_kg.expected)} kg at ` +
    `${p.forecast_price_thb_per_kg.toFixed(2)} THB/kg ≈ ฿${fmt(p.income_thb.low)}–฿${fmt(p.income_thb.high)}.`
  );
}

function RangeBar({ range, color }: { range: Range; color: string }) {
  const max = range.high * 1.1 || 1;
  return (
    <View style={styles.track}>
      <View
        style={[
          styles.band,
          {
            left: `${(range.low / max) * 100}%`,
            width: `${((range.high - range.low) / max) * 100}%`,
            backgroundColor: color + '55',
          },
        ]}
      />
      <View style={[styles.marker, { left: `${(range.expected / max) * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

function HarvestCard({ p }: { p: HarvestPrediction }) {
  const { lang, t } = useLanguage();
  const l = L[lang];
  const c = CROP[p.crop] ?? { icon: '🌱', th: p.crop, en: p.crop, color: colors.primary };
  const name = lang === 'th' ? c.th : c.en;
  const days = daysBetween(DEMO_TODAY, p.expected_harvest_date);
  return (
    <Card>
      <View style={styles.row}>
        <Text style={styles.icon}>{c.icon}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.cropName}>{name}</Text>
          <Text style={styles.caption}>
            {p.area_rai} {l.rai} · {t.harvest.harvestDate} {p.expected_harvest_date}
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
        {l.range} ฿{fmt(p.income_thb.low)} – ฿{fmt(p.income_thb.high)}
      </Text>

      <Text style={styles.explain}>{explanation(p, name, days, lang)}</Text>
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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Text style={styles.title}>{t.harvest.title}</Text>
      <Text style={styles.caption}>{t.harvest.subtitle}</Text>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>{L[lang].totalIncome}</Text>
        <Money amount={total} style={styles.headerValue} />
      </View>
      {rows.length === 0 ? (
        <Text style={styles.caption}>{L[lang].empty}</Text>
      ) : (
        rows.map((p) => <HarvestCard key={p.plot_id} p={p} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title: { ...typography.title },
  caption: { ...typography.caption },
  header: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.md },
  headerLabel: { color: colors.primarySoft, fontSize: 14 },
  headerValue: { color: colors.white, fontSize: 30, marginTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  icon: { fontSize: 36 },
  cropName: { ...typography.subtitle, fontSize: 18 },
  strong: { ...typography.body, fontWeight: '700' },
  label: { ...typography.body, fontWeight: '600', marginTop: spacing.sm, color: colors.textMuted },
  income: { fontSize: 24 },
  explain: { ...typography.caption, marginTop: spacing.sm, lineHeight: 20 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  track: { height: 12, backgroundColor: colors.surface, borderRadius: 6, overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, borderRadius: 6 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 4, marginLeft: -2 },
});

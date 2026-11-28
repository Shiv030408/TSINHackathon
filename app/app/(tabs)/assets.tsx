// T3 — Asset Overview tab.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { AppIcon, Monogram, type AppIconName } from '@/src/components/AppIcon';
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
import { assetDisplayName, assetDisplayNote } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import {
  colors,
  continuous,
  fonts,
  formatThb,
  layout,
  radius,
  spacing,
  typography,
} from '@/src/theme';
import type { AssetOverview, CashShortfallResponse } from '@/src/types';

const TYPE_META: Record<
  string,
  { th: string; en: string; icon: AppIconName; color: string; mono: string }
> = {
  land: { th: 'ที่ดิน', en: 'Land', icon: 'land', color: colors.assetLand, mono: 'LD' },
  equipment: {
    th: 'เครื่องมือ/เครื่องจักร',
    en: 'Equipment',
    icon: 'equipment',
    color: colors.assetEquipment,
    mono: 'EQ',
  },
  livestock: {
    th: 'ปศุสัตว์',
    en: 'Livestock',
    icon: 'livestock',
    color: colors.assetLivestock,
    mono: 'LV',
  },
  crop: { th: 'พืชในแปลง', en: 'Crops in field', icon: 'crop', color: colors.assetCrop, mono: 'CR' },
};

// Per-item monogram from the English name, falling back to the type mono.
const ITEM_MONO: [RegExp, string][] = [
  [/chicken|poultry/i, 'CH'],
  [/buffalo/i, 'BF'],
  [/pig/i, 'PG'],
  [/pump/i, 'PM'],
  [/truck|e-taen/i, 'TR'],
  [/spray/i, 'SP'],
  [/harvester/i, 'HV'],
  [/tractor/i, 'TC'],
  [/land|rai|plot/i, 'LD'],
];

function itemMono(item: AssetOverview['items'][number]): { label: string; color: string } {
  const key = `${item.name_en ?? ''} ${item.id}`;
  const hit = ITEM_MONO.find(([re]) => re.test(key));
  const meta = TYPE_META[item.type];
  return {
    label: hit?.[1] ?? meta?.mono ?? 'AS',
    color: meta?.color ?? colors.primary,
  };
}

// T3-only labels (shared ones come from t.assets via useLanguage)
const L = {
  th: {
    formula: '= สินทรัพย์ − หนี้',
    breakdown: 'สัดส่วน',
    items: 'รายการ',
  },
  en: {
    formula: '= assets − debt',
    breakdown: 'Mix',
    items: 'Items',
  },
};

function Breakdown({ data }: { data: AssetOverview }) {
  const { lang } = useLanguage();
  const total = data.total_value_thb || 1;
  const rows = data.by_type.filter((b) => b.value_thb > 0);
  return (
    <Card>
      <Text style={styles.sectionTitle}>{L[lang].breakdown}</Text>
      <View style={styles.stack}>
        {rows.map((b) => (
          <View
            key={b.type}
            style={{ flex: b.value_thb / total, backgroundColor: TYPE_META[b.type]?.color ?? colors.border }}
          />
        ))}
      </View>
      {rows.map((b) => {
        const m = TYPE_META[b.type];
        const pct = (b.value_thb / total) * 100;
        return (
          <View key={b.type} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: m?.color ?? colors.border }]} />
            {m ? <AppIcon name={m.icon} size={16} color={m.color} /> : null}
            <Text style={[styles.body, { flex: 1 }]}>{m ? m[lang] : b.type}</Text>
            <Text style={styles.caption}>{pct < 1 ? '<1' : pct.toFixed(0)}%</Text>
            <Money amount={b.value_thb} style={styles.rowMoney} />
          </View>
        );
      })}
    </Card>
  );
}

export default function AssetsScreen() {
  const { lang, t } = useLanguage();
  const { farmerId } = useFarmer();
  const { profile } = useOnboarding();
  const a = t.assets;
  const confirmed = (profile?.records ?? []).filter((r) => r.verified);
  const history = profile?.history;
  const [data, setData] = useState<AssetOverview | null>(null);
  const [shortfall, setShortfall] = useState<CashShortfallResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [overview, gap] = await Promise.all([
        client.getAssets(farmerId),
        client.getShortfall(farmerId),
      ]);
      setData(overview);
      setShortfall(gap);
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

  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingState />;

  return (
    <ScreenBackground>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <Enter>
        <BrandHeader title={t.assets.title} />
      </Enter>

      {profile?.recordsConfirmed ? (
        <Enter delayMs={40}>
          <Card elevated>
            <Text style={styles.sectionTitle}>{a.statementTitle}</Text>
            <Text style={styles.caption}>{a.unverifiedNote}</Text>
            <View style={styles.itemRow}>
              <Text style={[styles.body, { flex: 1 }]}>{a.sales}</Text>
              <Money
                amount={history?.total_sales_thb ?? 0}
                style={styles.rowMoney}
              />
            </View>
            <View style={styles.itemRow}>
              <Text style={[styles.body, { flex: 1 }]}>{a.expenses}</Text>
              <Money
                amount={history?.total_expenses_thb ?? 0}
                style={styles.rowMoney}
              />
            </View>
            <View style={styles.itemRow}>
              <Text style={[styles.body, { flex: 1 }]}>{a.loans}</Text>
              <Money
                amount={history?.total_debt_thb ?? 0}
                style={styles.rowMoney}
              />
            </View>
          </Card>
          <Card elevated>
            <Text style={styles.sectionTitle}>{a.recordsTitle}</Text>
            {!confirmed.length ? (
              <Text style={styles.body}>{a.recordsEmpty}</Text>
            ) : (
              confirmed.map((r) => (
                <View key={r.id} style={styles.itemRow}>
                  <Text style={[styles.body, { flex: 1 }]}>
                    {t.onboarding.recordKinds[r.kind]}
                    {r.date ? ` · ${r.date}` : ''}
                    {r.crop ? ` · ${r.crop}` : ''}
                  </Text>
                  <Money
                    amount={
                      r.amount_thb ??
                      r.debt_thb ??
                      (r.quantity_kg != null && r.price_thb_per_kg != null
                        ? Math.round(r.quantity_kg * r.price_thb_per_kg)
                        : 0)
                    }
                    style={styles.rowMoney}
                  />
                </View>
              ))
            )}
          </Card>
        </Enter>
      ) : null}

      <Enter delayMs={80}>
        <SafeGradient
          colors={[colors.heroGreen, colors.heroGreenDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}>
          <Text style={styles.headerLabel}>{t.assets.netWorth}</Text>
          <Money amount={data.net_worth_thb} style={styles.headerValue} />
          <Text style={styles.headerSub}>
            {t.assets.total} {formatThb(data.total_value_thb, lang)}
          </Text>
          <Text style={styles.headerHint}>{L[lang].formula}</Text>
        </SafeGradient>
      </Enter>

      {shortfall ? (
        <StaggerIn index={1}>
          <Card elevated>
            <Text style={styles.sectionTitle}>{a.shortfallTitle}</Text>
            <Text style={styles.body}>
              {localize(lang, shortfall.summary_en, shortfall.summary_th)}
            </Text>
            <View style={styles.itemRow}>
              <Text style={[styles.body, { flex: 1 }]}>{a.liquid}</Text>
              <Money amount={shortfall.liquid_thb} style={styles.rowMoney} />
            </View>
            {shortfall.next_expense ? (
              <View style={styles.itemRow}>
                <Text style={[styles.body, { flex: 1 }]}>
                  {a.nextExpense}:{' '}
                  {localize(
                    lang,
                    shortfall.next_expense.label_en,
                    shortfall.next_expense.label_th,
                  )}
                </Text>
                <Money amount={shortfall.next_expense.amount_thb} style={styles.rowMoney} />
              </View>
            ) : null}
            {shortfall.projected_shortfall_thb > 0 ? (
              <View style={styles.itemRow}>
                <Text style={[styles.body, { flex: 1 }]}>{a.projectedGap}</Text>
                <Money amount={shortfall.projected_shortfall_thb} style={styles.rowMoney} />
              </View>
            ) : null}
            <View style={styles.itemRow}>
              <Text style={[styles.body, { flex: 1 }]}>{a.saveMonthly}</Text>
              <Money amount={shortfall.suggested_monthly_saving_thb} style={styles.rowMoney} />
            </View>
            <Text style={styles.caption}>
              {localize(lang, shortfall.source_note_en, shortfall.source_note_th)}
            </Text>
          </Card>
        </StaggerIn>
      ) : null}

      <StaggerIn index={2}>
        <Breakdown data={data} />
      </StaggerIn>

      <StaggerIn index={3}>
      <Card elevated>
        <Text style={styles.sectionTitle}>{L[lang].items}</Text>
        <Text style={styles.caption}>{a.seedAssetsNote}</Text>
        {data.items.map((i) => {
          const mono = itemMono(i);
          return (
            <View key={i.id} style={styles.itemRow}>
              <Monogram label={mono.label} color={mono.color} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{assetDisplayName(i, lang)}</Text>
                {assetDisplayNote(i, lang) ? (
                  <Text style={styles.caption}>{assetDisplayNote(i, lang)}</Text>
                ) : null}
              </View>
              <Money amount={i.value_thb} style={styles.rowMoney} />
            </View>
          );
        })}
      </Card>
      </StaggerIn>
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
    paddingRight: spacing.md + 56,
  },
  caption: { ...typography.caption, color: colors.textSecondary },
  body: { ...typography.body },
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
  headerSub: {
    color: colors.textOnPrimaryMuted,
    fontSize: 15,
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
  },
  headerHint: {
    color: colors.textOnPrimaryMuted,
    fontSize: 13,
    marginTop: 4,
    fontFamily: fonts.sans,
  },
  sectionTitle: { ...typography.subtitle, letterSpacing: -0.4 },
  stack: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginVertical: spacing.xs,
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rowMoney: { fontSize: 15, color: colors.text, fontFamily: fonts.money },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  itemName: { ...typography.body, fontFamily: fonts.sansSemi, fontSize: 16 },
});

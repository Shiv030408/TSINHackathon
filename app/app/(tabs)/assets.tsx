// T3 — Asset Overview tab.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { th } from '@/src/i18n/th';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { AssetOverview } from '@/src/types';

const TYPE_META: Record<string, { th: string; icon: string; color: string }> = {
  land: { th: 'ที่ดิน', icon: '🏞️', color: colors.primary },
  equipment: { th: 'เครื่องมือ/เครื่องจักร', icon: '🚜', color: '#1565C0' },
  livestock: { th: 'ปศุสัตว์', icon: '🐄', color: '#8B5E3C' },
  crop: { th: 'พืชในแปลง', icon: '🌾', color: colors.accent },
};

const T = {
  formula: '= ทรัพย์สิน + เงินสด + เงินออม − หนี้สิน',
  breakdown: 'สัดส่วนทรัพย์สิน',
  items: 'รายการทรัพย์สิน',
};

function Breakdown({ data }: { data: AssetOverview }) {
  const total = data.total_value_thb || 1;
  const rows = data.by_type.filter((b) => b.value_thb > 0);
  return (
    <Card>
      <Text style={styles.sectionTitle}>{T.breakdown}</Text>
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
            <Text style={[styles.body, { flex: 1 }]}>
              {m?.icon} {m?.th ?? b.type}
            </Text>
            <Text style={styles.caption}>{pct < 1 ? '<1' : pct.toFixed(0)}%</Text>
            <Money amount={b.value_thb} style={styles.rowMoney} />
          </View>
        );
      })}
    </Card>
  );
}

export default function AssetsScreen() {
  const [data, setData] = useState<AssetOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await client.getAssets());
    } catch (e) {
      setError(e instanceof Error ? e.message : th.common.error);
    }
  }, []);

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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Text style={styles.title}>{th.assets.title}</Text>
      <Text style={styles.caption}>{th.assets.subtitle}</Text>

      <View style={styles.header}>
        <Text style={styles.headerLabel}>{th.assets.netWorth}</Text>
        <Money amount={data.net_worth_thb} style={styles.headerValue} />
        <Text style={styles.headerSub}>
          {th.assets.total} ฿{new Intl.NumberFormat('th-TH').format(data.total_value_thb)}
        </Text>
        <Text style={styles.headerHint}>{T.formula}</Text>
      </View>

      <Breakdown data={data} />

      <Card>
        <Text style={styles.sectionTitle}>{T.items}</Text>
        {data.items.map((i) => (
          <View key={i.id} style={styles.itemRow}>
            <Text style={styles.itemIcon}>{TYPE_META[i.type]?.icon ?? '•'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{i.name}</Text>
              {i.note_th ? <Text style={styles.caption}>{i.note_th}</Text> : null}
            </View>
            <Money amount={i.value_thb} style={styles.rowMoney} />
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title: { ...typography.title },
  caption: { ...typography.caption },
  body: { ...typography.body },
  header: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.md },
  headerLabel: { color: colors.primarySoft, fontSize: 14 },
  headerValue: { color: colors.white, fontSize: 30, marginTop: spacing.xs },
  headerSub: { color: colors.primarySoft, fontSize: 14, marginTop: spacing.sm },
  headerHint: { color: colors.primarySoft, fontSize: 12, marginTop: 2, opacity: 0.8 },
  sectionTitle: { ...typography.subtitle },
  stack: { flexDirection: 'row', height: 16, borderRadius: radius.sm, overflow: 'hidden', marginVertical: spacing.xs },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowMoney: { fontSize: 15, color: colors.text },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.surface,
  },
  itemIcon: { fontSize: 24 },
  itemName: { ...typography.body, fontWeight: '600' },
});

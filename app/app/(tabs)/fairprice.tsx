import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { FairPriceResult } from '@/src/types';

export default function FairPriceScreen() {
  const { t } = useLanguage();
  const [result, setResult] = useState<FairPriceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(
        await client.compareFairPrice({
          crop: 'jasmine_rice',
          quantity_kg: 6000,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setLoading(false);
    }
  }, [t.common.error]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState />;
  if (error || !result) {
    return <ErrorState message={error ?? undefined} onRetry={load} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t.fairprice.title}</Text>
      <Text style={styles.sub}>{t.fairprice.subtitle}</Text>
      <Pressable onPress={load} style={styles.btn}>
        <Text style={styles.btnText}>
          {t.fairprice.compare} · 6,000 กก. ข้าวหอมมะลิ
        </Text>
      </Pressable>
      <Text style={styles.section}>{t.fairprice.bestDeal}</Text>
      <Text style={styles.summary}>{result.summary_th}</Text>
      {result.offers.map((o) => {
        const best = o.buyer_id === result.best_buyer_id;
        return (
          <Card
            key={o.buyer_id}
            style={best ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>
                #{o.rank} {o.buyer_name}
              </Text>
              {best ? <Text style={styles.best}>ดีที่สุด</Text> : null}
            </View>
            <Text style={styles.meta}>
              ราคาติดป้าย ฿{o.offer_thb_per_kg}/กก. · จ่ายใน {o.days_to_payment} วัน
            </Text>
            <Money amount={o.net_thb} />
            <Text style={styles.meta}>สุทธิ ฿{o.net_thb_per_kg}/กก.</Text>
            {o.reason_codes.length ? (
              <Text style={styles.codes}>{o.reason_codes.join(' · ')}</Text>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title: { ...typography.title },
  sub: { ...typography.caption },
  btn: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  btnText: { color: colors.white, fontWeight: '700' },
  section: { ...typography.subtitle },
  summary: { ...typography.body, color: colors.textMuted },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { ...typography.subtitle, flex: 1 },
  best: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 12,
    alignSelf: 'center',
  },
  meta: { ...typography.caption },
  codes: { ...typography.caption, color: colors.accent },
});

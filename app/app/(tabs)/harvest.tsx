import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { localize } from '@/src/i18n';
import { colors, spacing, typography } from '@/src/theme';
import type { HarvestPrediction } from '@/src/types';

export default function HarvestScreen() {
  const { t, lang } = useLanguage();
  const [rows, setRows] = useState<HarvestPrediction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await client.getHarvest());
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
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t.harvest.title}</Text>
      <Text style={styles.sub}>{t.harvest.subtitle}</Text>
      {rows.map((p) => (
        <Card key={p.plot_id}>
          <Text style={styles.cardTitle}>
            {p.crop.replace('_', ' ')} · {p.area_rai} {t.harvest.rai}
          </Text>
          <Text style={styles.meta}>
            {t.harvest.harvestDate}: {p.expected_harvest_date}
          </Text>
          <Text style={styles.meta}>
            {t.harvest.yield}: {p.yield_kg.low}–{p.yield_kg.high} {t.harvest.kg} (
            {t.harvest.expected} {p.yield_kg.expected})
          </Text>
          <Text style={styles.meta}>{t.harvest.income}</Text>
          <Money amount={p.income_thb.expected} />
          <Text style={styles.explain}>
            {localize(lang, p.explanation_en, p.explanation_th)}
          </Text>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  title: { ...typography.title },
  sub: { ...typography.caption },
  cardTitle: { ...typography.subtitle, textTransform: 'capitalize' },
  meta: { ...typography.body, color: colors.textMuted },
  explain: { ...typography.caption, marginTop: spacing.xs },
});

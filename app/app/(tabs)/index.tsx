import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { StatTile } from '@/src/components/StatTile';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { localize } from '@/src/i18n';
import { colors, spacing, typography } from '@/src/theme';
import type { AssetOverview, FarmerSummary, InsightsResponse } from '@/src/types';

export default function HomeScreen() {
  const { t, lang } = useLanguage();
  const [summary, setSummary] = useState<FarmerSummary | null>(null);
  const [assets, setAssets] = useState<AssetOverview | null>(null);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, a, i] = await Promise.all([
        client.getSummary(),
        client.getAssets(),
        client.getInsights(),
      ]);
      setSummary(s);
      setAssets(a);
      setInsights(i);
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
  if (error || !summary || !assets || !insights) {
    return <ErrorState message={error ?? undefined} onRetry={load} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {client.useMocks ? (
        <Text style={styles.badge}>{t.common.mockBadge}</Text>
      ) : null}
      <Text style={styles.title}>{t.home.greeting}</Text>
      <Text style={styles.sub}>{t.home.subtitle}</Text>

      <View style={styles.row}>
        <StatTile label={t.home.netWorth} amount={assets.net_worth_thb} />
        <StatTile label={t.home.cash} amount={summary.cash_on_hand_thb} />
      </View>

      <Text style={styles.section}>{t.home.insights}</Text>
      {insights.cards.map((card) => {
        const title = localize(lang, card.title_en, card.title_th);
        const body = localize(lang, card.body_en, card.body_th);
        const action = localize(lang, card.action_en, card.action_th);
        return (
          <Card key={card.id}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.cardBody}>{body}</Text>
            {card.amount_thb != null ? <Money amount={card.amount_thb} /> : null}
            {action ? <Text style={styles.action}>{action}</Text> : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    color: colors.textMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    fontSize: 12,
  },
  title: { ...typography.title },
  sub: { ...typography.caption },
  row: { flexDirection: 'row', gap: spacing.sm },
  section: { ...typography.subtitle, marginTop: spacing.sm },
  cardTitle: { ...typography.subtitle },
  cardBody: { ...typography.body, color: colors.textMuted },
  action: { ...typography.caption, color: colors.accent, fontWeight: '600' },
});

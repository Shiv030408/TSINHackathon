import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { StatTile } from '@/src/components/StatTile';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { assetDisplayName, assetDisplayNote } from '@/src/i18n/content';
import { colors, spacing, typography } from '@/src/theme';
import type { AssetOverview } from '@/src/types';

export default function AssetsScreen() {
  const { t, lang } = useLanguage();
  const [data, setData] = useState<AssetOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await client.getAssets());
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
  if (error || !data) {
    return <ErrorState message={error ?? undefined} onRetry={load} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t.assets.title}</Text>
      <Text style={styles.sub}>{t.assets.subtitle}</Text>
      <View style={styles.row}>
        <StatTile label={t.assets.total} amount={data.total_value_thb} />
        <StatTile label={t.assets.netWorth} amount={data.net_worth_thb} />
      </View>
      {data.by_type.map((row) => (
        <Card key={row.type}>
          <Text style={styles.cardTitle}>{row.type}</Text>
          <Money amount={row.value_thb} />
        </Card>
      ))}
      {data.items.map((item) => {
        const name = assetDisplayName(item, lang);
        const note = assetDisplayNote(item, lang);
        return (
          <Card key={item.id}>
            <Text style={styles.cardTitle}>{name}</Text>
            <Text style={styles.meta}>
              {item.type} · ×{item.quantity}
            </Text>
            <Money amount={item.value_thb} />
            {note ? <Text style={styles.meta}>{note}</Text> : null}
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
  row: { flexDirection: 'row', gap: spacing.sm },
  cardTitle: { ...typography.subtitle, textTransform: 'capitalize' },
  meta: { ...typography.caption },
});

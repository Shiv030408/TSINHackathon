import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing, typography } from '../theme';

type Props = { message?: string };

export function LoadingState({ message }: Props) {
  const { t } = useLanguage();

  return (
    <View style={styles.wrap}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.text}>{message ?? t.common.loading}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  text: {
    ...typography.body,
    color: colors.textMuted,
  },
});

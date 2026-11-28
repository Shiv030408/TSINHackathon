import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing, typography } from '../theme';
import { ScreenBackground } from './ScreenBackground';

type Props = { message?: string; bare?: boolean };

export function LoadingState({ message, bare }: Props) {
  const { t } = useLanguage();
  const body = (
    <View style={styles.wrap}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.text}>{message ?? t.common.loading}</Text>
    </View>
  );
  if (bare) return body;
  return <ScreenBackground>{body}</ScreenBackground>;
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 160,
  },
  text: {
    ...typography.body,
    color: colors.textMuted,
  },
});

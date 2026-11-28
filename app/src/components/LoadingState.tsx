import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { th } from '../i18n/th';
import { colors, spacing, typography } from '../theme';

type Props = { message?: string };

export function LoadingState({ message = th.common.loading }: Props) {
  return (
    <View style={styles.wrap}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.text}>{message}</Text>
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

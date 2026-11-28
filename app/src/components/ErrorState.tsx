import { Pressable, StyleSheet, Text, View } from 'react-native';

import { th } from '../i18n/th';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  message?: string;
  onRetry?: () => void;
};

export function ErrorState({
  message = th.common.error,
  onRetry,
}: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.text}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.btn}>
          <Text style={styles.btnText}>{th.common.retry}</Text>
        </Pressable>
      ) : null}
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
    color: colors.danger,
    textAlign: 'center',
  },
  btn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  btnText: {
    color: colors.white,
    fontWeight: '600',
  },
});

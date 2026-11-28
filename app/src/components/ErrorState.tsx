import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius, spacing, touchTarget, typography } from '../theme';
import { ScreenBackground } from './ScreenBackground';

type Props = {
  message?: string;
  onRetry?: () => void;
  bare?: boolean;
};

export function ErrorState({ message, onRetry, bare }: Props) {
  const { t } = useLanguage();
  const body = (
    <View style={styles.wrap}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>!</Text>
      </View>
      <Text style={styles.text}>{message ?? t.common.error}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
          accessibilityRole="button"
          accessibilityLabel={t.common.retry}>
          <Text style={styles.btnText}>{t.common.retry}</Text>
        </Pressable>
      ) : null}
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
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    ...continuous,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 20,
  },
  text: {
    ...typography.body,
    color: colors.text,
    textAlign: 'center',
  },
  btn: {
    minHeight: Math.max(touchTarget, 50),
    minWidth: 140,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    ...continuous,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: { opacity: 0.85 },
  btnText: {
    ...typography.subtitle,
    color: colors.textOnPrimary,
    letterSpacing: -0.4,
  },
});

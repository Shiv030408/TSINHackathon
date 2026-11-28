import { StyleSheet, Text, View } from 'react-native';

import { colors, continuous, fonts, radius, shadows, spacing, typography } from '../theme';
import { Money } from './Money';

type Props = {
  label: string;
  amount: number;
};

export function StatTile({ label, amount }: Props) {
  return (
    <View style={styles.tile} accessibilityRole="summary">
      <View style={styles.accent} />
      <Text style={styles.label}>{label}</Text>
      <Money amount={amount} style={styles.amount} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 92,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    ...continuous,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    overflow: 'hidden',
    ...shadows.soft,
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.primary,
    opacity: 0.85,
  },
  label: {
    ...typography.label,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  amount: {
    fontFamily: fonts.money,
    fontSize: 22,
    lineHeight: 28,
    color: colors.primary,
  },
});

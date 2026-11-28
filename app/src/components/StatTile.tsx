import { StyleSheet, Text, View } from 'react-native';

import { colors, continuous, fonts, radius, shadows, spacing, typography } from '../theme';
import { Money } from './Money';

type Props = {
  label: string;
  amount: number;
};

/** Compact finance tile — large tabular money, quiet label. */
export function StatTile({ label, amount }: Props) {
  return (
    <View style={styles.tile} accessibilityRole="summary">
      <Text style={styles.label}>{label}</Text>
      <Money amount={amount} fit style={styles.amount} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 88,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.xl,
    ...continuous,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    justifyContent: 'space-between',
    overflow: 'hidden',
    ...shadows.soft,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 13,
    letterSpacing: -0.08,
    textTransform: 'none',
  },
  amount: {
    fontFamily: fonts.money,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.2,
    color: colors.primary,
  },
});

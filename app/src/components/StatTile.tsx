import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, shadows, spacing, typography } from '../theme';
import { Money } from './Money';

type Props = {
  label: string;
  amount: number;
};

export function StatTile({ label, amount }: Props) {
  return (
    <View style={styles.tile} accessibilityRole="summary">
      <Text style={styles.label}>{label}</Text>
      <Money amount={amount} style={styles.amount} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 88,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    ...shadows.soft,
  },
  label: {
    ...typography.label,
    color: colors.text,
    opacity: 0.72,
  },
  amount: {
    fontFamily: fonts.money,
    fontSize: 20,
    color: colors.primary,
  },
});

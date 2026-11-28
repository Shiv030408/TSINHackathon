import { ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { colors, continuous, radius, shadows, spacing } from '../theme';

type Props = {
  children: ReactNode;
  style?: ViewStyle;
  /** Softer elevated surface for hero money callouts */
  elevated?: boolean;
};

export function Card({ children, style, elevated = false }: Props) {
  return (
    <View style={[styles.card, elevated && styles.elevated, style]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    ...continuous,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.soft,
  },
  elevated: {
    ...shadows.card,
    borderColor: 'rgba(20, 61, 40, 0.10)',
  },
});

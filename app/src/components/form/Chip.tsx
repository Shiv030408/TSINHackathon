import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius } from '../../theme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
};

/** Small selectable pill — quick categories, crop picker. */
export function Chip({ label, selected, onPress, leading }: Props) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.pressed]}>
      {leading}
      <Text
        numberOfLines={1}
        style={[styles.label, { fontFamily: active.sansSemi }, selected && styles.labelOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Wrapping row of chips. */
export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    ...continuous,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chipOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  label: {
    fontSize: 14,
    letterSpacing: -0.1,
    color: colors.textSecondary,
  },
  labelOn: {
    color: colors.primary,
  },
  pressed: { opacity: 0.82 },
});

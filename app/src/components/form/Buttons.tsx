import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius, spacing, touchTarget } from '../../theme';
import { AppIcon, type AppIconName } from '../AppIcon';

// The filled / ghost buttons already exist in the onboarding kit — reuse them.
export { GhostButton, PrimaryButton } from '../../onboarding/ui';

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: AppIconName;
};

/** Outlined destructive action (Delete / Reset). */
export function DangerButton({ label, onPress, disabled, busy, icon }: ButtonProps) {
  const { fonts: active } = useAppFonts();
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.danger, pressed && !off && styles.pressed, off && styles.disabled]}>
      {busy ? (
        <ActivityIndicator size="small" color={colors.danger} />
      ) : icon ? (
        <AppIcon name={icon} size={17} color={colors.danger} />
      ) : null}
      <Text style={[styles.dangerLabel, { fontFamily: active.sansSemi }]}>{label}</Text>
    </Pressable>
  );
}

/** Compact tinted pill for section actions ("+ Add", "Edit"). */
export function PillButton({ label, onPress, disabled, icon = 'plus' }: ButtonProps) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed, disabled && styles.disabled]}>
      <AppIcon name={icon} size={14} color={colors.primary} />
      <Text style={[styles.pillLabel, { fontFamily: active.sansSemi }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  danger: {
    minHeight: touchTarget + 6,
    borderRadius: radius.xl,
    ...continuous,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.35)',
    backgroundColor: colors.bgElevated,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  dangerLabel: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.4,
    color: colors.danger,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: colors.primarySoft,
  },
  pillLabel: {
    fontSize: 14,
    letterSpacing: -0.1,
    color: colors.primary,
  },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.45 },
});

import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, radius, spacing, touchTarget } from '../../theme';

type Variant = 'primary' | 'ghost' | 'danger' | 'dangerGhost';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Leading emoji / glyph. */
  icon?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** Compact pill (still ≥44px tall) for inline actions. */
  compact?: boolean;
};

const PALETTE: Record<
  Variant,
  { bg: string; bgPressed: string; border: string; text: string; spinner: string }
> = {
  primary: {
    bg: colors.primary,
    bgPressed: colors.heroGreenDeep,
    border: colors.primary,
    text: colors.textOnPrimary,
    spinner: colors.textOnPrimary,
  },
  ghost: {
    bg: colors.bgElevated,
    bgPressed: colors.primarySoft,
    border: colors.border,
    text: colors.primary,
    spinner: colors.primary,
  },
  danger: {
    bg: colors.danger,
    bgPressed: '#7E2A1F',
    border: colors.danger,
    text: colors.white,
    spinner: colors.white,
  },
  dangerGhost: {
    bg: 'transparent',
    bgPressed: colors.dangerSoft,
    border: 'rgba(163, 58, 44, 0.35)',
    text: colors.danger,
    spinner: colors.danger,
  },
};

function BaseButton({
  variant,
  label,
  onPress,
  loading = false,
  disabled = false,
  icon,
  accessibilityLabel,
  accessibilityHint,
  style,
  compact = false,
}: ButtonProps & { variant: Variant }) {
  const { fonts } = useAppFonts();
  const p = PALETTE[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={compact ? 4 : undefined}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: pressed ? p.bgPressed : p.bg, borderColor: p.border },
        pressed && styles.pressed,
        disabled && !loading && styles.disabled,
        style,
      ]}>
      <View style={styles.inner}>
        {loading ? (
          <ActivityIndicator color={p.spinner} size="small" />
        ) : icon ? (
          <Text style={[styles.icon, { color: p.text }]}>{icon}</Text>
        ) : null}
        <Text
          style={[
            styles.label,
            compact && styles.labelCompact,
            { color: p.text, fontFamily: fonts.sansBold },
          ]}
          numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function PrimaryButton(props: ButtonProps) {
  return <BaseButton variant="primary" {...props} />;
}

export function GhostButton(props: ButtonProps) {
  return <BaseButton variant="ghost" {...props} />;
}

/** Filled red by default; `outline` for a quieter destructive action. */
export function DangerButton({ outline, ...props }: ButtonProps & { outline?: boolean }) {
  return <BaseButton variant={outline ? 'dangerGhost' : 'danger'} {...props} />;
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget + 4,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  icon: { fontSize: 16, lineHeight: 20 },
  label: { fontSize: 16, lineHeight: 22 },
  labelCompact: { fontSize: 14, lineHeight: 20 },
});

import { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useAppFonts } from '../fonts';
import { colors, continuous, layout, radius, shadows, spacing, touchTarget, typography } from '../theme';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

/** Prominent filled button — one per view (buttons.md › Style). */
export function PrimaryButton({ label, onPress, disabled }: PrimaryButtonProps) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Text style={[styles.primaryLabel, { fontFamily: active.sansSemi }]}>{label}</Text>
    </Pressable>
  );
}

type GhostButtonProps = {
  label: string;
  onPress: () => void;
};

export function GhostButton({ label, onPress }: GhostButtonProps) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
      <Text style={[styles.ghostLabel, { fontFamily: active.sansMedium }]}>{label}</Text>
    </Pressable>
  );
}

type ChoiceChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  glyph?: string;
  style?: StyleProp<ViewStyle>;
};

/** Large selectable row — glyph is a short letter, not emoji. */
export function ChoiceChip({ label, selected, onPress, glyph, style }: ChoiceChipProps) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
        style,
      ]}>
      {glyph ? (
        <View style={[styles.glyph, selected && styles.glyphSelected]}>
          <Text
            style={[
              styles.glyphText,
              { fontFamily: active.sansBold },
              selected && styles.glyphTextSelected,
            ]}>
            {glyph}
          </Text>
        </View>
      ) : null}
      <Text
        style={[
          styles.chipLabel,
          { fontFamily: active.sansSemi },
          selected && styles.chipLabelSelected,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Optional page dots for the 3-step onboarding flow. */
export function ProgressDots({ step, total = 3 }: { step: number; total?: number }) {
  return (
    <View style={styles.dots} accessibilityRole="progressbar">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
      ))}
    </View>
  );
}

export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <Text style={[styles.backLabel, { fontFamily: active.sansMedium }]}>{label}</Text>
    </Pressable>
  );
}

export function OnboardingShell({
  children,
  footer,
  header,
}: {
  children: ReactNode;
  footer?: ReactNode;
  header?: ReactNode;
}) {
  return (
    <View style={styles.shell}>
      {header ? <View style={styles.header}>{header}</View> : null}
      <View style={styles.body}>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

export function StepHint({ label }: { label: string }) {
  const { fonts: active } = useAppFonts();
  return (
    <Text style={[styles.stepHint, { fontFamily: active.sansSemi }]}>{label}</Text>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    width: '100%',
    // Match tab screen margins — symmetric, no right strip.
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    justifyContent: 'space-between',
  },
  header: {
    marginBottom: spacing.sm,
  },
  body: {
    flex: 1,
    gap: spacing.lg,
  },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  backLabel: {
    fontSize: 17,
    lineHeight: 22,
    color: colors.primary,
  },
  primary: {
    minHeight: Math.max(touchTarget + 12, 56),
    borderRadius: radius.xl,
    ...continuous,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    ...shadows.soft,
  },
  primaryLabel: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.4,
    color: colors.textOnPrimary,
  },
  ghost: {
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  ghostLabel: {
    fontSize: 17,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  chip: {
    minHeight: Math.max(touchTarget + 8, 52),
    borderRadius: radius.xl,
    ...continuous,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    ...shadows.soft,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipLabel: {
    ...typography.subtitle,
    fontSize: 17,
    lineHeight: 22,
    flex: 1,
  },
  chipLabelSelected: {
    color: colors.primary,
  },
  glyph: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    ...continuous,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphSelected: {
    backgroundColor: colors.primary,
  },
  glyphText: {
    fontSize: 15,
    color: colors.primary,
  },
  glyphTextSelected: {
    color: colors.textOnPrimary,
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceMuted,
  },
  dotActive: {
    backgroundColor: colors.primary,
    width: 20,
  },
  pressed: {
    opacity: 0.88,
  },
  disabled: {
    opacity: 0.45,
  },
  stepHint: {
    ...typography.label,
    color: colors.accentDeep,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
});

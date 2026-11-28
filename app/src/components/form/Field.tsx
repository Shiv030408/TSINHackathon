import { Children, ReactNode, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, radius, spacing, touchTarget, typography } from '../../theme';
import { groupDigits, sanitizeNumeric } from './helpers';

type Props = {
  label: string;
  /** Raw value (numeric fields: digits without separators). */
  value: string;
  onChangeText: (raw: string) => void;
  helper?: string;
  error?: string | null;
  placeholder?: string;
  /** Numeric keypad + sanitising; displays thousands separators. */
  numeric?: boolean;
  /** Allow one decimal point (area, price, %). */
  decimal?: boolean;
  /** Turn off thousands separators (e.g. years). */
  grouping?: boolean;
  prefix?: string;
  suffix?: string;
  maxLength?: number;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  onSubmitEditing?: () => void;
};

/** Labelled input with helper / error text and optional ฿ prefix / unit suffix. */
export function Field({
  label,
  value,
  onChangeText,
  helper,
  error,
  placeholder,
  numeric = false,
  decimal = false,
  grouping = true,
  prefix,
  suffix,
  maxLength,
  autoFocus,
  style,
  onSubmitEditing,
}: Props) {
  const { fonts } = useAppFonts();
  const [focused, setFocused] = useState(false);
  const display = numeric && grouping ? groupDigits(value) : value;

  return (
    <View style={[styles.wrap, style]}>
      <Text style={[styles.label, { fontFamily: fonts.sansSemi }]}>{label}</Text>
      <View
        style={[
          styles.box,
          focused && styles.boxFocused,
          error ? styles.boxError : null,
        ]}>
        {prefix ? <Text style={[styles.affix, { fontFamily: fonts.sansSemi }]}>{prefix}</Text> : null}
        <TextInput
          value={display}
          onChangeText={(text) => onChangeText(numeric ? sanitizeNumeric(text, decimal) : text)}
          placeholder={placeholder}
          placeholderTextColor={colors.tabInactive}
          keyboardType={numeric ? (decimal ? 'decimal-pad' : 'number-pad') : 'default'}
          inputMode={numeric ? (decimal ? 'decimal' : 'numeric') : 'text'}
          returnKeyType="done"
          maxLength={maxLength}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          style={[
            styles.input,
            { fontFamily: numeric ? fonts.sansSemi : fonts.sans },
            numeric && styles.inputNumeric,
          ]}
        />
        {suffix ? <Text style={styles.suffix}>{suffix}</Text> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

/** Horizontal row of two fields that share the width. */
export function FieldRow({ children }: { children: ReactNode }) {
  return (
    <View style={styles.row}>
      {Children.map(children, (child) =>
        child == null || child === false ? null : <View style={styles.cell}>{child}</View>,
      )}
    </View>
  );
}

type ChipOption = { value: string; label: string };

/** Quick-fill chips (category suggestions, date shortcuts). */
export function QuickChips({
  options,
  value,
  onSelect,
}: {
  options: ChipOption[];
  value?: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onSelect(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [
              styles.chip,
              active && styles.chipActive,
              pressed && styles.chipPressed,
            ]}>
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  cell: { flex: 1, minWidth: 0 },
  label: { ...typography.caption, color: colors.text, lineHeight: 20 },
  box: {
    minHeight: touchTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  boxFocused: { borderColor: colors.primary, borderWidth: 1.5 },
  boxError: { borderColor: colors.danger, borderWidth: 1.5, backgroundColor: '#FFFBFA' },
  affix: { fontSize: 17, color: colors.textSecondary },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  inputNumeric: { fontVariant: ['tabular-nums'] },
  suffix: { ...typography.caption, color: colors.textSecondary },
  helper: { ...typography.caption, fontSize: 12, lineHeight: 18 },
  error: { ...typography.caption, fontSize: 12, lineHeight: 18, color: colors.danger },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.primaryGhost,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipPressed: { opacity: 0.8 },
  chipText: { ...typography.caption, color: colors.text, lineHeight: 20 },
  chipTextActive: { color: colors.primary, fontWeight: '700' },
});

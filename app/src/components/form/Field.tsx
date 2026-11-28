import { type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius, spacing, touchTarget, typography } from '../../theme';

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  error?: string | null;
  /** Small icon / unit before the input. */
  leading?: ReactNode;
  maxLength?: number;
  autoFocus?: boolean;
};

/** Labelled text input — inset grouped style with inline error. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  error,
  leading,
  maxLength,
  autoFocus,
}: Props) {
  const { fonts: active } = useAppFonts();
  return (
    <View style={styles.wrap}>
      <FieldLabel label={label} />
      <View style={[styles.box, !!error && styles.boxError]}>
        {leading}
        <TextInput
          style={[styles.input, { fontFamily: active.sans }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          maxLength={maxLength}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          autoCorrect={false}
        />
      </View>
      {error ? (
        <Text style={[styles.error, { fontFamily: active.sansMedium }]}>{error}</Text>
      ) : null}
    </View>
  );
}

/** Quiet uppercase label shared by every form control. */
export function FieldLabel({ label }: { label: string }) {
  const { fonts: active } = useAppFonts();
  return <Text style={[styles.label, { fontFamily: active.sansSemi }]}>{label}</Text>;
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    ...typography.label,
    fontSize: 12,
    color: colors.textMuted,
  },
  box: {
    minHeight: touchTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    ...continuous,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: spacing.md,
  },
  boxError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    minHeight: touchTarget,
    fontSize: 17,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, radius, spacing, touchTarget, typography } from '../../theme';

export type SegmentOption<T extends string> = { value: T; label: string; icon?: string };

type Props<T extends string> = {
  label?: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** 2–4 option segmented control (radio semantics). */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  const { fonts } = useAppFonts();
  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { fontFamily: fonts.sansSemi }]}>{label}</Text> : null}
      <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={o.label}
              style={({ pressed }) => [
                styles.segment,
                active && styles.segmentActive,
                pressed && !active && styles.segmentPressed,
              ]}>
              {o.icon ? <Text style={styles.icon}>{o.icon}</Text> : null}
              <Text
                numberOfLines={2}
                style={[
                  styles.text,
                  { fontFamily: active ? fonts.sansBold : fonts.sansMedium },
                  active && styles.textActive,
                ]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { ...typography.caption, color: colors.text, lineHeight: 20 },
  track: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radius.md + 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  segment: {
    flex: 1,
    minHeight: touchTarget,
    borderRadius: radius.md - 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: 6,
    gap: 2,
  },
  segmentActive: {
    backgroundColor: colors.bgElevated,
    shadowColor: '#13281A',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segmentPressed: { backgroundColor: 'rgba(247, 251, 245, 0.5)' },
  icon: { fontSize: 18, lineHeight: 22 },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: 'center' },
  textActive: { color: colors.primary },
});

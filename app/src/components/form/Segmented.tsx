import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius, touchTarget } from '../../theme';
import { FieldLabel } from './Field';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label?: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** iOS-style segmented control (same track as the EN/TH toggle). */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  const { fonts: active } = useAppFonts();
  return (
    <View style={styles.wrap}>
      {label ? <FieldLabel label={label} /> : null}
      <View style={styles.track} accessibilityRole="tablist">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={[styles.segment, selected && styles.segmentActive]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.text,
                  { fontFamily: selected ? active.sansSemi : active.sansMedium },
                  selected && styles.textActive,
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
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: radius.md,
    ...continuous,
    backgroundColor: colors.surfaceMuted,
  },
  segment: {
    flex: 1,
    minHeight: touchTarget - 6,
    borderRadius: radius.sm,
    ...continuous,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentActive: {
    backgroundColor: colors.bgElevated,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
      },
      default: { elevation: 1 },
    }),
  },
  text: {
    fontSize: 14,
    letterSpacing: -0.1,
    color: colors.textSecondary,
  },
  textActive: {
    color: colors.text,
  },
});

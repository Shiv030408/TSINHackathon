/**
 * Dashed field outline overlay — AgroAI extraction vibe on axis-aligned boxes.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '@/src/fonts';
import { continuous, radius } from '@/src/theme';

const FOREST = '#1B4332';
const MINT_FILL = 'rgba(159, 212, 184, 0.28)';
const MINT_FILL_ACTIVE = 'rgba(125, 206, 160, 0.42)';
const DASH = 'rgba(15, 43, 32, 0.88)';
const DASH_ACTIVE = FOREST;

type Props = {
  label: string;
  active: boolean;
  box: { x: number; y: number; width: number; height: number };
  /** Omit for display-only (Home). */
  onPress?: () => void;
};

export function ParcelOutline({ label, active, box, onPress }: Props) {
  const { fonts: activeFonts } = useAppFonts();

  const boxStyle = [
    styles.box,
    {
      left: `${box.x * 100}%` as unknown as number,
      top: `${box.y * 100}%` as unknown as number,
      width: `${box.width * 100}%` as unknown as number,
      height: `${box.height * 100}%` as unknown as number,
      borderColor: active ? DASH_ACTIVE : DASH,
      backgroundColor: active ? MINT_FILL_ACTIVE : MINT_FILL,
    },
  ];

  const labelNode = (
    <View style={styles.labelWrap} pointerEvents="none">
      <Text
        numberOfLines={2}
        style={[
          styles.label,
          { fontFamily: activeFonts.sansSemi },
          active && styles.labelActive,
        ]}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) {
    return (
      <View pointerEvents="none" style={boxStyle}>
        {labelNode}
      </View>
    );
  }

  return (
    <Pressable onPress={onPress} style={boxStyle}>
      {labelNode}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    ...continuous,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  labelWrap: {
    maxWidth: '92%',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(255,255,255,0.82)',
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: FOREST,
  },
  labelActive: {
    color: '#0F2B20',
  },
});

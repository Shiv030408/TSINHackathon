/**
 * AgroAI-inspired analysing state — forest green / mint pulse over satellite.
 * RN Animated only (no Reanimated) to match motion.tsx hackathon constraint.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '@/src/fonts';
import { continuous, radius, spacing } from '@/src/theme';

const FOREST = '#1B4332';
const MINT = '#9FD4B8';
const MINT_SOFT = 'rgba(159, 212, 184, 0.22)';

type Props = {
  label: string;
  /** When false, renders nothing (caller can keep mounted for fade). */
  visible?: boolean;
};

export function AnalysingOverlay({ label, visible = true }: Props) {
  const { fonts: active } = useAppFonts();
  const pulse = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(fade, {
      toValue: visible ? 1 : 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fade, visible]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.72, 1.08],
  });
  const midScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1.02],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.35, 0.85, 0.35],
  });
  const coreScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.06],
  });

  if (!visible) return null;

  return (
    <Animated.View
      style={[styles.wrap, { opacity: fade }]}
      pointerEvents="none"
      accessibilityRole="progressbar"
      accessibilityLabel={label}>
      <View style={styles.veil} />
      <View style={styles.stage}>
        <Animated.View
          style={[
            styles.ringOuter,
            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
          ]}
        />
        <Animated.View
          style={[
            styles.ringMid,
            { opacity: ringOpacity, transform: [{ scale: midScale }] },
          ]}
        />
        <Animated.View style={[styles.core, { transform: [{ scale: coreScale }] }]}>
          <View style={styles.coreDot} />
        </Animated.View>
      </View>
      <View style={styles.chip}>
        <Text style={[styles.label, { fontFamily: active.sansSemi }]}>{label}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  veil: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 43, 32, 0.42)',
  },
  stage: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuter: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 2,
    borderColor: MINT,
    backgroundColor: MINT_SOFT,
  },
  ringMid: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 1.5,
    borderColor: 'rgba(159, 212, 184, 0.85)',
    borderStyle: 'dashed',
  },
  core: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: FOREST,
    alignItems: 'center',
    justifyContent: 'center',
    ...continuous,
  },
  coreDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: MINT,
  },
  chip: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.92)',
    ...continuous,
  },
  label: {
    fontSize: 16,
    letterSpacing: 0.2,
    color: FOREST,
  },
});

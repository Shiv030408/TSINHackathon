/**
 * Lightweight motion helpers — no react-native-reanimated / worklets.
 * Reanimated entering animations were crashing / blanking some Expo Go sessions;
 * RN Animated is enough for hackathon polish.
 */
import { ReactNode, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';

import { motion } from '../theme';

type EnterProps = {
  children: ReactNode;
  delayMs?: number;
  style?: StyleProp<ViewStyle>;
};

/** Screen / section enter: fade + slight rise. */
export function Enter({ children, delayMs = 0, style }: EnterProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: motion.screenEnterMs,
        delay: delayMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: motion.screenEnterMs,
        delay: delayMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delayMs, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

type StaggerProps = {
  children: ReactNode;
  index: number;
  style?: StyleProp<ViewStyle>;
};

/** Card stagger — index * cardStaggerMs delay. */
export function StaggerIn({ children, index, style }: StaggerProps) {
  return (
    <Enter delayMs={Math.min(index, 8) * motion.cardStaggerMs} style={style}>
      {children}
    </Enter>
  );
}

type PressScaleProps = {
  children: ReactNode;
  pressed: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Mic / CTA press feedback — spring-ish scale via timing. */
export function PressScale({ children, pressed, style }: PressScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(scale, {
      toValue: pressed ? 0.94 : 1,
      duration: motion.pressMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [pressed, scale]);

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
  );
}

/** No-op wrapper if a caller wants a static fallthrough. */
export function StaticEnter({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={style}>{children}</View>;
}

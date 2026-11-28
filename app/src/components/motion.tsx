import { ReactNode, useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '../theme';

type EnterProps = {
  children: ReactNode;
  delayMs?: number;
  style?: StyleProp<ViewStyle>;
};

/** Screen / section enter: fade + slight rise. Honors reduce-motion. */
export function Enter({ children, delayMs = 0, style }: EnterProps) {
  const reduce = useReducedMotion();
  if (reduce) {
    return <Animated.View style={style}>{children}</Animated.View>;
  }
  return (
    <Animated.View
      entering={FadeInDown.delay(delayMs)
        .duration(motion.screenEnterMs)
        .easing(Easing.out(Easing.cubic))}
      style={style}>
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

/** Mic / CTA press feedback — spring scale. */
export function PressScale({ children, pressed, style }: PressScaleProps) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      scale.value = 1;
      return;
    }
    scale.value = pressed
      ? withSpring(0.94, { damping: 14, stiffness: 320 })
      : withTiming(1, { duration: motion.pressMs });
  }, [pressed, reduce, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

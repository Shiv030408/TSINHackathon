import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import { colors } from '../theme';

type Props = {
  colors: string[];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

type GradientComponent = React.ComponentType<{
  colors: string[];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}>;

function getLinearGradient(): GradientComponent | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-linear-gradient') as {
      LinearGradient?: GradientComponent;
    };
    return mod.LinearGradient ?? null;
  } catch {
    return null;
  }
}

const LinearGradient = getLinearGradient();

/**
 * expo-linear-gradient with a solid-color View fallback — never crash the screen
 * if the native module is missing from an older Expo Go build.
 */
export function SafeGradient({
  colors: gradientColors,
  start,
  end,
  style,
  children,
}: Props) {
  if (LinearGradient) {
    return (
      <LinearGradient colors={gradientColors} start={start} end={end} style={style}>
        {children}
      </LinearGradient>
    );
  }
  const fallback = gradientColors[0] ?? colors.heroGreen;
  return <View style={[{ backgroundColor: fallback }, style]}>{children}</View>;
}

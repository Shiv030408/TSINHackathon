import { ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { colors } from '../theme';

type Props = {
  children: ReactNode;
  style?: ViewStyle;
};

type GradientComponent = React.ComponentType<{
  colors: string[];
  locations?: number[];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: object;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
  children?: ReactNode;
}>;

/** Soft require so a missing native module never white-screens the app. */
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

/** Soft field-atmosphere gradient — solid fallback if LinearGradient unavailable. */
export function ScreenBackground({ children, style }: Props) {
  return (
    <View style={[styles.root, style]}>
      {LinearGradient ? (
        <>
          <LinearGradient
            colors={[colors.atmosphereTop, colors.atmosphereMid, colors.atmosphereBottom]}
            locations={[0, 0.45, 1]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(27, 77, 46, 0.07)', 'transparent', 'rgba(196, 154, 60, 0.05)']}
            locations={[0, 0.55, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.wash}
            pointerEvents="none"
          />
        </>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  wash: {
    ...StyleSheet.absoluteFill,
  },
});

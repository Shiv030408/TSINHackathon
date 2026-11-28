import { Component, ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { colors } from '../theme';

type Props = {
  children: ReactNode;
  style?: ViewStyle;
};

/** Soft field-atmosphere gradient — avoids flat white. Soft-fails to solid bg. */
export function ScreenBackground({ children, style }: Props) {
  return (
    <View style={[styles.root, style]}>
      <AtmosphereBoundary>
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
      </AtmosphereBoundary>
      {children}
    </View>
  );
}

type BoundaryState = { failed: boolean };

/** If LinearGradient throws at mount (missing native module), keep screens visible. */
class AtmosphereBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <View style={[StyleSheet.absoluteFill, styles.fallback]} pointerEvents="none" />;
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  wash: {
    ...StyleSheet.absoluteFill,
  },
  fallback: {
    backgroundColor: colors.bg,
  },
});

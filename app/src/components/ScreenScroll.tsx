import { ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  type RefreshControlProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, spacing } from '../theme';

type Props = {
  children: ReactNode;
  /** Extra content-container styles (gap overrides, etc.) */
  contentStyle?: StyleProp<ViewStyle>;
  /** Skip safe-area top when a parent already pads (rare). */
  ignoreTopInset?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
} & Omit<
  ScrollViewProps,
  'contentContainerStyle' | 'contentInsetAdjustmentBehavior' | 'refreshControl'
>;

/**
 * Shared tab/body scroll — symmetric horizontal padding, never double-applies
 * iOS safe-area inset, clears FAB + tab bar at the bottom.
 * Use with `headerShown: false` so BrandHeader owns the title.
 */
export function ScreenScroll({
  children,
  contentStyle,
  ignoreTopInset = false,
  style,
  refreshControl,
  ...rest
}: Props) {
  const insets = useSafeAreaInsets();
  const paddingTop = ignoreTopInset
    ? spacing.sm
    : Math.max(insets.top, spacing.sm);

  return (
    <ScrollView
      style={[styles.screen, style]}
      contentContainerStyle={[
        styles.content,
        { paddingTop },
        contentStyle,
      ]}
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      {...rest}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent', width: '100%' },
  content: {
    width: '100%',
    // Symmetric — never add a FAB gutter on the right (empty strip).
    paddingHorizontal: layout.screenPadding,
    gap: spacing.lg,
    paddingBottom: layout.scrollBottomClearance,
  },
});

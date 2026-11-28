import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius, shadows, spacing } from '../../theme';
import { AppIcon } from '../AppIcon';

export type ToastTone = 'success' | 'error';

type ToastState = { id: number; message: string; tone: ToastTone } | null;

type Props = {
  toast: ToastState;
  /** Top on tab screens (FAB + dock sit at the bottom); bottom elsewhere. */
  position?: 'top' | 'bottom';
};

/** Small non-blocking pill that fades in and out. */
export function Toast({ toast, position = 'bottom' }: Props) {
  const insets = useSafeAreaInsets();
  const { fonts: active } = useAppFonts();
  const opacity = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<ToastState>(null);

  useEffect(() => {
    if (toast) setShown(toast);
    Animated.timing(opacity, {
      toValue: toast ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !toast) setShown(null);
    });
  }, [opacity, toast]);

  if (!shown) return null;
  const edge =
    position === 'top'
      ? { top: Math.max(insets.top, spacing.sm) + spacing.sm }
      : { bottom: Math.max(insets.bottom, spacing.md) + spacing.md };
  const isError = shown.tone === 'error';

  return (
    <View pointerEvents="none" style={[styles.host, edge]}>
      <Animated.View style={[styles.pill, isError && styles.pillError, { opacity }]}>
        <AppIcon
          name={isError ? 'alert' : 'check'}
          size={16}
          color={isError ? colors.danger : colors.textOnPrimary}
        />
        <Text
          style={[styles.text, isError && styles.textError, { fontFamily: active.sansSemi }]}
          accessibilityLiveRegion="polite">
          {shown.message}
        </Text>
      </Animated.View>
    </View>
  );
}

/** Toast state + `show(message, tone)` with auto-hide. */
export function useToast(durationMs = 2400) {
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), message, tone });
      timer.current = setTimeout(() => setToast(null), durationMs);
    },
    [durationMs],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { toast, show };
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 520,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: colors.heroGreen,
    ...shadows.card,
  },
  pillError: {
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 59, 48, 0.35)',
  },
  text: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 19,
    color: colors.textOnPrimary,
  },
  textError: {
    color: colors.text,
  },
});

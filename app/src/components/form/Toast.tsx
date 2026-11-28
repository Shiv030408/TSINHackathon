import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, radius, shadows, spacing } from '../../theme';

type ToastKind = 'success' | 'error';
type ToastState = { id: number; kind: ToastKind; message: string };
type ShowToast = (message: string, kind?: ToastKind) => void;

const ToastContext = createContext<ShowToast>(() => {});

/** `const toast = useToast(); toast('Saved')` — needs a <ToastProvider> above. */
export function useToast(): ShowToast {
  return useContext(ToastContext);
}

/** Wrap a screen; renders a top-anchored toast over its content. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const counter = useRef(0);

  const show = useCallback<ShowToast>((message, kind = 'success') => {
    counter.current += 1;
    setToast({ id: counter.current, kind, message });
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <ToastView key={toast.id} toast={toast} onDone={() => setToast(null)} />
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const { fonts } = useAppFonts();
  const anim = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const seq = Animated.sequence([
      Animated.timing(anim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(toast.kind === 'error' ? 3800 : 2400),
      Animated.timing(anim, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    seq.start(({ finished }) => {
      if (finished) doneRef.current();
    });
    return () => seq.stop();
  }, [anim, toast.kind]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const success = toast.kind === 'success';

  return (
    <View pointerEvents="none" style={styles.anchor}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.toast,
          success ? styles.success : styles.error,
          { opacity: anim, transform: [{ translateY }] },
        ]}>
        <Text style={styles.icon}>{success ? '✓' : '!'}</Text>
        <Text style={[styles.text, { fontFamily: fonts.sansSemi }]}>{toast.message}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  anchor: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
  },
  toast: {
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  success: { backgroundColor: colors.heroGreenDeep },
  error: { backgroundColor: colors.danger },
  icon: { color: colors.white, fontSize: 16, fontWeight: '800' },
  text: { color: colors.white, fontSize: 15, lineHeight: 22, flexShrink: 1 },
});

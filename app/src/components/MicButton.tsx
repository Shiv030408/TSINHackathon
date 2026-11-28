import { useState } from 'react';
import { Link } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, layout, shadows, touchTarget } from '../theme';
import { PressScale } from './motion';

/** Floating mic that opens the voice modal — sits above the tab bar. */
export function MicButton() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [pressed, setPressed] = useState(false);
  const baseBottom =
    Platform.OS === 'ios'
      ? layout.fabBottomIos
      : Platform.OS === 'web'
        ? layout.fabBottomWeb
        : layout.fabBottomAndroid;

  // Flatten for Link asChild → Slot (expo-router rejects style arrays).
  const fabStyle = StyleSheet.flatten([
    styles.fab,
    { bottom: baseBottom + Math.max(0, insets.bottom - 8) },
  ]) as ViewStyle;

  return (
    <Link href="/voice" asChild>
      <Pressable
        style={fabStyle}
        accessibilityLabel={t.voice.openMic}
        accessibilityRole="button"
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        hitSlop={8}>
        <PressScale pressed={pressed}>
          <Text style={styles.icon}>🎤</Text>
        </PressScale>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 24,
    width: Math.max(58, touchTarget + 14),
    height: Math.max(58, touchTarget + 14),
    borderRadius: 29,
    backgroundColor: colors.mic,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    borderWidth: 2,
    borderColor: 'rgba(243, 230, 196, 0.35)',
    ...shadows.fab,
  },
  icon: {
    fontSize: 26,
  },
});

import { useState } from 'react';
import { Link } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, layout, shadows, touchTarget } from '../theme';
import { PressScale } from './motion';

function fabBottom(): number {
  if (Platform.OS === 'ios') return layout.fabBottomIos;
  if (Platform.OS === 'web') return layout.fabBottomWeb;
  return layout.fabBottomAndroid;
}

/**
 * Floating mic that opens the voice modal.
 * Position lives on a wrapper View — not on the Link/Pressable — so expo-router
 * `asChild` Slot cannot drop `bottom` and park the FAB on the Assets tab.
 */
export function MicButton() {
  const { t } = useLanguage();
  const [pressed, setPressed] = useState(false);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.anchor, { bottom: fabBottom() }]}>
      <Link href="/voice" asChild>
        <Pressable
          style={styles.fab}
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
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: 20,
    zIndex: 20,
    // Keep the hit box from stretching across the tab bar.
    alignItems: 'flex-end',
  },
  fab: {
    width: Math.max(58, touchTarget + 14),
    height: Math.max(58, touchTarget + 14),
    borderRadius: 29,
    backgroundColor: colors.mic,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(243, 230, 196, 0.35)',
    ...shadows.fab,
  },
  icon: {
    fontSize: 26,
  },
});

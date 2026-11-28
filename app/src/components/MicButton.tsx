import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, shadows, spacing, touchTarget } from '../theme';
import { PressScale } from './motion';

/** Floating mic that opens the voice modal — spring press feedback. */
export function MicButton() {
  const { t } = useLanguage();
  const [pressed, setPressed] = useState(false);

  return (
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
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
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

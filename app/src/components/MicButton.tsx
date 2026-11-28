import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing } from '../theme';

/** Floating mic that opens the voice modal. */
export function MicButton() {
  const { t } = useLanguage();

  return (
    <Link href="/voice" asChild>
      <Pressable style={styles.fab} accessibilityLabel={t.voice.openMic}>
        <Text style={styles.icon}>🎤</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.mic,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    zIndex: 20,
  },
  icon: {
    fontSize: 26,
  },
});

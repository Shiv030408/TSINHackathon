import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, radius, shadows, spacing, touchTarget } from '../theme';

/** Home header entry point to the My Farm editor. */
export function MyFarmButton() {
  const { t } = useLanguage();
  const { fonts } = useAppFonts();
  return (
    <Pressable
      onPress={() => router.push('/my-farm')}
      accessibilityRole="button"
      accessibilityLabel={t.myFarm.openButton}
      accessibilityHint={t.myFarm.openHint}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}>
      <Text style={styles.icon}>🧑‍🌾</Text>
      <Text style={[styles.label, { fontFamily: fonts.sansBold }]} numberOfLines={1}>
        {t.myFarm.openButton}
      </Text>
      <Text style={styles.chevron}>✎</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    marginTop: spacing.md,
    ...shadows.soft,
  },
  pressed: { backgroundColor: colors.heroGreenDeep, transform: [{ scale: 0.97 }] },
  icon: { fontSize: 16, lineHeight: 20 },
  label: { color: colors.textOnPrimary, fontSize: 14, lineHeight: 20 },
  chevron: { color: colors.accentSoft, fontSize: 14, lineHeight: 20 },
});

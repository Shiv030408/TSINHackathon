import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AppIcon } from '../components/AppIcon';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius } from '../theme';

/** Home header action → My Farm editor. */
export function MyFarmLink() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.home.myFarm}
      onPress={() => router.push('/my-farm')}
      hitSlop={8}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
      <AppIcon name="land" size={15} color={colors.primary} />
      <Text style={[styles.label, { fontFamily: active.sansSemi }]}>{t.home.myFarm}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: colors.primarySoft,
  },
  label: {
    fontSize: 15,
    letterSpacing: -0.1,
    color: colors.primary,
  },
  pressed: { opacity: 0.82 },
});

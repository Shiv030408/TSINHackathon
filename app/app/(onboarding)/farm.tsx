import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { CropChoice } from '@/src/onboarding/storage';
import { ChoiceChip, OnboardingShell, PrimaryButton } from '@/src/onboarding/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/src/theme';

const CROP_ORDER: CropChoice[] = ['rice', 'corn', 'vegetables', 'fruit', 'other'];
const CROP_GLYPH: Record<CropChoice, string> = {
  rice: 'R',
  corn: 'C',
  vegetables: 'V',
  fruit: 'F',
  other: 'O',
};

export default function FarmScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, toggleCrop, setLandRai } = useOnboarding();

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          footer={
            <PrimaryButton
              label={t.onboarding.continue}
              onPress={() => router.push('/(onboarding)/savings')}
            />
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Enter>
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.display }]}>
                  {t.onboarding.farmTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.farmSubtitle}
                </Text>
              </View>
            </Enter>

            <Enter delayMs={60}>
              <View style={styles.list}>
                {CROP_ORDER.map((crop) => (
                  <ChoiceChip
                    key={crop}
                    label={t.onboarding.crops[crop]}
                    glyph={CROP_GLYPH[crop]}
                    selected={draft.crops.includes(crop)}
                    onPress={() => toggleCrop(crop)}
                  />
                ))}
              </View>
            </Enter>

            <Enter delayMs={120}>
              <View style={styles.land}>
                <Text style={[styles.landLabel, { fontFamily: active.sansSemi }]}>
                  {t.onboarding.landLabel}
                </Text>
                <TextInput
                  value={draft.landRai}
                  onChangeText={setLandRai}
                  placeholder={t.onboarding.landPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  accessibilityLabel={t.onboarding.landLabel}
                  style={[styles.input, { fontFamily: active.sansSemi }]}
                />
              </View>
            </Enter>
          </ScrollView>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: spacing.lg, paddingBottom: spacing.md },
  hero: { gap: spacing.sm },
  title: { ...typography.brand, fontSize: 30, lineHeight: 38 },
  sub: {
    ...typography.body,
    fontSize: 17,
    lineHeight: 26,
    color: colors.textSecondary,
  },
  list: { gap: spacing.sm },
  land: { gap: spacing.sm, marginTop: spacing.sm },
  landLabel: { ...typography.label },
  input: {
    minHeight: Math.max(touchTarget + 12, 56),
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: spacing.md,
    fontSize: 20,
    color: colors.text,
  },
});

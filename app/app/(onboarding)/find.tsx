import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { OnboardingShell, PrimaryButton, StepHint } from '@/src/onboarding/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/src/theme';

/** Manual find-farm path — no GPS required for this MVP ship. */
export default function FindFarmScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setDisplayName, setProvince } = useOnboarding();

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          footer={
            <PrimaryButton
              label={t.onboarding.continue}
              onPress={() => router.push('/(onboarding)/crops')}
            />
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.findBadge} />
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                  {t.onboarding.findTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.findSubtitle}
                </Text>
              </View>
            </Enter>

            <Enter delayMs={60}>
              <View style={styles.field}>
                <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                  {t.onboarding.nameLabel}
                </Text>
                <TextInput
                  value={draft.displayName}
                  onChangeText={setDisplayName}
                  placeholder={t.onboarding.namePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { fontFamily: active.sansSemi }]}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                  {t.onboarding.provinceLabel}
                </Text>
                <TextInput
                  value={draft.province}
                  onChangeText={setProvince}
                  placeholder={t.onboarding.provincePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { fontFamily: active.sansSemi }]}
                />
              </View>
              <Text style={[styles.note, { fontFamily: active.sans }]}>
                {t.onboarding.findNoGps}
              </Text>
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
  title: { ...typography.brand, fontSize: 34, lineHeight: 41, letterSpacing: 0.37 },
  sub: {
    ...typography.body,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  field: { gap: spacing.sm },
  label: { ...typography.label, textTransform: 'none' as const },
  input: {
    minHeight: Math.max(touchTarget + 12, 56),
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: spacing.md,
    fontSize: 18,
    color: colors.text,
  },
  note: {
    ...typography.caption,
    color: colors.textMuted,
  },
});

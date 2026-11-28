import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { SavingsBand } from '@/src/onboarding/storage';
import {
  ChoiceChip,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
} from '@/src/onboarding/ui';
import { colors, spacing, typography } from '@/src/theme';

const BANDS: Exclude<SavingsBand, null>[] = [
  'under_5k',
  '5k_10k',
  '10k_50k',
  'over_50k',
  'unsure',
];

export default function SavingsScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setSavingsBand, completeOnboarding } = useOnboarding();
  const [busy, setBusy] = useState(false);

  const finish = async (skip: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await completeOnboarding(skip ? { savingsBand: null } : undefined);
      router.replace('/(tabs)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          footer={
            <>
              <PrimaryButton
                label={t.onboarding.finish}
                disabled={busy}
                onPress={() => finish(false)}
              />
              <GhostButton
                label={t.onboarding.skip}
                onPress={() => finish(true)}
              />
            </>
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}>
            <Enter>
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.display }]}>
                  {t.onboarding.savingsTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.savingsSubtitle}
                </Text>
              </View>
            </Enter>

            <Enter delayMs={60}>
              <View style={styles.list}>
                {BANDS.map((band) => (
                  <ChoiceChip
                    key={band}
                    label={t.onboarding.savings[band]}
                    selected={draft.savingsBand === band}
                    onPress={() => setSavingsBand(band)}
                  />
                ))}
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
});

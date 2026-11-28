import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import {
  ChoiceChip,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
} from '@/src/onboarding/ui';
import { colors, spacing, typography } from '@/src/theme';

export default function WelcomeScreen() {
  const { t, lang, setLang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { startDemo, startOwn } = useOnboarding();

  const exploreDemo = () => {
    startDemo();
    router.push('/(onboarding)/demo');
  };

  const findFarm = () => {
    startOwn();
    router.push('/(onboarding)/find');
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          footer={
            <>
              <PrimaryButton label={t.onboarding.exploreDemo} onPress={exploreDemo} />
              <GhostButton label={t.onboarding.findFarm} onPress={findFarm} />
            </>
          }>
          <Enter>
            <View style={styles.hero}>
              <Text style={[styles.brand, { fontFamily: active.sansSemi }]}>
                {t.appName}
              </Text>
              <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                {t.onboarding.welcomeTitle}
              </Text>
              <Text style={[styles.body, { fontFamily: active.sans }]}>
                {t.onboarding.welcomeBody}
              </Text>
            </View>
          </Enter>

          <Enter delayMs={80}>
            <View style={styles.langBlock}>
              <Text style={[styles.langLabel, { fontFamily: active.sansSemi }]}>
                {t.onboarding.chooseLanguage}
              </Text>
              <ChoiceChip
                label={t.onboarding.english}
                glyph="EN"
                selected={lang === 'en'}
                onPress={() => setLang('en')}
              />
              <ChoiceChip
                label={t.onboarding.thai}
                glyph="TH"
                selected={lang === 'th'}
                onPress={() => setLang('th')}
              />
            </View>
          </Enter>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  hero: { gap: spacing.sm, paddingTop: spacing.xl },
  brand: {
    fontSize: 15,
    letterSpacing: -0.2,
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.brand,
    fontSize: 34,
    lineHeight: 41,
    letterSpacing: 0.37,
  },
  body: {
    ...typography.body,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  langBlock: { gap: spacing.sm, marginTop: spacing.lg },
  langLabel: {
    ...typography.label,
    marginBottom: spacing.xs,
  },
});

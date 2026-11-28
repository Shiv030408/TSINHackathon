import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { DEMO_FARM, totalRai } from '@/src/onboarding/storage';
import { OnboardingShell, PrimaryButton, StepHint } from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

export default function DemoFarmScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const name = lang === 'th' ? DEMO_FARM.displayNameTh : DEMO_FARM.displayName;
  const rai = totalRai(DEMO_FARM.plots);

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
            showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.demoBadge} />
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.display }]}>
                  {t.onboarding.demoTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.demoSubtitle}
                </Text>
              </View>
            </Enter>

            <Enter delayMs={60}>
              <View style={styles.card}>
                <Text style={[styles.cardName, { fontFamily: active.display }]}>{name}</Text>
                <Text style={[styles.cardMeta, { fontFamily: active.sans }]}>
                  {DEMO_FARM.province} · {rai} {t.onboarding.rai}
                </Text>
                <Text style={[styles.cardNote, { fontFamily: active.sans }]}>
                  {t.onboarding.demoNoLocation}
                </Text>
                <View style={styles.plotList}>
                  {DEMO_FARM.plots.map((plot) => (
                    <View key={plot.id} style={styles.plotRow}>
                      <Text style={[styles.plotCrop, { fontFamily: active.sansSemi }]}>
                        {t.onboarding.plotCrops[plot.crop]}
                      </Text>
                      <Text style={[styles.plotArea, { fontFamily: active.sans }]}>
                        {plot.area_rai} {t.onboarding.rai}
                      </Text>
                    </View>
                  ))}
                </View>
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
  card: {
    borderRadius: radius.xl,
    ...continuous,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadows.soft,
  },
  cardName: {
    ...typography.title,
    fontSize: 24,
    lineHeight: 30,
  },
  cardMeta: {
    ...typography.body,
    color: colors.textSecondary,
  },
  cardNote: {
    ...typography.caption,
    color: colors.accentDeep,
    marginTop: spacing.xs,
  },
  plotList: { gap: spacing.sm, marginTop: spacing.md },
  plotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  plotCrop: { ...typography.subtitle, fontSize: 16 },
  plotArea: { ...typography.body, color: colors.textSecondary },
});

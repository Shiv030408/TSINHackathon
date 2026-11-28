import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { totalRai } from '@/src/onboarding/storage';
import { OnboardingShell, PrimaryButton, StepHint } from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

export default function ConfirmScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, completeOnboarding } = useOnboarding();
  const [busy, setBusy] = useState(false);

  const isDemo = draft.mode === 'demo';
  const name =
    lang === 'th' && isDemo
      ? 'สมชาย'
      : draft.displayName.trim() || (isDemo ? 'Somchai' : t.onboarding.farmerFallback);
  const rai = totalRai(draft.plots);

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await completeOnboarding();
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
            <PrimaryButton
              label={t.onboarding.openApp}
              disabled={busy}
              onPress={() => void finish()}
            />
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.confirmStep} />
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.display }]}>
                  {t.onboarding.confirmTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.confirmSubtitle}
                </Text>
              </View>
            </Enter>

            <Enter delayMs={60}>
              <View style={styles.card}>
                {isDemo ? (
                  <Text style={[styles.badge, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.demoBadge}
                  </Text>
                ) : null}
                <Text style={[styles.name, { fontFamily: active.display }]}>{name}</Text>
                <Text style={[styles.meta, { fontFamily: active.sans }]}>
                  {(draft.province || (isDemo ? 'อุบลราชธานี' : '—')) +
                    ` · ${rai} ${t.onboarding.rai}`}
                </Text>
                <View style={styles.plots}>
                  {draft.plots.map((plot) => (
                    <View key={plot.id} style={styles.plotRow}>
                      <Text style={[styles.plotCrop, { fontFamily: active.sansSemi }]}>
                        {t.onboarding.plotCrops[plot.crop]}
                      </Text>
                      <Text style={[styles.plotArea, { fontFamily: active.sans }]}>
                        {plot.area_rai} {t.onboarding.rai}
                        {plot.qty_kg != null ? ` · ${plot.qty_kg} ${t.onboarding.kg}` : ''}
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
  badge: {
    alignSelf: 'flex-start',
    color: colors.accentDeep,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  name: { ...typography.title, fontSize: 24, lineHeight: 30 },
  meta: { ...typography.body, color: colors.textSecondary },
  plots: { marginTop: spacing.md, gap: spacing.sm },
  plotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  plotCrop: { ...typography.subtitle, fontSize: 16, flex: 1 },
  plotArea: { ...typography.body, color: colors.textSecondary },
});

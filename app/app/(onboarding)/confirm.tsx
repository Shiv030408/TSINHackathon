import { router } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { parcelTotals, totalRai } from '@/src/onboarding/storage';
import {
  BackLink,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

export default function ConfirmScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, completeOnboarding } = useOnboarding();
  const [busy, setBusy] = useState(false);

  const rai = totalRai(draft.parcels);
  const totals = parcelTotals(draft.parcels);
  const verifiedCount = draft.records.filter((r) => r.verified).length;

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
          header={
            <BackLink label={t.onboarding.back} onPress={() => router.back()} />
          }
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
                {draft.satelliteUri ? (
                  <Image
                    source={{ uri: draft.satelliteUri }}
                    style={styles.sat}
                    resizeMode="cover"
                  />
                ) : null}
                <Text style={[styles.meta, { fontFamily: active.sans }]}>
                  {totals.fields} {t.onboarding.fieldsCount}
                  {rai > 0 ? ` · ${rai} ${t.onboarding.rai}` : ''}
                </Text>
                <View style={styles.plots}>
                  {draft.parcels.map((plot, i) => (
                    <View key={plot.id} style={styles.plotRow}>
                      <Text style={[styles.plotCrop, { fontFamily: active.sansSemi }]}>
                        {t.onboarding.fieldLabel} {i + 1}:{' '}
                        {t.onboarding.plotCrops[plot.crop]}
                      </Text>
                      <Text style={[styles.plotArea, { fontFamily: active.sans }]}>
                        {plot.area_rai != null
                          ? `${plot.area_rai} ${t.onboarding.rai}`
                          : '—'}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={[styles.meta, { fontFamily: active.sans, marginTop: spacing.md }]}>
                  {draft.recordsConfirmed
                    ? t.onboarding.recordsConfirmedNote.replace(
                        '{n}',
                        String(verifiedCount),
                      )
                    : t.onboarding.recordsUnconfirmedNote}
                </Text>
                {draft.recordsConfirmed ? (
                  <Text style={[styles.meta, { fontFamily: active.sans }]}>
                    {t.onboarding.historySales}: ฿{draft.history.total_sales_thb} ·{' '}
                    {t.onboarding.historyExpenses}: ฿{draft.history.total_expenses_thb} ·{' '}
                    {t.onboarding.historyDebt}: ฿{draft.history.total_debt_thb}
                  </Text>
                ) : null}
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
  sat: {
    width: '100%',
    height: 140,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
  },
  meta: { ...typography.body, color: colors.textSecondary },
  plots: { marginTop: spacing.sm, gap: spacing.sm },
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

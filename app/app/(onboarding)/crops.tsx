import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { PlotCrop } from '@/src/onboarding/storage';
import {
  ChoiceChip,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, touchTarget, typography } from '@/src/theme';

const CROPS: PlotCrop[] = ['jasmine_rice', 'cassava', 'sugarcane'];

export default function CropsScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, updatePlot, addPlot, removePlot } = useOnboarding();

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          footer={
            <PrimaryButton
              label={t.onboarding.continue}
              onPress={() => router.push('/(onboarding)/confirm')}
            />
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.cropsStep} />
              <View style={styles.hero}>
                <Text style={[styles.title, { fontFamily: active.display }]}>
                  {t.onboarding.cropsTitle}
                </Text>
                <Text style={[styles.sub, { fontFamily: active.sans }]}>
                  {t.onboarding.cropsSubtitle}
                </Text>
              </View>
            </Enter>

            {draft.plots.map((plot, index) => (
              <Enter key={plot.id} delayMs={40 + index * 40}>
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={[styles.cardTitle, { fontFamily: active.sansSemi }]}>
                      {t.onboarding.fieldLabel} {index + 1}
                    </Text>
                    {draft.plots.length > 1 ? (
                      <GhostButton
                        label={t.onboarding.removeField}
                        onPress={() => removePlot(plot.id)}
                      />
                    ) : null}
                  </View>

                  <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.cropLabel}
                  </Text>
                  <View style={styles.cropRow}>
                    {CROPS.map((crop) => (
                      <ChoiceChip
                        key={crop}
                        label={t.onboarding.plotCrops[crop]}
                        selected={plot.crop === crop}
                        onPress={() => updatePlot(plot.id, { crop })}
                        style={styles.cropChip}
                      />
                    ))}
                  </View>

                  <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.areaLabel}
                  </Text>
                  <TextInput
                    value={String(plot.area_rai ?? '')}
                    onChangeText={(v) => {
                      const cleaned = v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
                      const n = Number(cleaned);
                      updatePlot(plot.id, {
                        area_rai: cleaned === '' || !Number.isFinite(n) ? 0 : n,
                      });
                    }}
                    keyboardType="decimal-pad"
                    placeholder="10"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { fontFamily: active.sansSemi }]}
                  />

                  <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.plantedLabel}
                  </Text>
                  <TextInput
                    value={plot.planted_on ?? ''}
                    onChangeText={(v) =>
                      updatePlot(plot.id, { planted_on: v.trim() === '' ? null : v.trim() })
                    }
                    placeholder={t.onboarding.datePlaceholder}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { fontFamily: active.sansSemi }]}
                  />

                  <Text style={[styles.label, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.qtyLabel}
                  </Text>
                  <TextInput
                    value={plot.qty_kg == null ? '' : String(plot.qty_kg)}
                    onChangeText={(v) => {
                      const cleaned = v.replace(/[^0-9]/g, '');
                      updatePlot(plot.id, {
                        qty_kg: cleaned === '' ? null : Number(cleaned),
                      });
                    }}
                    keyboardType="number-pad"
                    placeholder={t.onboarding.unknownOk}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { fontFamily: active.sansSemi }]}
                  />
                </View>
              </Enter>
            ))}

            <GhostButton
              label={t.onboarding.addField}
              onPress={() =>
                addPlot({
                  id: `plot-${Date.now()}`,
                  crop: 'jasmine_rice',
                  area_rai: 5,
                  planted_on: null,
                  harvest_on: null,
                  qty_kg: null,
                })
              }
            />
          </ScrollView>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: spacing.md, paddingBottom: spacing.md },
  hero: { gap: spacing.sm, marginBottom: spacing.sm },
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
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.soft,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  cardTitle: { ...typography.subtitle, fontSize: 16 },
  label: { ...typography.label, marginTop: spacing.xs },
  cropRow: { gap: spacing.sm },
  cropChip: { minHeight: 48 },
  input: {
    minHeight: Math.max(touchTarget, 52),
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 17,
    color: colors.text,
  },
});

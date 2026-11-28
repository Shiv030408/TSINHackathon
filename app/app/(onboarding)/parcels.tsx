import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { client } from '@/src/api/client';
import { AnalysingOverlay } from '@/src/components/AnalysingOverlay';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import {
  DEMO_ANALYSED_FARM_SOURCE,
  cloneDemoParcels,
  demoAnalysedFarmUri,
  demoDetectParcelsResponse,
  resolveSatelliteUri,
} from '@/src/onboarding/demoFarm';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { PlotCrop } from '@/src/onboarding/storage';
import {
  BackLink,
  ChoiceChip,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

/** FairPrice 7 crops — same order as the fairprice tab. */
const CROPS: PlotCrop[] = [
  'jasmine_rice',
  'cassava',
  'maize',
  'sugarcane',
  'rubber',
  'oil_palm',
  'pineapple',
];

/** Hold analysing UI at least this long even if detect finishes early. */
const ANALYSING_MIN_MS = 3000;

function waitAtLeast(startedAt: number, minMs: number): Promise<void> {
  const left = minMs - (Date.now() - startedAt);
  if (left <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, left));
}

type DetectStatus = 'idle' | 'loading' | 'done' | 'error';

export default function ParcelsScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, updateParcel, setParcels, setSatelliteUri } = useOnboarding();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<DetectStatus>('idle');
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  /** Satellite URI we already auto-detected for (re-pick clears parcels + new URI). */
  const autoRanForUri = useRef<string | null>(null);

  const satUri = resolveSatelliteUri(draft.satelliteUri);
  const detecting = status === 'loading';
  /** After Analysing, show baked outlines image — not live ParcelOutline boxes. */
  const showAnalysed = status === 'done' && draft.parcels.length > 0;

  const selected = useMemo(
    () => draft.parcels.find((p) => p.id === selectedId) ?? null,
    [draft.parcels, selectedId],
  );

  const revealDemoParcels = useCallback(
    (disclaimer: string | null) => {
      const next = cloneDemoParcels();
      setParcels(next);
      // Persist pre-analysed visual so Confirm + Home match parcels reveal.
      const analysed = demoAnalysedFarmUri();
      if (analysed) setSatelliteUri(analysed);
      if (next[0]) setSelectedId(next[0].id);
      setDisclaimer(disclaimer);
      setStatus('done');
    },
    [setParcels, setSatelliteUri],
  );

  const runDetect = useCallback(async () => {
    const uri = resolveSatelliteUri(draft.satelliteUri);
    // Seed raw sat under Analysing when missing (Skip from photo).
    if (uri && !draft.satelliteUri) setSatelliteUri(uri);
    setStatus('loading');
    setDisclaimer(null);
    setSelectedId(null);
    const startedAt = Date.now();
    const demoDisc = demoDetectParcelsResponse();
    const fallbackDisc =
      lang === 'th' ? demoDisc.disclaimer_th : demoDisc.disclaimer_en;
    try {
      // Theatre only — always reveal pre-analysed image + Somchai parcels.
      let disclaimer = fallbackDisc;
      if (uri) {
        try {
          const res = await client.detectParcels({
            uri,
            name: 'satellite.jpg',
            type: 'image/jpeg',
          });
          disclaimer =
            lang === 'th' ? res.disclaimer_th : res.disclaimer_en;
        } catch {
          // Keep demo disclaimer — analysed image below is the source of truth.
        }
      }
      await waitAtLeast(startedAt, ANALYSING_MIN_MS);
      revealDemoParcels(disclaimer);
    } catch {
      await waitAtLeast(startedAt, ANALYSING_MIN_MS);
      revealDemoParcels(fallbackDisc);
    }
  }, [draft.satelliteUri, lang, revealDemoParcels, setSatelliteUri]);

  useEffect(() => {
    // Skip re-detect if farmer already has boxes (e.g. back navigation).
    if (draft.parcels.length > 0) {
      autoRanForUri.current = satUri ?? 'done';
      setStatus((s) => (s === 'loading' ? s : 'done'));
      // Ensure profile/draft points at analysed visual when revisiting.
      const analysed = demoAnalysedFarmUri();
      if (analysed && draft.satelliteUri !== analysed) {
        setSatelliteUri(analysed);
      }
      return;
    }
    const key = satUri ?? 'demo';
    if (autoRanForUri.current === key) return;
    autoRanForUri.current = key;
    void runDetect();
  }, [draft.parcels.length, draft.satelliteUri, satUri, runDetect, setSatelliteUri]);

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          header={
            <BackLink label={t.onboarding.back} onPress={() => router.back()} />
          }
          footer={
            <>
              <PrimaryButton
                label={
                  detecting
                    ? t.onboarding.analysing
                    : draft.parcels.length === 0
                      ? t.onboarding.detectParcels
                      : t.onboarding.continue
                }
                disabled={detecting || (draft.parcels.length === 0 && status !== 'error')}
                onPress={() => {
                  if (draft.parcels.length === 0) {
                    void runDetect();
                    return;
                  }
                  router.push('/(onboarding)/records');
                }}
              />
              {draft.parcels.length > 0 ? (
                <GhostButton
                  label={t.onboarding.detectAgain}
                  onPress={() => {
                    setParcels([]);
                    setSelectedId(null);
                    autoRanForUri.current = null;
                    void runDetect();
                  }}
                />
              ) : null}
              {draft.parcels.length === 0 && !detecting ? (
                <GhostButton
                  label={t.onboarding.skip}
                  onPress={() => router.push('/(onboarding)/records')}
                />
              ) : null}
            </>
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            <Enter>
              <StepHint label={t.onboarding.parcelsStep} />
              <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                {t.onboarding.parcelsTitle}
              </Text>
              <Text style={[styles.sub, { fontFamily: active.sans }]}>
                {t.onboarding.parcelsSubtitle}
              </Text>
            </Enter>

            <Enter delayMs={40}>
              <View style={styles.mapWrap}>
                {showAnalysed ? (
                  <Image
                    source={DEMO_ANALYSED_FARM_SOURCE}
                    style={styles.mapImage}
                    resizeMode="cover"
                    pointerEvents="none"
                  />
                ) : satUri ? (
                  <Image
                    source={{ uri: satUri }}
                    style={styles.mapImage}
                    resizeMode="cover"
                    pointerEvents="none"
                  />
                ) : (
                  <View style={styles.mapEmpty}>
                    <Text style={[styles.mapEmptyText, { fontFamily: active.sans }]}>
                      {t.onboarding.photoPlaceholder}
                    </Text>
                  </View>
                )}
                <AnalysingOverlay
                  visible={detecting}
                  label={t.onboarding.analysing}
                />
              </View>
            </Enter>

            {disclaimer ? (
              <Text style={[styles.disclaimer, { fontFamily: active.sans }]}>
                {disclaimer}
              </Text>
            ) : null}

            {selected && showAnalysed ? (
              <Enter delayMs={20}>
                <View style={styles.labelBlock}>
                  <Text style={[styles.labelTitle, { fontFamily: active.sansSemi }]}>
                    {t.onboarding.labelCrop}
                  </Text>
                  {CROPS.map((crop) => (
                    <ChoiceChip
                      key={crop}
                      label={t.onboarding.plotCrops[crop]}
                      selected={selected.crop === crop}
                      onPress={() => updateParcel(selected.id, { crop })}
                    />
                  ))}
                </View>
              </Enter>
            ) : (
              <Text style={[styles.hint, { fontFamily: active.sans }]}>
                {detecting
                  ? t.onboarding.analysing
                  : draft.parcels.length > 0
                    ? t.onboarding.parcelsHint
                    : t.onboarding.detectNeedPhoto}
              </Text>
            )}

            {draft.parcels.length > 0 ? (
              <View style={styles.list}>
                {draft.parcels.map((p, i) => (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelectedId(p.id)}
                    style={[
                      styles.listRow,
                      p.id === selectedId && styles.listRowActive,
                    ]}>
                    <Text style={[styles.listLabel, { fontFamily: active.sansSemi }]}>
                      {t.onboarding.fieldLabel} {i + 1}: {t.onboarding.plotCrops[p.crop]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: spacing.md, paddingBottom: spacing.md },
  title: { ...typography.brand, fontSize: 28, lineHeight: 34 },
  sub: {
    ...typography.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  mapWrap: {
    height: 280,
    borderRadius: radius.xl,
    ...continuous,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.soft,
  },
  mapImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  mapEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  mapEmptyText: { color: colors.textMuted, textAlign: 'center' },
  disclaimer: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  labelBlock: { gap: spacing.sm },
  labelTitle: { ...typography.label, marginBottom: spacing.xs },
  hint: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  list: { gap: spacing.xs },
  listRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
  listRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  listLabel: { fontSize: 16, color: colors.text },
});

import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { client, USE_DEMO_FIXTURE } from '@/src/api/client';
import { AnalysingOverlay } from '@/src/components/AnalysingOverlay';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import {
  cloneDemoRecords,
  demoExtractRecordsResponse,
} from '@/src/onboarding/demoFarm';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { ExtractedRecord } from '@/src/onboarding/storage';
import {
  BackLink,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

/** Hold Analysing UI at least this long even if fixture returns instantly. */
const ANALYSING_MIN_MS = 2800;

function waitAtLeast(startedAt: number, minMs: number): Promise<void> {
  const left = minMs - (Date.now() - startedAt);
  if (left <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, left));
}

function asDraftRecords(
  rows: ReturnType<typeof cloneDemoRecords> | ExtractedRecord[],
): ExtractedRecord[] {
  return rows.map((r) => ({ ...r, verified: false }));
}

export default function RecordsScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setRecordImageUris, setRecords, setRecordsConfirmed } =
    useOnboarding();
  const [busy, setBusy] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const analysingLock = useRef(false);

  const revealFixture = useCallback(
    (disc?: string | null) => {
      const demo = demoExtractRecordsResponse();
      setRecords(asDraftRecords(demo.records));
      setRecordsConfirmed(false);
      setDisclaimer(
        disc ?? (lang === 'th' ? demo.disclaimer_th : demo.disclaimer_en),
      );
      router.push('/(onboarding)/review');
    },
    [lang, setRecords, setRecordsConfirmed],
  );

  /**
   * Demo path: short Analysing theatre → Somchai fixture sales/expenses/loans.
   * Never blocks on live Gemini when USE_DEMO_FIXTURE (default true).
   */
  const runAnalysing = useCallback(
    async (uris: string[]) => {
      if (analysingLock.current) return;
      analysingLock.current = true;
      setAnalysing(true);
      setError(null);
      const startedAt = Date.now();
      try {
        if (USE_DEMO_FIXTURE) {
          // Local fixture only — no network / Gemini.
          await waitAtLeast(startedAt, ANALYSING_MIN_MS);
          revealFixture();
          return;
        }

        const files = uris.length
          ? uris.map((uri, i) => ({
              uri,
              name: `record-${i + 1}.jpg`,
              type: 'image/jpeg',
            }))
          : [{ uri: 'demo://records', name: 'demo-receipt.jpg', type: 'image/jpeg' }];

        try {
          const res = await client.extractRecords(files);
          await waitAtLeast(startedAt, ANALYSING_MIN_MS);
          const records = asDraftRecords(
            res.records?.length ? res.records : cloneDemoRecords(),
          );
          setRecords(records);
          setRecordsConfirmed(false);
          setDisclaimer(lang === 'th' ? res.disclaimer_th : res.disclaimer_en);
          router.push('/(onboarding)/review');
        } catch (e) {
          await waitAtLeast(startedAt, ANALYSING_MIN_MS);
          setError(e instanceof Error ? e.message : t.common.error);
          revealFixture();
        }
      } finally {
        setAnalysing(false);
        analysingLock.current = false;
      }
    },
    [lang, revealFixture, setRecords, setRecordsConfirmed, t.common.error],
  );

  const pickRecords = async () => {
    if (busy || analysing) return;
    setBusy(true);
    setError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError(t.onboarding.photoPermission);
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        allowsMultipleSelection: true,
        selectionLimit: 8,
      });
      if (result.canceled) return;
      const uris = result.assets.map((a) => a.uri).filter(Boolean);
      if (!uris.length) return;
      const merged = [...draft.recordImageUris, ...uris].slice(0, 8);
      setRecordImageUris(merged);
      // Upload → Analysing → fixture reveal (same beat as sat parcels theatre).
      void runAnalysing(merged);
    } catch {
      setError(t.onboarding.photoError);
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
            <>
              <PrimaryButton
                label={
                  analysing
                    ? t.onboarding.analysing
                    : t.onboarding.addRecordPhotos
                }
                disabled={busy || analysing}
                onPress={() => void pickRecords()}
              />
              <PrimaryButton
                label={
                  analysing
                    ? t.onboarding.analysing
                    : draft.recordImageUris.length
                      ? t.onboarding.extractRecords
                      : t.onboarding.continue
                }
                disabled={busy || analysing}
                onPress={() => void runAnalysing(draft.recordImageUris)}
              />
              <GhostButton
                label={t.onboarding.skipRecords}
                onPress={() => {
                  // Still seed fixture records so tabs stay coherent; review can confirm.
                  setRecords(cloneDemoRecords());
                  setRecordsConfirmed(false);
                  router.push('/(onboarding)/confirm');
                }}
              />
            </>
          }>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.recordsStep} />
              <View style={styles.titleRow}>
                <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                  {t.onboarding.recordsTitle}
                </Text>
                <Text style={[styles.sampleBadge, { fontFamily: active.sans }]}>
                  {t.onboarding.sampleLabel}
                </Text>
              </View>
              <Text style={[styles.sub, { fontFamily: active.sans }]}>
                {t.onboarding.recordsSubtitle}
              </Text>
              <Text style={[styles.warn, { fontFamily: active.sans }]}>
                {t.onboarding.unverifiedWarn}
              </Text>
            </Enter>

            <Enter delayMs={40}>
              <View style={styles.stage}>
                <View style={styles.grid}>
                  {draft.recordImageUris.map((uri) => (
                    <Image key={uri} source={{ uri }} style={styles.thumb} />
                  ))}
                  {!draft.recordImageUris.length ? (
                    <Text style={[styles.empty, { fontFamily: active.sans }]}>
                      {t.onboarding.recordsEmpty}
                    </Text>
                  ) : null}
                </View>
                <AnalysingOverlay
                  visible={analysing}
                  label={t.onboarding.analysing}
                />
              </View>
              {error ? (
                <Text style={[styles.error, { fontFamily: active.sans }]}>{error}</Text>
              ) : null}
              {disclaimer ? (
                <Text style={[styles.disclaimer, { fontFamily: active.sans }]}>
                  {disclaimer}
                </Text>
              ) : null}
            </Enter>
          </ScrollView>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: spacing.md, paddingBottom: spacing.md },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  title: { ...typography.brand, fontSize: 28, lineHeight: 34 },
  sampleBadge: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
    letterSpacing: 0.2,
  },
  sub: {
    ...typography.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  warn: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    color: colors.accentDeep,
  },
  stage: {
    minHeight: 140,
    borderRadius: radius.xl,
    ...continuous,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.sm,
    ...shadows.soft,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    minHeight: 100,
  },
  thumb: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    ...continuous,
    backgroundColor: colors.surfaceMuted,
  },
  empty: { color: colors.textMuted, paddingVertical: spacing.lg },
  error: { color: colors.danger, fontSize: 15 },
  disclaimer: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});

import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { client } from '@/src/api/client';
import { AnalysingOverlay } from '@/src/components/AnalysingOverlay';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { cloneDemoRecords } from '@/src/onboarding/demoFarm';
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

/** Hold extracting UI at least this long even if fixture returns instantly. */
const EXTRACT_MIN_MS = 2800;

function waitAtLeast(startedAt: number, minMs: number): Promise<void> {
  const left = minMs - (Date.now() - startedAt);
  if (left <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, left));
}

export default function RecordsScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setRecordImageUris, setRecords, setRecordsConfirmed } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);

  const pickRecords = async () => {
    if (busy || extracting) return;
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
    } catch {
      setError(t.onboarding.photoError);
    } finally {
      setBusy(false);
    }
  };

  const extract = async () => {
    if (busy || extracting) return;
    setExtracting(true);
    setError(null);
    const startedAt = Date.now();
    try {
      const files = draft.recordImageUris.length
        ? draft.recordImageUris.map((uri, i) => ({
            uri,
            name: `record-${i + 1}.jpg`,
            type: 'image/jpeg',
          }))
        : [{ uri: 'demo://records', name: 'demo-receipt.jpg', type: 'image/jpeg' }];
      const res = await client.extractRecords(files);
      await waitAtLeast(startedAt, EXTRACT_MIN_MS);
      const records: ExtractedRecord[] = (res.records?.length
        ? res.records
        : cloneDemoRecords()
      ).map((r) => ({
        ...r,
        verified: false,
      }));
      setRecords(records);
      setRecordsConfirmed(false);
      setDisclaimer(lang === 'th' ? res.disclaimer_th : res.disclaimer_en);
      router.push('/(onboarding)/review');
    } catch (e) {
      await waitAtLeast(startedAt, EXTRACT_MIN_MS);
      setError(e instanceof Error ? e.message : t.common.error);
      // Fixture fallback so demo walkthrough stays coherent offline.
      setRecords(cloneDemoRecords());
      setRecordsConfirmed(false);
      router.push('/(onboarding)/review');
    } finally {
      setExtracting(false);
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
                label={t.onboarding.addRecordPhotos}
                disabled={busy || extracting}
                onPress={() => void pickRecords()}
              />
              <PrimaryButton
                label={
                  extracting
                    ? t.onboarding.extracting
                    : draft.recordImageUris.length
                      ? t.onboarding.extractRecords
                      : t.onboarding.continue
                }
                disabled={busy || extracting}
                onPress={() => void extract()}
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
              <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                {t.onboarding.recordsTitle}
              </Text>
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
                  visible={extracting}
                  label={t.onboarding.extracting}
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
  title: { ...typography.brand, fontSize: 28, lineHeight: 34 },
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

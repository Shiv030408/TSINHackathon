import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { client } from '@/src/api/client';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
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

export default function RecordsScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setRecordImageUris, setRecords, setRecordsConfirmed } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);

  const pickRecords = async () => {
    if (busy) return;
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
    if (busy) return;
    if (!draft.recordImageUris.length) {
      setRecordsConfirmed(false);
      router.push('/(onboarding)/review');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await client.extractRecords(
        draft.recordImageUris.map((uri, i) => ({
          uri,
          name: `record-${i + 1}.jpg`,
          type: 'image/jpeg',
        })),
      );
      const records: ExtractedRecord[] = (res.records ?? []).map((r) => ({
        ...r,
        verified: false,
      }));
      setRecords(records);
      setRecordsConfirmed(false);
      setDisclaimer(
        lang === 'th' ? res.disclaimer_th : res.disclaimer_en,
      );
      router.push('/(onboarding)/review');
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      // Still allow manual entry on review.
      setRecords(draft.records);
      setRecordsConfirmed(false);
      router.push('/(onboarding)/review');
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
                label={t.onboarding.addRecordPhotos}
                disabled={busy}
                onPress={() => void pickRecords()}
              />
              <PrimaryButton
                label={
                  draft.recordImageUris.length
                    ? t.onboarding.extractRecords
                    : t.onboarding.continue
                }
                disabled={busy}
                onPress={() => void extract()}
              />
              <GhostButton
                label={t.onboarding.skipRecords}
                onPress={() => {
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
    ...shadows.soft,
  },
});

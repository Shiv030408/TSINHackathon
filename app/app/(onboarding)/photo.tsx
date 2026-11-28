import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { resolveSatelliteUri } from '@/src/onboarding/demoFarm';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import {
  BackLink,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

export default function SatellitePhotoScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setSatelliteUri, setParcels } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openPhotos = async () => {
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
        allowsEditing: false,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        // Fresh photo → clear old boxes so parcels screen re-runs detect + analysing.
        setSatelliteUri(result.assets[0].uri);
        setParcels([]);
        // Let draft flush, then open analysing / detect step.
        setTimeout(() => {
          router.push('/(onboarding)/parcels');
        }, 0);
      }
    } catch {
      setError(t.onboarding.photoError);
    } finally {
      setBusy(false);
    }
  };

  const canContinue = !!draft.satelliteUri;

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          header={
            <BackLink
              label={t.onboarding.back}
              onPress={() => router.back()}
            />
          }
          footer={
            <>
              <PrimaryButton
                label={t.onboarding.openPhotos}
                disabled={busy}
                onPress={() => void openPhotos()}
              />
              <PrimaryButton
                label={t.onboarding.continue}
                disabled={!canContinue}
                onPress={() => router.push('/(onboarding)/parcels')}
              />
              {!canContinue ? (
                <GhostButton
                  label={t.onboarding.skip}
                  onPress={() => {
                    // Seed bundled demo sat so Home can draw parcel boxes.
                    const demo = resolveSatelliteUri(null);
                    if (demo) setSatelliteUri(demo);
                    setParcels([]);
                    router.push('/(onboarding)/parcels');
                  }}
                />
              ) : null}
            </>
          }>
          <Enter>
            <StepHint label={t.onboarding.photoStep} />
            <Text style={[styles.title, { fontFamily: active.displayBold }]}>
              {t.onboarding.photoTitle}
            </Text>
            <Text style={[styles.sub, { fontFamily: active.sans }]}>
              {t.onboarding.photoSubtitle}
            </Text>
          </Enter>

          <Enter delayMs={60}>
            <View style={styles.preview}>
              {draft.satelliteUri ? (
                <Image
                  source={{ uri: draft.satelliteUri }}
                  style={styles.image}
                  resizeMode="cover"
                />
              ) : (
                <Text style={[styles.placeholder, { fontFamily: active.sans }]}>
                  {t.onboarding.photoPlaceholder}
                </Text>
              )}
            </View>
            {error ? (
              <Text style={[styles.error, { fontFamily: active.sans }]}>{error}</Text>
            ) : null}
          </Enter>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  title: { ...typography.brand, fontSize: 30, lineHeight: 38 },
  sub: {
    ...typography.body,
    fontSize: 17,
    lineHeight: 26,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  preview: {
    marginTop: spacing.md,
    height: 260,
    borderRadius: radius.xl,
    ...continuous,
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  image: { width: '100%', height: '100%' },
  placeholder: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  error: { color: colors.danger, marginTop: spacing.sm, fontSize: 15 },
});

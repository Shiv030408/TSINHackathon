import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { client } from '@/src/api/client';
import type { DetectedParcel } from '@/src/types';
import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { OnboardingParcel, PlotCrop } from '@/src/onboarding/storage';
import { newParcel } from '@/src/onboarding/storage';
import {
  BackLink,
  ChoiceChip,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

const CROPS: PlotCrop[] = [
  'jasmine_rice',
  'cassava',
  'sugarcane',
  'maize',
  'rubber',
  'oil_palm',
  'pineapple',
  'beans',
  'other',
];

type DrawState = {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
} | null;

type DetectStatus = 'idle' | 'loading' | 'done' | 'error';

export default function ParcelsScreen() {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, updateParcel, removeParcel, setParcels } = useOnboarding();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draw, setDraw] = useState<DrawState>(null);
  const [imgSize, setImgSize] = useState({ w: 1, h: 1 });
  const [status, setStatus] = useState<DetectStatus>('idle');
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [adjustMode, setAdjustMode] = useState(false);
  const drawing = useRef(false);
  const autoRan = useRef(false);

  const selected = useMemo(
    () => draft.parcels.find((p) => p.id === selectedId) ?? null,
    [draft.parcels, selectedId],
  );

  const runDetect = useCallback(async () => {
    if (!draft.satelliteUri) {
      setStatus('error');
      setDisclaimer(t.onboarding.detectNeedPhoto);
      return;
    }
    setStatus('loading');
    setDisclaimer(null);
    setSelectedId(null);
    try {
      const res = await client.detectParcels({
        uri: draft.satelliteUri,
        name: 'satellite.jpg',
        type: 'image/jpeg',
      });
      const next: OnboardingParcel[] = res.parcels.map((p: DetectedParcel) =>
        newParcel({
          id: p.id,
          crop: 'jasmine_rice',
          box: {
            x: p.box.x,
            y: p.box.y,
            width: p.box.width,
            height: p.box.height,
          },
        }),
      );
      setParcels(next);
      if (next[0]) setSelectedId(next[0].id);
      setDisclaimer(lang === 'th' ? res.disclaimer_th : res.disclaimer_en);
      setStatus('done');
    } catch {
      setStatus('error');
      setDisclaimer(t.onboarding.detectError);
    }
  }, [draft.satelliteUri, lang, setParcels, t.onboarding.detectError, t.onboarding.detectNeedPhoto]);

  useEffect(() => {
    if (autoRan.current) return;
    if (!draft.satelliteUri) return;
    // Skip re-detect if farmer already has boxes (e.g. back navigation).
    if (draft.parcels.length > 0) {
      autoRan.current = true;
      setStatus('done');
      return;
    }
    autoRan.current = true;
    void runDetect();
  }, [draft.parcels.length, draft.satelliteUri, runDetect]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setImgSize({ w: Math.max(1, width), h: Math.max(1, height) });
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => adjustMode,
        onMoveShouldSetPanResponder: () => adjustMode,
        onPanResponderGrant: (evt) => {
          if (!adjustMode) return;
          drawing.current = true;
          const { locationX, locationY } = evt.nativeEvent;
          setDraw({
            startX: locationX,
            startY: locationY,
            curX: locationX,
            curY: locationY,
          });
        },
        onPanResponderMove: (evt) => {
          if (!drawing.current) return;
          const { locationX, locationY } = evt.nativeEvent;
          setDraw((prev) =>
            prev ? { ...prev, curX: locationX, curY: locationY } : null,
          );
        },
        onPanResponderRelease: (evt) => {
          drawing.current = false;
          const { locationX, locationY } = evt.nativeEvent;
          setDraw((prev) => {
            if (!prev) return null;
            const x1 = Math.min(prev.startX, locationX);
            const y1 = Math.min(prev.startY, locationY);
            const x2 = Math.max(prev.startX, locationX);
            const y2 = Math.max(prev.startY, locationY);
            const w = x2 - x1;
            const h = y2 - y1;
            if (w > 24 && h > 24) {
              const box = {
                x: x1 / imgSize.w,
                y: y1 / imgSize.h,
                width: w / imgSize.w,
                height: h / imgSize.h,
              };
              if (selectedId) {
                updateParcel(selectedId, { box });
              } else {
                // newParcel id is generated here so we can select it immediately.
                const parcel = newParcel({ crop: 'jasmine_rice', box });
                setParcels([...draft.parcels, parcel]);
                setSelectedId(parcel.id);
              }
            }
            return null;
          });
        },
      }),
    [adjustMode, draft.parcels, imgSize.h, imgSize.w, selectedId, setParcels, updateParcel],
  );

  const boxStyle = (p: OnboardingParcel, active: boolean) => ({
    position: 'absolute' as const,
    left: `${p.box.x * 100}%` as unknown as number,
    top: `${p.box.y * 100}%` as unknown as number,
    width: `${p.box.width * 100}%` as unknown as number,
    height: `${p.box.height * 100}%` as unknown as number,
    borderWidth: 2,
    borderColor: active ? colors.primary : colors.accent,
    backgroundColor: active ? 'rgba(45,106,79,0.25)' : 'rgba(45,106,79,0.12)',
  });

  const draftBox =
    draw &&
    (() => {
      const x1 = Math.min(draw.startX, draw.curX);
      const y1 = Math.min(draw.startY, draw.curY);
      const w = Math.abs(draw.curX - draw.startX);
      const h = Math.abs(draw.curY - draw.startY);
      return { left: x1, top: y1, width: w, height: h };
    })();

  const detecting = status === 'loading';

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
                    ? t.onboarding.detecting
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
                  onPress={() => void runDetect()}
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
              <View style={styles.mapWrap} onLayout={onLayout} {...pan.panHandlers}>
                {draft.satelliteUri ? (
                  <Image
                    source={{ uri: draft.satelliteUri }}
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
                {draft.parcels.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setSelectedId(p.id);
                      setAdjustMode(false);
                    }}
                    style={boxStyle(p, p.id === selectedId)}
                  />
                ))}
                {draftBox ? (
                  <View pointerEvents="none" style={[styles.draftBox, draftBox]} />
                ) : null}
                {detecting ? (
                  <View style={styles.loadingOverlay} pointerEvents="none">
                    <ActivityIndicator color={colors.primary} size="large" />
                    <Text style={[styles.loadingText, { fontFamily: active.sansSemi }]}>
                      {t.onboarding.detecting}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Enter>

            {disclaimer ? (
              <Text style={[styles.disclaimer, { fontFamily: active.sans }]}>
                {disclaimer}
              </Text>
            ) : null}

            {selected ? (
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
                  <GhostButton
                    label={
                      adjustMode
                        ? t.onboarding.adjustDone
                        : t.onboarding.adjustParcel
                    }
                    onPress={() => setAdjustMode((v) => !v)}
                  />
                  {adjustMode ? (
                    <Text style={[styles.hint, { fontFamily: active.sans }]}>
                      {t.onboarding.adjustHint}
                    </Text>
                  ) : null}
                  <GhostButton
                    label={t.onboarding.removeParcel}
                    onPress={() => {
                      removeParcel(selected.id);
                      setSelectedId(null);
                      setAdjustMode(false);
                    }}
                  />
                </View>
              </Enter>
            ) : (
              <Text style={[styles.hint, { fontFamily: active.sans }]}>
                {detecting
                  ? t.onboarding.detecting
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
                    onPress={() => {
                      setSelectedId(p.id);
                      setAdjustMode(false);
                    }}
                    style={[
                      styles.listRow,
                      p.id === selectedId && styles.listRowActive,
                    ]}>
                    <Text style={[styles.listLabel, { fontFamily: active.sansSemi }]}>
                      {t.onboarding.fieldLabel} {i + 1}: {t.onboarding.plotCrops[p.crop]}
                    </Text>
                  </Pressable>
                ))}
                <GhostButton
                  label={t.onboarding.clearParcels}
                  onPress={() => {
                    setParcels([]);
                    setSelectedId(null);
                    setAdjustMode(false);
                  }}
                />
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
  draftBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: 'rgba(45,106,79,0.2)',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.55)',
    gap: spacing.sm,
  },
  loadingText: { color: colors.text, fontSize: 15 },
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

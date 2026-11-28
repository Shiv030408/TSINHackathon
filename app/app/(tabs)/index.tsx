import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';

import { client, seedData } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { ErrorState } from '@/src/components/ErrorState';
import { FarmImageOverlay } from '@/src/components/FarmImageOverlay';
import { Money } from '@/src/components/Money';
import { Enter, StaticEnter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenScroll } from '@/src/components/ScreenScroll';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { localize } from '@/src/i18n';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { MyFarmLink } from '@/src/myfarm/MyFarmLink';
import { DEMO_ANALYSED_FARM_SOURCE, DEMO_FARM_PARCELS } from '@/src/onboarding/demoFarm';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { parcelTotals } from '@/src/onboarding/storage';
import { useRefetchOnChange } from '@/src/state/dataVersion';
import {
  colors,
  continuous,
  fonts,
  normalizeThbInText,
  radius,
  shadows,
  spacing,
  typography,
} from '@/src/theme';
import type {
  AssetOverview,
  CashShortfallResponse,
  FarmerSummary,
  InsightsResponse,
} from '@/src/types';

export default function HomeScreen() {
  const { t, lang } = useLanguage();
  const { farmerId, summary: sharedSummary } = useFarmer();
  const { profile, reopenOnboarding } = useOnboarding();

  const farmParcels = useMemo(() => {
    if (profile?.parcels?.length) return profile.parcels;
    return DEMO_FARM_PARCELS;
  }, [profile?.parcels]);

  // Always show pre-analysed farm visual (outlines baked in) — demo-stable.
  const farmImage = DEMO_ANALYSED_FARM_SOURCE;

  const farmTotals = useMemo(() => parcelTotals(farmParcels), [farmParcels]);

  // Prefer local seed immediately — never blank-wait on Render cold start.
  const [summary, setSummary] = useState<FarmerSummary | null>(
    sharedSummary ?? seedData.summary,
  );
  const [assets, setAssets] = useState<AssetOverview | null>(seedData.assets);
  const [insights, setInsights] = useState<InsightsResponse | null>(seedData.insights);
  const [shortfall, setShortfall] = useState<CashShortfallResponse | null>(
    seedData.shortfall,
  );
  const [coreError, setCoreError] = useState<string | null>(null);
  const [loadingCore, setLoadingCore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (sharedSummary) setSummary(sharedSummary);
  }, [sharedSummary]);

  const loadCore = useCallback(async () => {
    setRefreshing(true);
    setCoreError(null);
    const results = await Promise.allSettled([
      client.getSummary(farmerId),
      client.getAssets(farmerId),
      client.getShortfall(farmerId),
    ]);
    const [farmerRes, assetsRes, shortfallRes] = results;

    if (farmerRes.status === 'fulfilled') setSummary(farmerRes.value);
    if (assetsRes.status === 'fulfilled') setAssets(assetsRes.value);
    if (shortfallRes.status === 'fulfilled') setShortfall(shortfallRes.value);

    if (farmerRes.status === 'rejected' && assetsRes.status === 'rejected') {
      setSummary((prev) => {
        if (!prev) {
          const reason = farmerRes.reason;
          setCoreError(reason instanceof Error ? reason.message : t.common.error);
        }
        return prev ?? seedData.summary;
      });
      setAssets((prev) => prev ?? seedData.assets);
    } else {
      setCoreError(null);
    }
    setLoadingCore(false);
    setRefreshing(false);
  }, [farmerId, t.common.error]);

  const loadInsights = useCallback(async () => {
    try {
      setInsights(await client.getInsights(farmerId));
    } catch {
      setInsights((prev) => prev ?? seedData.insights);
    }
  }, [farmerId]);

  const retryLoad = useCallback(() => {
    setSummary(seedData.summary);
    setAssets(seedData.assets);
    setInsights(seedData.insights);
    setShortfall(seedData.shortfall);
    setCoreError(null);
    void loadCore();
    void loadInsights();
  }, [loadCore, loadInsights]);

  useEffect(() => {
    void loadCore();
    void loadInsights();
  }, [loadCore, loadInsights]);
  useRefetchOnChange(() => Promise.all([loadCore(), loadInsights()]));

  const fieldsLine = useMemo(() => {
    if (farmTotals.fields <= 0) return null;
    return t.home.fieldsArea
      .replace('{fields}', String(farmTotals.fields))
      .replace('{rai}', String(farmTotals.area_rai || '—'));
  }, [farmTotals.area_rai, farmTotals.fields, t.home.fieldsArea]);

  const statusLine = useMemo(() => {
    const top = insights?.cards
      ?.slice()
      .sort((a, b) => a.priority - b.priority)[0];
    if (top) {
      const title = normalizeThbInText(localize(lang, top.title_en, top.title_th));
      if (title) return title;
    }
    if (shortfall) {
      const summaryText = normalizeThbInText(
        localize(lang, shortfall.summary_en, shortfall.summary_th),
      );
      if (summaryText) return summaryText;
    }
    return t.home.statusReady;
  }, [insights?.cards, lang, shortfall, t.home.statusReady]);

  if (coreError && !summary && !assets && !loadingCore) {
    return <ErrorState message={coreError} onRetry={retryLoad} />;
  }

  const displayName =
    localize(lang, summary?.name_en ?? sharedSummary?.name_en, summary?.name) ||
    t.home.greeting;

  return (
    <ScreenBackground>
      <ScreenScroll contentStyle={styles.content}>
        <StaticEnter>
          <ScreenTopBar
            left={
              client.useMocks ? (
                <Text style={styles.badge}>{t.common.mockBadge}</Text>
              ) : undefined
            }
            rightExtra={
              refreshing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null
            }
          />
          <BrandHeader
            title={
              profile
                ? lang === 'th'
                  ? profile.displayNameTh
                  : profile.displayName
                : displayName
            }
            subtitle={profile?.province}
          />
          <View style={styles.headerActions}>
            <MyFarmLink />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void reopenOnboarding().then(() => router.push('/(onboarding)'));
              }}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}>
              <Text style={styles.setupLink}>{t.home.farmSetup}</Text>
            </Pressable>
          </View>
        </StaticEnter>

        <Enter delayMs={30}>
          <FarmImageOverlay
            imageSource={farmImage}
            parcels={farmParcels}
            labelFor={(p) => t.onboarding.plotCrops[p.crop]}
            emptyLabel={t.home.noSatellite}
            showOutlines={false}
          />
        </Enter>

        <Enter delayMs={60}>
          <View style={styles.overview} accessibilityRole="summary">
            <View style={styles.statRow}>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>{t.home.netWorth}</Text>
                {assets ? (
                  <Money amount={assets.net_worth_thb} fit style={styles.statMoney} />
                ) : (
                  <View style={styles.moneySkeleton} />
                )}
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>{t.home.cash}</Text>
                {summary ? (
                  <Money amount={summary.cash_on_hand_thb} fit style={styles.statMoney} />
                ) : (
                  <View style={styles.cashSkeleton} />
                )}
              </View>
            </View>
            {fieldsLine ? (
              <Text style={styles.fields} numberOfLines={1}>
                {fieldsLine}
              </Text>
            ) : null}
            <Text style={styles.status} numberOfLines={2}>
              {statusLine}
            </Text>
          </View>
        </Enter>
      </ScreenScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    color: colors.accentDeep,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    overflow: 'hidden',
    fontSize: 12,
    fontFamily: fonts.sansSemi,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.md,
  },
  setupLink: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  overview: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.xl,
    ...continuous,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    ...shadows.soft,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stat: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 13,
  },
  statMoney: {
    fontFamily: fonts.money,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: 0.1,
    color: colors.primary,
  },
  moneySkeleton: {
    height: 28,
    width: '70%',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  cashSkeleton: {
    height: 28,
    width: '55%',
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  fields: {
    ...typography.caption,
    color: colors.textSecondary,
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    lineHeight: 18,
    marginTop: spacing.xs,
  },
  status: {
    ...typography.body,
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 18,
  },
  pressed: { opacity: 0.82 },
});

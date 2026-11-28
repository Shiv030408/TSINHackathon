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
import { DEMO_FARM_PARCELS, DEMO_SATELLITE_SOURCE } from '@/src/onboarding/demoFarm';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { parcelTotals } from '@/src/onboarding/storage';
import {
  colors,
  continuous,
  fonts,
  normalizeThbInText,
  radius,
  shadows,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type {
  AssetOverview,
  CashShortfallResponse,
  FarmerSummary,
  InsightsResponse,
} from '@/src/types';

type QuickAction = {
  key: string;
  label: string;
  onPress: () => void;
  primary?: boolean;
};

export default function HomeScreen() {
  const { t, lang } = useLanguage();
  const { farmerId, summary: sharedSummary } = useFarmer();
  const { profile, reopenOnboarding } = useOnboarding();

  const farmParcels = useMemo(() => {
    if (profile?.parcels?.length) return profile.parcels;
    return DEMO_FARM_PARCELS;
  }, [profile?.parcels]);

  const farmImage = useMemo(() => {
    if (profile?.satelliteUri) return { uri: profile.satelliteUri };
    return DEMO_SATELLITE_SOURCE;
  }, [profile?.satelliteUri]);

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

  const statusLine = useMemo(() => {
    if (farmTotals.fields > 0) {
      return t.home.fieldsArea
        .replace('{fields}', String(farmTotals.fields))
        .replace('{rai}', String(farmTotals.area_rai || '—'));
    }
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
  }, [
    farmTotals.area_rai,
    farmTotals.fields,
    insights?.cards,
    lang,
    shortfall,
    t.home.fieldsArea,
    t.home.statusReady,
  ]);

  if (coreError && !summary && !assets && !loadingCore) {
    return <ErrorState message={coreError} onRetry={retryLoad} />;
  }

  const displayName =
    localize(lang, summary?.name_en ?? sharedSummary?.name_en, summary?.name) ||
    t.home.greeting;

  const actions: QuickAction[] = [
    {
      key: 'harvest',
      label: t.home.goHarvest,
      onPress: () => router.push('/(tabs)/harvest'),
      primary: true,
    },
    {
      key: 'fairprice',
      label: t.home.goFairPrice,
      onPress: () => router.push('/(tabs)/fairprice'),
      primary: true,
    },
    {
      key: 'assets',
      label: t.home.goAssets,
      onPress: () => router.push('/(tabs)/assets'),
    },
    {
      key: 'voice',
      label: t.home.goVoice,
      onPress: () => router.push('/voice'),
    },
  ];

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
            <Text style={styles.status} numberOfLines={1}>
              {statusLine}
            </Text>
          </View>
        </Enter>

        <Enter delayMs={90}>
          <View style={styles.actions}>
            {actions.map((action) => (
              <Pressable
                key={action.key}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={action.onPress}
                style={({ pressed }) => [
                  styles.actionBtn,
                  action.primary ? styles.actionPrimary : styles.actionSecondary,
                  pressed && styles.pressed,
                ]}>
                <Text
                  style={[
                    styles.actionLabel,
                    action.primary ? styles.actionLabelOnPrimary : styles.actionLabelMuted,
                  ]}>
                  {action.label}
                </Text>
              </Pressable>
            ))}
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
    gap: spacing.sm,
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
  status: {
    ...typography.body,
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionBtn: {
    width: '48%',
    flexGrow: 1,
    minHeight: touchTarget + 8,
    borderRadius: radius.lg,
    ...continuous,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
  },
  actionSecondary: {
    backgroundColor: colors.primarySoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
  actionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    letterSpacing: -0.3,
  },
  actionLabelOnPrimary: {
    color: colors.textOnPrimary,
  },
  actionLabelMuted: {
    color: colors.primary,
  },
  pressed: { opacity: 0.82 },
});

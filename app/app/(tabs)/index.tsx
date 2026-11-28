import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { client, seedData } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { ErrorState } from '@/src/components/ErrorState';
import { Money } from '@/src/components/Money';
import { Enter, StaticEnter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { localize } from '@/src/i18n';
import { LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { parcelTotals } from '@/src/onboarding/storage';
import {
  colors,
  continuous,
  fonts,
  layout,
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
  const insets = useSafeAreaInsets();
  const { farmerId, summary: sharedSummary } = useFarmer();
  const { profile, reopenOnboarding } = useOnboarding();
  const farmTotals = useMemo(
    () => parcelTotals(profile?.parcels ?? []),
    [profile?.parcels],
  );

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
    if (profile?.parcels?.length) {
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
    profile?.parcels?.length,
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
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.sm) },
        ]}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        keyboardShouldPersistTaps="handled">
        <StaticEnter>
          <View style={styles.topBar}>
            {client.useMocks ? (
              <Text style={styles.badge}>{t.common.mockBadge}</Text>
            ) : (
              <View />
            )}
            <View style={styles.topBarRight}>
              {refreshing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null}
              <LanguageToggle />
            </View>
          </View>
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

        <Enter delayMs={40}>
          <View style={styles.overview} accessibilityRole="summary">
            <Text style={styles.overviewLabel}>{t.home.netWorth}</Text>
            {assets ? (
              <Money amount={assets.net_worth_thb} fit style={styles.heroMoney} />
            ) : (
              <View style={styles.moneySkeleton} />
            )}
            <View style={styles.cashRow}>
              <Text style={styles.cashLabel}>{t.home.cash}</Text>
              {summary ? (
                <Money amount={summary.cash_on_hand_thb} fit style={styles.cashMoney} />
              ) : (
                <View style={styles.cashSkeleton} />
              )}
            </View>
            <Text style={styles.status} numberOfLines={2}>
              {statusLine}
            </Text>
          </View>
        </Enter>

        <Enter delayMs={80}>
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
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    paddingHorizontal: layout.screenPadding,
    gap: spacing.md,
    paddingBottom: layout.scrollBottomClearance,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
    paddingVertical: spacing.lg,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    ...shadows.soft,
  },
  overviewLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 13,
  },
  heroMoney: {
    fontFamily: fonts.money,
    fontSize: 34,
    lineHeight: 41,
    letterSpacing: 0.2,
    color: colors.primary,
  },
  moneySkeleton: {
    height: 41,
    width: '55%',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  cashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cashLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  cashMoney: {
    fontFamily: fonts.money,
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  cashSkeleton: {
    height: 18,
    width: 88,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  status: {
    ...typography.body,
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 20,
    marginTop: spacing.xs,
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

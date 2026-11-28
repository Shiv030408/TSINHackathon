import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { client, seedData } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn, StaticEnter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { StatTile } from '@/src/components/StatTile';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { containsThai, localize } from '@/src/i18n';
import { cropDisplayName } from '@/src/i18n/content';
import { LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { parcelTotals } from '@/src/onboarding/storage';
import {
  colors,
  fonts,
  formatThbCompactK,
  humanizeKey,
  layout,
  normalizeThbInText,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type {
  AffordabilityResult,
  AssetOverview,
  CashShortfallResponse,
  FarmerSummary,
  InsightsResponse,
} from '@/src/types';

const DEFAULT_AFFORD_ITEM_EN = 'Walk-behind tractor';
const DEFAULT_AFFORD_ITEM_TH = 'รถไถเดินตาม';

const formatMonth = (month: string, lang: 'en' | 'th') => {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', { month: 'short' }).format(
    new Date(year, number - 1, 1),
  );
};

function SkeletonBlock({ style }: { style?: object }) {
  return <View style={[styles.skeleton, style]} />;
}

export default function HomeScreen() {
  const { t, lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const { farmerId, lastIncome, summary: sharedSummary } = useFarmer();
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
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [item, setItem] = useState(DEFAULT_AFFORD_ITEM_EN);
  const [cost, setCost] = useState('45000');
  const [afford, setAfford] = useState<AffordabilityResult | null>(null);
  const [affordError, setAffordError] = useState<string | null>(null);
  const [checkingAfford, setCheckingAfford] = useState(false);

  // Keep the demo afford item aligned with the active language until the user edits it.
  useEffect(() => {
    setItem((prev) => {
      if (prev === DEFAULT_AFFORD_ITEM_EN || prev === DEFAULT_AFFORD_ITEM_TH) {
        return lang === 'en' ? DEFAULT_AFFORD_ITEM_EN : DEFAULT_AFFORD_ITEM_TH;
      }
      return prev;
    });
  }, [lang]);

  // Prefer shared summary when FarmerContext refreshes (instant header paint).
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
    // Keep seed values on reject/timeout — never clear painted UI.

    if (
      farmerRes.status === 'rejected' &&
      assetsRes.status === 'rejected'
    ) {
      // Only surface error if we somehow have no seed either.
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
      // Keep seed / prior insights — never blank the chart on timeout.
      setInsights((prev) => prev ?? seedData.insights);
    } finally {
      setLoadingInsights(false);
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

  const maxFlow = useMemo(() => {
    if (!insights?.cashflow_6m.length) return 1;
    return Math.max(
      1,
      ...insights.cashflow_6m.flatMap((month) => [month.income_thb, month.expenses_thb]),
    );
  }, [insights]);

  const submitAfford = async () => {
    const amount = Number(cost.replace(/[^\d]/g, ''));
    if (!item.trim() || !Number.isFinite(amount) || amount <= 0) {
      setAffordError(t.home.affordInvalid);
      setAfford(null);
      return;
    }
    setCheckingAfford(true);
    setAffordError(null);
    try {
      setAfford(await client.checkAfford(farmerId, item.trim(), amount));
    } catch (e) {
      setAffordError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setCheckingAfford(false);
    }
  };

  // Only full-screen error when both core endpoints failed and we have nothing to show.
  if (coreError && !summary && !assets && !loadingCore) {
    return <ErrorState message={coreError} onRetry={retryLoad} />;
  }

  const displayName =
    localize(lang, summary?.name_en ?? sharedSummary?.name_en, summary?.name) ||
    t.home.greeting;
  const fill = (template: string, vars: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

  return (
    <ScreenBackground>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.sm) },
        ]}
        // No nav header on Home — only safe-area top; never double-pad.
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        keyboardShouldPersistTaps="handled">
        <StaticEnter>
          <View style={styles.topBar}>
            {client.useMocks ? <Text style={styles.badge}>{t.common.mockBadge}</Text> : <View />}
            <View style={styles.topBarRight}>
              {refreshing || loadingInsights ? (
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
              style={({ pressed }) => pressed && styles.buttonPressed}>
              <Text style={styles.setupLink}>{t.home.farmSetup}</Text>
            </Pressable>
          </View>
          {profile?.recordsConfirmed ? (
            <Text style={styles.demoNote}>{t.home.unverifiedBanner}</Text>
          ) : (
            <Text style={styles.demoNote}>{t.home.demoSeedNote}</Text>
          )}
        </StaticEnter>

        <Enter delayMs={30}>
          <Card elevated>
            <Text style={styles.sectionTitle}>{t.home.satelliteTitle}</Text>
            {profile?.satelliteUri ? (
              <View style={styles.mapWrap}>
                <Image
                  source={{ uri: profile.satelliteUri }}
                  style={styles.mapImage}
                  resizeMode="cover"
                />
                {(profile.parcels ?? []).map((p) => (
                  <View
                    key={p.id}
                    pointerEvents="none"
                    style={[
                      styles.parcelBox,
                      {
                        left: `${p.box.x * 100}%`,
                        top: `${p.box.y * 100}%`,
                        width: `${p.box.width * 100}%`,
                        height: `${p.box.height * 100}%`,
                      },
                    ]}>
                    <Text style={styles.parcelLabel} numberOfLines={1}>
                      {t.onboarding.plotCrops[p.crop]}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.cardBody}>{t.home.noSatellite}</Text>
            )}
            {profile?.parcels?.length ? (
              <Text style={styles.action}>
                {t.home.fieldsArea
                  .replace('{fields}', String(farmTotals.fields))
                  .replace('{rai}', String(farmTotals.area_rai || '—'))}
              </Text>
            ) : null}
            {farmTotals.qty_kg > 0 ? (
              <Text style={styles.cardBody}>
                {t.home.expectedHarvest}: {farmTotals.qty_kg} {t.onboarding.kg}
              </Text>
            ) : null}
            {farmTotals.income_thb > 0 ? (
              <Text style={styles.cardBody}>
                {t.home.expectedIncome}: ฿
                {new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-GB').format(
                  farmTotals.income_thb,
                )}
              </Text>
            ) : null}
          </Card>
        </Enter>

        {profile?.recordsConfirmed ? (
          <Enter delayMs={40}>
            <View style={styles.row}>
              <StatTile
                label={t.home.confirmedSales}
                amount={profile.history.total_sales_thb}
              />
              <StatTile
                label={t.home.confirmedExpenses}
                amount={profile.history.total_expenses_thb}
              />
            </View>
            <View style={[styles.row, { marginTop: spacing.sm }]}>
              <StatTile
                label={t.home.confirmedDebt}
                amount={profile.history.total_debt_thb}
              />
            </View>
          </Enter>
        ) : null}

        <Enter delayMs={50}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/fairprice')}
            style={({ pressed }) => [styles.cta, pressed && styles.buttonPressed]}>
            <Text style={styles.ctaTitle}>{t.home.offerCta}</Text>
            <Text style={styles.ctaHint}>{t.home.offerCtaHint}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/voice')}
            style={({ pressed }) => [
              styles.cta,
              styles.voiceCta,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.ctaTitle}>{t.home.voiceCta}</Text>
            <Text style={styles.ctaHint}>{t.home.voiceCtaHint}</Text>
          </Pressable>
        </Enter>

        <Enter delayMs={60}>
          <View style={styles.row}>
            {assets ? (
              <StatTile label={t.home.netWorth} amount={assets.net_worth_thb} />
            ) : (
              <SkeletonBlock style={styles.tileSkeleton} />
            )}
            {summary ? (
              <StatTile label={t.home.cash} amount={summary.cash_on_hand_thb} />
            ) : (
              <SkeletonBlock style={styles.tileSkeleton} />
            )}
          </View>
        </Enter>

        {(shortfall || lastIncome) && (
          <StaggerIn index={1}>
            <Card elevated>
              <Text style={styles.sectionTitle}>{t.home.personalSummary}</Text>
              {shortfall ? (
                <Text style={styles.cardBody}>
                  {localize(lang, shortfall.summary_en, shortfall.summary_th)}
                </Text>
              ) : null}
              {lastIncome ? (
                <Text style={styles.action}>
                  {fill(t.home.lastIncome, {
                    amount: new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-GB').format(
                      lastIncome.income_thb,
                    ),
                    crop: cropDisplayName(lastIncome.crop, lang),
                  })}
                </Text>
              ) : null}
            </Card>
          </StaggerIn>
        )}

        <StaggerIn index={2}>
          <Card style={styles.chartCard} elevated>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t.home.cashflowTitle}</Text>
              {insights ? (
                <Text style={styles.source}>
                  {insights.source === 'llm' ? t.home.updated : t.home.backupData}
                </Text>
              ) : loadingInsights ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null}
            </View>
            {insights ? (
              <>
                <View style={styles.legend}>
                  <View style={styles.legendItem}>
                    <View style={styles.incomeDot} />
                    <Text style={styles.legendText}>{t.home.income}</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={styles.expenseDot} />
                    <Text style={styles.legendText}>{t.home.expenses}</Text>
                  </View>
                </View>
                <View style={styles.chart}>
                  {insights.cashflow_6m.map((month) => (
                    <View key={month.month} style={styles.monthColumn}>
                      <View style={styles.bars}>
                        <View
                          accessibilityLabel={`${t.home.income} ${month.income_thb} ${t.home.baht}`}
                          style={[
                            styles.bar,
                            styles.incomeBar,
                            { height: Math.max(3, (month.income_thb / maxFlow) * 56) },
                          ]}
                        />
                        <View
                          accessibilityLabel={`${t.home.expenses} ${month.expenses_thb} ${t.home.baht}`}
                          style={[
                            styles.bar,
                            styles.expenseBar,
                            { height: Math.max(3, (month.expenses_thb / maxFlow) * 56) },
                          ]}
                        />
                      </View>
                      <Text style={styles.monthLabel}>{formatMonth(month.month, lang)}</Text>
                      <Text style={styles.balanceLabel}>
                        {formatThbCompactK(month.balance_thb)}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.chartHint}>{t.home.balanceCaption}</Text>
              </>
            ) : (
              <View style={styles.chartSkeleton}>
                <SkeletonBlock style={styles.chartBarSkeleton} />
                <SkeletonBlock style={[styles.chartBarSkeleton, { height: 48 }]} />
                <SkeletonBlock style={[styles.chartBarSkeleton, { height: 36 }]} />
                <SkeletonBlock style={[styles.chartBarSkeleton, { height: 52 }]} />
                <SkeletonBlock style={[styles.chartBarSkeleton, { height: 28 }]} />
                <SkeletonBlock style={[styles.chartBarSkeleton, { height: 40 }]} />
              </View>
            )}
          </Card>
        </StaggerIn>

        <Enter delayMs={120}>
          <Text style={styles.sectionTitle}>{t.home.insights}</Text>
        </Enter>
        {insights
          ? insights.cards
              .slice()
              .sort((a, b) => a.priority - b.priority)
              .map((card, index) => {
                const title = normalizeThbInText(localize(lang, card.title_en, card.title_th));
                const body = normalizeThbInText(localize(lang, card.body_en, card.body_th));
                const action = normalizeThbInText(localize(lang, card.action_en, card.action_th));
                const showAction = Boolean(action) && !(lang === 'en' && containsThai(action));
                return (
                  <StaggerIn key={card.id} index={index + 3}>
                    <Card>
                      <View style={styles.cardHeading}>
                        <View
                          style={[styles.priorityDot, card.priority === 1 && styles.priorityHigh]}
                        />
                        <Text style={styles.cardTitle}>
                          {title ||
                            (lang === 'en' ? humanizeKey(card.type) : card.title_th) ||
                            humanizeKey(card.type)}
                        </Text>
                      </View>
                      <Text style={styles.cardBody}>{body}</Text>
                      {card.amount_thb != null ? <Money amount={card.amount_thb} /> : null}
                      {showAction ? <Text style={styles.action}>{action}</Text> : null}
                    </Card>
                  </StaggerIn>
                );
              })
          : loadingInsights
            ? [0, 1].map((i) => (
                <SkeletonBlock key={`insight-skel-${i}`} style={styles.insightSkeleton} />
              ))
            : null}

        <StaggerIn index={8}>
          <Card elevated>
            <Text style={styles.sectionTitle}>{t.home.affordTitle}</Text>
            <TextInput
              accessibilityLabel={t.home.affordItemLabel}
              value={item}
              onChangeText={setItem}
              placeholder={t.home.affordPlaceholder}
              style={styles.input}
              returnKeyType="next"
            />
            <View style={styles.costRow}>
              <Text style={styles.currencyPrefix}>฿</Text>
              <TextInput
                accessibilityLabel={t.home.affordCostLabel}
                value={cost}
                onChangeText={setCost}
                placeholder="45000"
                keyboardType="number-pad"
                style={[styles.input, styles.costInput]}
              />
              <Text style={styles.bahtLabel}>{t.home.baht}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void submitAfford()}
              disabled={checkingAfford}
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                checkingAfford && styles.buttonDisabled,
              ]}>
              {checkingAfford ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.buttonText}>{t.home.affordButton}</Text>
              )}
            </Pressable>
            {affordError ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {affordError}
              </Text>
            ) : null}
            {afford ? (
              <View
                style={[
                  styles.verdict,
                  afford.verdict === 'yes'
                    ? styles.verdictYes
                    : afford.verdict === 'no'
                      ? styles.verdictNo
                      : styles.verdictWait,
                ]}>
                <Text style={styles.verdictTitle}>
                  {afford.verdict === 'yes'
                    ? t.home.verdictYes
                    : afford.verdict === 'wait'
                      ? `${t.home.verdictWait} ${afford.best_month_to_buy ?? ''}`
                      : t.home.verdictNo}
                </Text>
                <Text style={styles.cardBody}>
                  {localize(lang, afford.reasoning_en, afford.reasoning_th) ||
                    (lang === 'en' ? afford.reasoning_en : afford.reasoning_th)}
                </Text>
              </View>
            ) : null}
          </Card>
        </StaggerIn>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    // Symmetric padding — do NOT add FAB gutter on the right (causes empty strip).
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
  demoNote: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: 0,
  },
  setupLink: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  mapWrap: {
    marginTop: spacing.sm,
    height: 180,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  mapImage: { width: '100%', height: '100%' },
  parcelBox: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: 'rgba(45,106,79,0.18)',
    padding: 2,
  },
  parcelLabel: {
    fontSize: 10,
    color: colors.textOnPrimary,
    backgroundColor: colors.primary,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: touchTarget,
    justifyContent: 'center',
  },
  voiceCta: {
    marginTop: spacing.sm,
    backgroundColor: colors.primaryMid ?? colors.primary,
  },
  ctaTitle: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansBold,
    fontSize: 17,
  },
  ctaHint: {
    ...typography.caption,
    color: colors.textOnPrimary,
    opacity: 0.9,
    marginTop: 2,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  skeleton: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
  },
  tileSkeleton: {
    flex: 1,
    minHeight: 88,
    borderRadius: radius.xl,
  },
  chartSkeleton: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 64,
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  chartBarSkeleton: {
    flex: 1,
    height: 56,
    borderRadius: radius.sm,
  },
  insightSkeleton: {
    height: 88,
    borderRadius: radius.xl,
  },
  sectionTitle: { ...typography.subtitle, letterSpacing: -0.4 },
  chartCard: { gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  source: { ...typography.caption, fontSize: 13, color: colors.textSecondary },
  legend: { flexDirection: 'row', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { ...typography.caption, fontSize: 13, color: colors.textSecondary },
  incomeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  expenseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  chart: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  monthColumn: { flex: 1, alignItems: 'center', gap: 4 },
  bars: { height: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  bar: { width: 10, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  incomeBar: { backgroundColor: colors.primary },
  expenseBar: { backgroundColor: colors.accent },
  monthLabel: { ...typography.caption, fontSize: 11, color: colors.textSecondary },
  balanceLabel: { color: colors.text, fontSize: 11, fontFamily: fonts.sansSemi },
  chartHint: { ...typography.caption, fontSize: 13, color: colors.textSecondary },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  priorityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning },
  priorityHigh: { backgroundColor: colors.danger },
  cardTitle: { ...typography.subtitle, flex: 1, letterSpacing: -0.4 },
  cardBody: { ...typography.body, color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  action: { ...typography.caption, color: colors.primary, fontFamily: fonts.sansSemi },
  input: {
    minHeight: touchTarget,
    borderColor: colors.borderSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.bg,
    fontSize: 17,
    fontFamily: fonts.sans,
  },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  currencyPrefix: { ...typography.subtitle, color: colors.textSecondary },
  costInput: { flex: 1 },
  bahtLabel: { ...typography.caption, color: colors.textSecondary },
  button: {
    minHeight: Math.max(touchTarget, 50),
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
  },
  buttonPressed: { opacity: 0.82 },
  buttonDisabled: { opacity: 0.65 },
  buttonText: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.4,
  },
  errorText: { color: colors.danger, fontSize: 13, fontFamily: fonts.sansMedium },
  verdict: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  verdictYes: { backgroundColor: colors.successSoft },
  verdictWait: { backgroundColor: colors.warningSoft },
  verdictNo: { backgroundColor: colors.dangerSoft },
  verdictTitle: { ...typography.subtitle, letterSpacing: -0.4 },
});

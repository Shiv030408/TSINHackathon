// My Farm — the farmer edits their own numbers; saved on the server (PR #68)
// so Insights, Harvest, Assets and the voice agent all use them.
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { client } from '@/src/api/client';
import { AppIcon } from '@/src/components/AppIcon';
import { BrandHeader } from '@/src/components/BrandHeader';
import { PillButton, Toast, useToast } from '@/src/components/form';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn, StaticEnter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenScroll } from '@/src/components/ScreenScroll';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { BillsSection } from '@/src/myfarm/BillsSection';
import { MoneySection } from '@/src/myfarm/MoneySection';
import { PlotsSection } from '@/src/myfarm/PlotsSection';
import { ProfileSection } from '@/src/myfarm/ProfileSection';
import { ResetSection } from '@/src/myfarm/ResetSection';
import { friendlyError } from '@/src/myfarm/shared';
import { bumpDataVersion } from '@/src/state/dataVersion';
import {
  colors,
  continuous,
  radius,
  shadows,
  spacing,
  typography,
} from '@/src/theme';
import type {
  AssetOverview,
  FarmerSummary,
  Plot,
  Transaction,
  UpcomingExpense,
} from '@/src/types';

export default function MyFarmScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { farmerId, summary: sharedSummary, refreshSummary } = useFarmer();
  const m = t.myFarm;
  const { toast, show } = useToast();

  const [summary, setSummary] = useState<FarmerSummary | null>(sharedSummary);
  const [assets, setAssets] = useState<AssetOverview | null>(null);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<UpcomingExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const [s, a, p, tx, ex] = await Promise.allSettled([
      client.getSummary(farmerId),
      client.getAssets(farmerId),
      client.listPlots(farmerId),
      client.listTransactions(farmerId),
      client.listExpenses(farmerId),
    ]);
    if (s.status === 'fulfilled') setSummary(s.value);
    if (a.status === 'fulfilled') setAssets(a.value);
    if (p.status === 'fulfilled') setPlots(p.value);
    if (tx.status === 'fulfilled') setTransactions(tx.value);
    if (ex.status === 'fulfilled') setExpenses(ex.value);
    const failed = [s, a, p, tx, ex].find((r) => r.status === 'rejected');
    if (failed && failed.status === 'rejected') {
      setLoadError(`${m.loadFailed} · ${friendlyError(failed.reason, t)}`);
    }
    setLoading(false);
  }, [farmerId, m.loadFailed, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  /** After any successful write: toast, reload here, and tell the tabs. */
  const onDone = useCallback(
    (message: string) => {
      show(message);
      bumpDataVersion();
      void load();
      void refreshSummary();
    },
    [load, refreshSummary, show],
  );

  const totalRai = useMemo(
    () => Math.round(plots.reduce((sum, p) => sum + p.area_rai, 0) * 10) / 10,
    [plots],
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenScroll
        contentStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }>
        <StaticEnter>
          <ScreenTopBar
            left={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={m.back}
                onPress={goBack}
                hitSlop={12}
                style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
                <AppIcon name="back" size={17} color={colors.primary} />
                <Text style={[styles.backLabel, { fontFamily: active.sansMedium }]}>{m.back}</Text>
              </Pressable>
            }
            rightExtra={
              loading || refreshing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null
            }
          />
          <BrandHeader title={m.title} subtitle={m.subtitle} />
        </StaticEnter>

        <Enter delayMs={30}>
          <View style={styles.hero} accessibilityRole="summary">
            <Text style={[styles.heroLabel, { fontFamily: active.sansSemi }]}>{m.netWorth}</Text>
            {assets ? (
              <Money amount={assets.net_worth_thb} fit style={styles.heroMoney} />
            ) : (
              <View style={styles.heroSkeleton} />
            )}
            <Text style={[styles.heroHint, { fontFamily: active.sans }]}>
              {m.netWorthHint}
              {plots.length ? ` · ${plots.length} ${m.plotsTitle.toLowerCase()} · ${totalRai} ${m.rai}` : ''}
            </Text>
          </View>
        </Enter>

        {client.useMocks ? (
          <Text style={[styles.note, { fontFamily: active.sansMedium }]}>{m.errors.mock}</Text>
        ) : null}

        {loadError ? (
          <View style={styles.errorBox}>
            <AppIcon name="alert" size={18} color={colors.danger} />
            <Text style={[styles.errorText, { fontFamily: active.sansMedium }]}>{loadError}</Text>
            <PillButton label={t.common.retry} icon="reset" onPress={() => void load()} />
          </View>
        ) : null}

        <StaggerIn index={0}>
          <ProfileSection summary={summary} farmerId={farmerId} onDone={onDone} />
        </StaggerIn>
        <StaggerIn index={1}>
          <PlotsSection plots={plots} farmerId={farmerId} onDone={onDone} />
        </StaggerIn>
        <StaggerIn index={2}>
          <MoneySection transactions={transactions} farmerId={farmerId} onDone={onDone} />
        </StaggerIn>
        <StaggerIn index={3}>
          <BillsSection expenses={expenses} farmerId={farmerId} onDone={onDone} />
        </StaggerIn>
        <StaggerIn index={4}>
          <ResetSection farmerId={farmerId} onDone={onDone} />
        </StaggerIn>
      </ScreenScroll>
      <Toast toast={toast} />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    // No tab dock / mic FAB on this stack screen.
    paddingBottom: spacing.xxl,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
  },
  backLabel: {
    fontSize: 17,
    lineHeight: 22,
    color: colors.primary,
  },
  hero: {
    backgroundColor: colors.heroGreen,
    borderRadius: radius.xl,
    ...continuous,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: 4,
    ...shadows.card,
  },
  heroLabel: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.textOnPrimaryMuted,
  },
  heroMoney: {
    ...typography.moneyHero,
    color: colors.textOnPrimary,
  },
  heroSkeleton: {
    height: 41,
    width: '60%',
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  heroHint: {
    ...typography.footnote,
    color: colors.textOnPrimaryMuted,
  },
  note: {
    ...typography.caption,
    color: colors.accentDeep,
    backgroundColor: colors.accentSoft,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    ...continuous,
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  pressed: { opacity: 0.82 },
});

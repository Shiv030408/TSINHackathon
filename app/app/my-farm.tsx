// My Farm — the farmer enters / edits their own data (user-data API).
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { client } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { friendlyError, GhostButton, SkeletonBlock, ToastProvider } from '@/src/components/form';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn } from '@/src/components/motion';
import { SafeGradient } from '@/src/components/SafeGradient';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { AssetsSection } from '@/src/myfarm/AssetsSection';
import { BillsSection } from '@/src/myfarm/BillsSection';
import { PlotsSection } from '@/src/myfarm/PlotsSection';
import { ProfileSection, ResetSection } from '@/src/myfarm/ProfileSection';
import { TransactionsSection } from '@/src/myfarm/TransactionsSection';
import { useRefetchOnChange } from '@/src/state/dataVersion';
import { colors, fonts, formatThb, radius, spacing, typography } from '@/src/theme';
import type { FarmerSummary } from '@/src/types';

export default function MyFarmScreen() {
  return (
    <ToastProvider>
      <MyFarmContent />
    </ToastProvider>
  );
}

function MyFarmContent() {
  const { t } = useLanguage();
  const m = t.myFarm;
  const [summary, setSummary] = useState<FarmerSummary | null>(null);
  const [netWorth, setNetWorth] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    try {
      const [s, overview] = await Promise.all([client.getSummary(), client.getAssets()]);
      setSummary(s);
      setNetWorth(overview.net_worth_thb);
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  // Every save bumps the data version → hero + profile refresh (net worth moves).
  useRefetchOnChange(load);

  return (
    <ScreenBackground>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Enter>
          <BrandHeader title={m.title} subtitle={m.subtitle} />
        </Enter>

        {client.useMocks ? (
          <View style={styles.mock} accessibilityRole="alert">
            <Text style={styles.mockText}>{m.mockBanner}</Text>
          </View>
        ) : null}

        <Enter delayMs={70}>
          <Hero summary={summary} netWorth={netWorth} error={error} onRetry={load} />
        </Enter>

        <StaggerIn index={2}>
          <ProfileSection summary={summary} onSaved={setSummary} />
        </StaggerIn>
        <StaggerIn index={3}>
          <PlotsSection />
        </StaggerIn>
        <StaggerIn index={4}>
          <TransactionsSection />
        </StaggerIn>
        <StaggerIn index={5}>
          <BillsSection />
        </StaggerIn>
        <StaggerIn index={6}>
          <AssetsSection />
        </StaggerIn>
        <StaggerIn index={7}>
          <ResetSection />
        </StaggerIn>
      </ScrollView>
    </ScreenBackground>
  );
}

function Hero({
  summary,
  netWorth,
  error,
  onRetry,
}: {
  summary: FarmerSummary | null;
  netWorth: number | null;
  error: unknown;
  onRetry: () => void;
}) {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const m = t.myFarm;

  return (
    <SafeGradient
      colors={[colors.heroGreen, colors.heroGreenDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}>
      <Text style={styles.heroLabel}>{m.netWorth}</Text>
      {netWorth != null ? (
        // Re-keyed so the number gently re-enters whenever it changes after a save.
        <Enter key={netWorth}>
          <Money amount={netWorth} style={{ ...styles.heroValue, fontFamily: active.money }} />
        </Enter>
      ) : error ? (
        <View style={styles.heroError}>
          <Text style={styles.heroErrorText}>{m.loadError} {friendlyError(error, t)}</Text>
          <GhostButton label={t.common.retry} onPress={onRetry} compact />
        </View>
      ) : (
        <View style={styles.heroSkeleton}>
          <SkeletonBlock width="55%" height={34} rounded={radius.sm} />
        </View>
      )}
      <Text style={styles.heroHint}>= {m.netWorthHint}</Text>

      {summary ? (
        <View style={styles.heroStats}>
          <HeroStat label={m.profile.cash} value={formatThb(summary.cash_on_hand_thb, lang)} />
          <HeroStat label={m.profile.savings} value={formatThb(summary.savings_thb, lang)} />
          <HeroStat label={m.profile.debt} value={formatThb(-summary.debt_thb, lang)} />
        </View>
      ) : null}
    </SafeGradient>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.heroStat}>
      <Text style={styles.heroStatLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.heroStatValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
  mock: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  mockText: { ...typography.caption, color: colors.accentDeep, lineHeight: 20 },
  hero: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs },
  heroLabel: {
    color: colors.accentSoft,
    fontSize: 13,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    fontFamily: fonts.sansSemi,
  },
  heroValue: {
    color: colors.textOnPrimary,
    fontSize: 34,
    lineHeight: 42,
    fontFamily: fonts.money,
  },
  heroSkeleton: { paddingVertical: 4, opacity: 0.6 },
  heroError: { gap: spacing.sm, alignItems: 'flex-start', paddingVertical: spacing.xs },
  heroErrorText: { color: colors.textOnPrimary, fontSize: 14, lineHeight: 20 },
  heroHint: { color: colors.textOnPrimaryMuted, fontSize: 12, lineHeight: 18 },
  heroStats: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(247, 251, 245, 0.25)',
  },
  heroStat: { flex: 1, gap: 2 },
  heroStatLabel: { color: colors.textOnPrimaryMuted, fontSize: 12, lineHeight: 18 },
  heroStatValue: {
    color: colors.textOnPrimary,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: fonts.money,
    fontVariant: ['tabular-nums'],
  },
});

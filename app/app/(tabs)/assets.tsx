// T3 — Asset Overview tab (finance-dashboard visual language).
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';

import { client, seedData } from '@/src/api/client';
import { AppIcon, Monogram, type AppIconName } from '@/src/components/AppIcon';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenScroll } from '@/src/components/ScreenScroll';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { localize } from '@/src/i18n';
import { assetDisplayName, assetDisplayNote } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import { useRefetchOnChange } from '@/src/state/dataVersion';
import {
  colors,
  continuous,
  fonts,
  formatThb,
  formatThbCompactK,
  radius,
  shadows,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type {
  AssetOverview,
  CashShortfallResponse,
  InsightsResponse,
} from '@/src/types';

/** Tab-local mint / forest palette (reference dashboard). */
const FIN = {
  forest: '#1B4332',
  forestDeep: '#0F2B20',
  mint: '#95D5B2',
  mintSoft: '#D8F3DC',
  sage: '#74C69D',
  sageMuted: '#B7E4C7',
  cream: '#F4FBF6',
  card: '#FFFFFF',
  track: '#E9F5EE',
  ink: '#0F2B20',
  muted: 'rgba(27, 67, 50, 0.55)',
  softInk: 'rgba(27, 67, 50, 0.72)',
} as const;

const TYPE_META: Record<
  string,
  { th: string; en: string; icon: AppIconName; color: string; mono: string }
> = {
  land: { th: 'ที่ดิน', en: 'Land', icon: 'land', color: FIN.forest, mono: 'LD' },
  equipment: {
    th: 'เครื่องจักร',
    en: 'Equipment',
    icon: 'equipment',
    color: FIN.sage,
    mono: 'EQ',
  },
  livestock: {
    th: 'ปศุสัตว์',
    en: 'Livestock',
    icon: 'livestock',
    color: '#52B788',
    mono: 'LV',
  },
  crop: { th: 'พืช', en: 'Crops', icon: 'crop', color: FIN.mint, mono: 'CR' },
};

const ITEM_MONO: [RegExp, string][] = [
  [/chicken|poultry/i, 'CH'],
  [/buffalo/i, 'BF'],
  [/pig/i, 'PG'],
  [/pump/i, 'PM'],
  [/truck|e-taen/i, 'TR'],
  [/spray/i, 'SP'],
  [/harvester/i, 'HV'],
  [/tractor/i, 'TC'],
  [/land|rai|plot/i, 'LD'],
];

function itemMono(item: AssetOverview['items'][number]): { label: string; color: string } {
  const key = `${item.name_en ?? ''} ${item.id}`;
  const hit = ITEM_MONO.find(([re]) => re.test(key));
  const meta = TYPE_META[item.type];
  return {
    label: hit?.[1] ?? meta?.mono ?? 'AS',
    color: meta?.color ?? FIN.forest,
  };
}

const L = {
  th: {
    financeScore: 'คะแนนการเงิน',
    excellent: 'ดีเยี่ยม',
    good: 'ดี',
    fair: 'พอใช้',
    watch: 'ควรระวัง',
    balance: 'ยอดรวม',
    totalBalance: 'มูลค่าสุทธิ',
    liquidCard: 'สภาพคล่อง',
    debtCard: 'หนี้คงเหลือ',
    assetsCard: 'สินทรัพย์',
    income: 'รายได้',
    expense: 'รายจ่าย',
    savings: 'ออม',
    debt: 'หนี้',
    vsLast: 'เทียบเดือนก่อน',
    cashflow: 'กระแสเงิน',
    last6m: '6 เดือน',
    incomeLegend: 'รายได้',
    expenseLegend: 'รายจ่าย',
    breakdown: 'สัดส่วนสินทรัพย์',
    totalAssets: 'สินทรัพย์รวม',
    savingPlans: 'แผนออม',
    totalSavings: 'ออมสะสม',
    emergency: 'กันค่าใช้จ่ายใหญ่',
    debtPaydown: 'ชำระหนี้รายเดือน',
    items: 'รายการ',
    coverGap: 'กันเงินขาด',
    repayLoan: 'ชำระหนี้',
    askVoice: 'ถามผู้ช่วย',
    planSet: 'ตั้งแผนแล้ว',
    repayLogged: 'บันทึกชำระแล้ว',
    actions: 'ทำต่อ',
    formula: '= สินทรัพย์ − หนี้',
  },
  en: {
    financeScore: 'Finance score',
    excellent: 'Excellent',
    good: 'Good',
    fair: 'Fair',
    watch: 'Watch',
    balance: 'Balance',
    totalBalance: 'Net worth',
    liquidCard: 'Liquid',
    debtCard: 'Debt',
    assetsCard: 'Assets',
    income: 'Income',
    expense: 'Expense',
    savings: 'Savings',
    debt: 'Debt',
    vsLast: 'vs last month',
    cashflow: 'Cashflow',
    last6m: '6 months',
    incomeLegend: 'Income',
    expenseLegend: 'Expense',
    breakdown: 'Asset mix',
    totalAssets: 'Total assets',
    savingPlans: 'Saving plans',
    totalSavings: 'Total savings',
    emergency: 'Next big expense',
    debtPaydown: 'Loan paydown',
    items: 'Items',
    coverGap: 'Cover gap',
    repayLoan: 'Repay loan',
    askVoice: 'Ask voice',
    planSet: 'Plan set',
    repayLogged: 'Repayment logged',
    actions: 'Actions',
    formula: '= assets − debt',
  },
} as const;

type Lang = 'en' | 'th';

function scoreLabel(score: number, lang: Lang): string {
  if (score >= 85) return L[lang].excellent;
  if (score >= 70) return L[lang].good;
  if (score >= 55) return L[lang].fair;
  return L[lang].watch;
}

function computeFinanceScore(
  data: AssetOverview,
  shortfall: CashShortfallResponse | null,
): number {
  let score = 88;
  const debt = shortfall?.debt_thb ?? 0;
  const liquid = shortfall?.liquid_thb ?? 0;
  const next = shortfall?.next_expense?.amount_thb ?? 0;
  if (data.total_value_thb > 0) {
    const debtRatio = debt / data.total_value_thb;
    score -= Math.min(28, Math.round(debtRatio * 100));
  }
  if (next > 0 && liquid < next) {
    score -= Math.min(20, Math.round(((next - liquid) / next) * 24));
  }
  if ((shortfall?.projected_shortfall_thb ?? 0) > 0) score -= 12;
  if (liquid >= next && next > 0) score += 4;
  return Math.max(42, Math.min(96, score));
}

function monthLabel(ym: string, lang: Lang): string {
  const [, m] = ym.split('-');
  const month = Number(m);
  // A malformed "YYYY-MM" used to give NaN here and an empty label.
  if (!Number.isInteger(month) || month < 1 || month > 12) return ym;
  const idx = month - 1;
  // Short calendar month from the ISO month number.
  const enFull = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const th = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return lang === 'th' ? th[idx] : enFull[idx];
}

function TrendPill({
  up,
  label,
}: {
  up: boolean;
  label: string;
}) {
  return (
    <View style={[styles.trendPill, up ? styles.trendUp : styles.trendDown]}>
      <Text style={[styles.trendText, up ? styles.trendTextUp : styles.trendTextDown]}>
        {up ? '↑' : '↓'} {label}
      </Text>
    </View>
  );
}

function MetricCard({
  label,
  amount,
  deltaPct,
  up,
  compare,
  accent,
}: {
  label: string;
  amount: number;
  deltaPct: string;
  up: boolean;
  compare: string;
  accent: string;
}) {
  return (
    <View style={styles.metricCard}>
      <View style={[styles.metricIcon, { backgroundColor: accent }]}>
        <View style={styles.metricIconDot} />
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Money amount={amount} fit style={styles.metricMoney} />
      <TrendPill up={up} label={deltaPct} />
      <Text style={styles.metricCompare} numberOfLines={1}>
        {compare}
      </Text>
    </View>
  );
}

function FinanceScoreCard({ score, lang }: { score: number; lang: Lang }) {
  const fill = Math.max(0.08, Math.min(1, score / 100));
  return (
    <Card elevated style={styles.financeCard}>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{L[lang].financeScore}</Text>
        <Text style={styles.scorePct}>{score}%</Text>
      </View>
      <Text style={styles.scoreStatus}>{scoreLabel(score, lang)}</Text>
      <View style={styles.scoreTrack}>
        <View style={[styles.scoreFill, { flex: fill }]} />
        <View style={[styles.scoreRest, { flex: Math.max(0.02, 1 - fill) }]} />
      </View>
    </Card>
  );
}

function BalanceHero({
  data,
  shortfall,
  lang,
  tNetWorth,
  tTotal,
}: {
  data: AssetOverview;
  shortfall: CashShortfallResponse | null;
  lang: Lang;
  tNetWorth: string;
  tTotal: string;
}) {
  const liquid = shortfall?.liquid_thb ?? 0;
  const debt = shortfall?.debt_thb ?? 0;
  return (
    <View style={styles.balanceBlock}>
      <Text style={styles.balanceEyebrow}>{L[lang].balance}</Text>
      <Text style={styles.balanceSub}>{L[lang].totalBalance}</Text>
      <Money amount={data.net_worth_thb} fit style={styles.balanceHero} />
      <Text style={styles.balanceHint}>
        {tNetWorth} · {tTotal} {formatThb(data.total_value_thb, lang)} · {L[lang].formula}
      </Text>
      <View style={styles.accountRow}>
        <View style={[styles.accountCard, styles.accountForest]}>
          <Text style={styles.accountLabelOnDark}>{L[lang].liquidCard}</Text>
          <Money amount={liquid} fit style={styles.accountMoneyOnDark} />
          <Text style={styles.accountMetaOnDark}>
            {formatThb(shortfall?.cash_on_hand_thb ?? 0, lang)} +{' '}
            {formatThb(shortfall?.savings_thb ?? 0, lang)}
          </Text>
        </View>
        <View style={[styles.accountCard, styles.accountSage]}>
          <Text style={styles.accountLabelOnDark}>{L[lang].debtCard}</Text>
          <Money amount={debt} fit style={styles.accountMoneyOnDark} />
          <Text style={styles.accountMetaOnDark}>{L[lang].assetsCard}</Text>
          <Money amount={data.total_value_thb} fit style={styles.accountMoneyOnDarkSm} />
        </View>
      </View>
    </View>
  );
}

function CashflowChart({
  rows,
  lang,
}: {
  rows: InsightsResponse['cashflow_6m'];
  lang: Lang;
}) {
  const max = Math.max(
    1,
    ...rows.flatMap((r) => [r.income_thb, r.expenses_thb]),
  );
  const last = rows[rows.length - 1];
  return (
    <Card elevated style={styles.chartCard}>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{L[lang].cashflow}</Text>
        <View style={styles.rangePill}>
          <Text style={styles.rangePillText}>{L[lang].last6m}</Text>
        </View>
      </View>
      {last ? (
        <View style={styles.cashflowHead}>
          <Text style={styles.captionMuted}>{L[lang].totalBalance}</Text>
          <Money amount={last.balance_thb} style={styles.cashflowBalance} />
        </View>
      ) : null}
      <View style={styles.chartArea}>
        {rows.map((r) => {
          const ih = Math.max(4, Math.round((r.income_thb / max) * 96));
          const eh = Math.max(4, Math.round((r.expenses_thb / max) * 96));
          return (
            <View key={r.month} style={styles.chartCol}>
              <View style={styles.chartBars}>
                <View style={[styles.barIncome, { height: ih }]} />
                <View style={[styles.barExpense, { height: eh }]} />
              </View>
              <Text style={styles.chartAxis}>{monthLabel(r.month, lang)}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: FIN.mint }]} />
          <Text style={styles.captionMuted}>{L[lang].incomeLegend}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: FIN.forest }]} />
          <Text style={styles.captionMuted}>{L[lang].expenseLegend}</Text>
        </View>
      </View>
    </Card>
  );
}

function AssetRing({ data, lang }: { data: AssetOverview; lang: Lang }) {
  const rows = data.by_type.filter((b) => b.value_thb > 0);
  const total = data.total_value_thb || 1;
  // Concentric rings — no SVG dependency; thickness mirrors share roughly.
  const rings = rows.slice(0, 4);
  return (
    <Card elevated>
      <Text style={styles.sectionTitle}>{L[lang].breakdown}</Text>
      <View style={styles.ringWrap}>
        <View style={styles.ringStack}>
          {rings.map((b, i) => {
            const size = 148 - i * 28;
            const width = 10 + Math.round((b.value_thb / total) * 8);
            return (
              <View
                key={b.type}
                style={[
                  styles.ring,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    borderWidth: width,
                    borderColor: TYPE_META[b.type]?.color ?? FIN.sage,
                  },
                ]}
              />
            );
          })}
          <View style={styles.ringCenter}>
            <Text style={styles.ringCenterLabel}>{L[lang].totalAssets}</Text>
            <Text style={styles.ringCenterValue}>{formatThbCompactK(data.total_value_thb)}</Text>
          </View>
        </View>
        <View style={styles.ringLegend}>
          {rows.map((b) => {
            const m = TYPE_META[b.type];
            const pct = (b.value_thb / total) * 100;
            return (
              <View key={b.type} style={styles.ringLegendRow}>
                <View style={[styles.dot, { backgroundColor: m?.color ?? colors.border }]} />
                {m ? <AppIcon name={m.icon} size={14} color={m.color} /> : null}
                <Text style={styles.ringLegendLabel}>{m ? m[lang] : b.type}</Text>
                <Text style={styles.ringLegendPct}>{pct < 1 ? '<1' : pct.toFixed(0)}%</Text>
                <Money amount={b.value_thb} style={styles.rowMoney} />
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

function SavingPlans({
  shortfall,
  lang,
}: {
  shortfall: CashShortfallResponse;
  lang: Lang;
}) {
  const next = shortfall.next_expense?.amount_thb ?? 18000;
  const savedTowardNext = Math.min(shortfall.savings_thb, next);
  const nextPct = Math.round((savedTowardNext / Math.max(1, next)) * 100);
  const monthly = Math.max(1, shortfall.suggested_monthly_saving_thb);
  const debtGoal = Math.max(monthly * 3, shortfall.debt_thb > 0 ? Math.round(shortfall.debt_thb / 6) : monthly);
  const debtSaved = Math.min(monthly, debtGoal);
  const debtPct = Math.round((debtSaved / debtGoal) * 100);

  return (
    <Card elevated>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{L[lang].savingPlans}</Text>
      </View>
      <Text style={styles.captionMuted}>{L[lang].totalSavings}</Text>
      <Money amount={shortfall.savings_thb} style={styles.plansTotal} />
      <PlanRow
        label={
          shortfall.next_expense
            ? localize(lang, shortfall.next_expense.label_en, shortfall.next_expense.label_th)
            : L[lang].emergency
        }
        current={savedTowardNext}
        goal={next}
        pct={nextPct}
        barColor={FIN.forest}
        lang={lang}
      />
      <PlanRow
        label={L[lang].debtPaydown}
        current={debtSaved}
        goal={debtGoal}
        pct={debtPct}
        barColor={FIN.sage}
        lang={lang}
      />
    </Card>
  );
}

function PlanRow({
  label,
  current,
  goal,
  pct,
  barColor,
  lang,
}: {
  label: string;
  current: number;
  goal: number;
  pct: number;
  barColor: string;
  lang: Lang;
}) {
  return (
    <View style={styles.planRow}>
      <View style={styles.rowBetween}>
        <Text style={styles.planLabel}>{label}</Text>
        <Text style={styles.planPct}>{pct}%</Text>
      </View>
      <Text style={styles.planAmounts}>
        {formatThb(current, lang)} / {formatThb(goal, lang)}
      </Text>
      <View style={styles.planTrack}>
        <View
          style={[
            styles.planFill,
            { width: `${Math.max(4, Math.min(100, pct))}%`, backgroundColor: barColor },
          ]}
        />
      </View>
    </View>
  );
}

export default function AssetsScreen() {
  const { lang, t } = useLanguage();
  const { farmerId } = useFarmer();
  const { profile } = useOnboarding();
  const a = t.assets;
  const confirmed = (profile?.records ?? []).filter((r) => r.verified);
  const history = profile?.history;

  const [data, setData] = useState<AssetOverview | null>(seedData.assets);
  const [shortfall, setShortfall] = useState<CashShortfallResponse | null>(
    seedData.shortfall,
  );
  const [insights, setInsights] = useState<InsightsResponse | null>(seedData.insights);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [gapCovered, setGapCovered] = useState(false);
  const [repayLogged, setRepayLogged] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [overview, gap, insight] = await Promise.all([
        client.getAssets(farmerId),
        client.getShortfall(farmerId),
        client.getInsights(farmerId).catch(() => seedData.insights),
      ]);
      setData(overview);
      setShortfall(gap);
      setInsights(insight);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setData((prev) => prev ?? seedData.assets);
      setShortfall((prev) => prev ?? seedData.shortfall);
      setInsights((prev) => prev ?? seedData.insights);
    }
  }, [farmerId, t.common.error]);

  useEffect(() => {
    void load();
  }, [load]);
  useRefetchOnChange(load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const score = useMemo(
    () => (data ? computeFinanceScore(data, shortfall) : 0),
    [data, shortfall],
  );

  const cashflow = insights?.cashflow_6m?.length
    ? insights.cashflow_6m
    : seedData.insights.cashflow_6m;

  const periodIncome = useMemo(
    () =>
      history?.total_sales_thb ??
      cashflow.reduce((s, r) => s + r.income_thb, 0),
    [cashflow, history?.total_sales_thb],
  );
  const periodExpense = useMemo(
    () =>
      history?.total_expenses_thb ??
      cashflow.reduce((s, r) => s + r.expenses_thb, 0),
    [cashflow, history?.total_expenses_thb],
  );

  /** MoM % from the last two cashflow months (honest vs hardcoded demo %). */
  const mom = useMemo(() => {
    const a = cashflow[cashflow.length - 1];
    const b = cashflow[cashflow.length - 2];
    const pct = (curr: number, prev: number) => {
      if (!prev || !Number.isFinite(prev)) {
        return { label: '—', up: curr >= prev };
      }
      const d = ((curr - prev) / Math.abs(prev)) * 100;
      return {
        label: `${Math.abs(Math.round(d))}%`,
        up: d >= 0,
      };
    };
    if (!a || !b) {
      return {
        income: { label: '—', up: true },
        expense: { label: '—', up: false },
      };
    }
    return {
      income: pct(a.income_thb, b.income_thb),
      expense: pct(a.expenses_thb, b.expenses_thb),
    };
  }, [cashflow]);

  const onCoverGap = () => {
    const amt = shortfall?.suggested_monthly_saving_thb ?? 4500;
    Alert.alert(
      L[lang].coverGap,
      lang === 'th'
        ? `กันเงินออมเดือนละ ${formatThb(amt, lang)} เพื่อครอบคลุมค่าใช้จ่ายถัดไป`
        : `Set aside ${formatThb(amt, lang)}/mo to cover the next expense`,
      [
        { text: lang === 'th' ? 'ยกเลิก' : 'Cancel', style: 'cancel' },
        {
          text: lang === 'th' ? 'ยืนยัน' : 'Confirm',
          onPress: () => setGapCovered(true),
        },
      ],
    );
  };

  const onRepay = () => {
    const debt = shortfall?.debt_thb ?? 0;
    const installment = Math.max(
      shortfall?.suggested_monthly_saving_thb ?? 4500,
      Math.round(debt / 12) || 2000,
    );
    Alert.alert(
      L[lang].repayLoan,
      lang === 'th'
        ? `บันทึกชำระหนี้ ${formatThb(installment, lang)} (เดโม่)`
        : `Log a ${formatThb(installment, lang)} loan repayment (demo)`,
      [
        { text: lang === 'th' ? 'ยกเลิก' : 'Cancel', style: 'cancel' },
        {
          text: lang === 'th' ? 'ชำระ' : 'Repay',
          onPress: () => setRepayLogged(true),
        },
      ],
    );
  };

  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingState />;

  return (
    <ScreenBackground>
      <ScreenScroll
        contentStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={FIN.forest}
          />
        }>
        <Enter>
          <ScreenTopBar />
          <BrandHeader title={t.assets.title} />
        </Enter>

        <StaggerIn index={0}>
          <FinanceScoreCard score={score} lang={lang} />
        </StaggerIn>

        <StaggerIn index={1}>
          <BalanceHero
            data={data}
            shortfall={shortfall}
            lang={lang}
            tNetWorth={t.assets.netWorth}
            tTotal={t.assets.total}
          />
        </StaggerIn>

        <StaggerIn index={2}>
          <View style={styles.metricGrid}>
            <MetricCard
              label={L[lang].income}
              amount={periodIncome}
              deltaPct={mom.income.label}
              up={mom.income.up}
              compare={L[lang].vsLast}
              accent={FIN.mintSoft}
            />
            <MetricCard
              label={L[lang].expense}
              amount={periodExpense}
              deltaPct={mom.expense.label}
              up={mom.expense.up}
              compare={L[lang].vsLast}
              accent="#FFE8E6"
            />
            <MetricCard
              label={L[lang].savings}
              amount={shortfall?.savings_thb ?? 0}
              deltaPct="—"
              up
              compare={L[lang].vsLast}
              accent={FIN.sageMuted}
            />
            <MetricCard
              label={L[lang].debt}
              amount={shortfall?.debt_thb ?? history?.total_debt_thb ?? 0}
              deltaPct="—"
              up={false}
              compare={L[lang].vsLast}
              accent="#FFF1DB"
            />
          </View>
        </StaggerIn>

        {shortfall ? (
          <StaggerIn index={3}>
            <Card elevated style={styles.actionCard}>
              <Text style={styles.sectionTitle}>{L[lang].actions}</Text>
              <Text style={styles.bodySoft}>
                {localize(lang, shortfall.summary_en, shortfall.summary_th)}
              </Text>
              <View style={styles.actionFacts}>
                <View style={styles.actionFact}>
                  <Text style={styles.captionMuted}>{a.liquid}</Text>
                  <Money amount={shortfall.liquid_thb} style={styles.rowMoney} />
                </View>
                {shortfall.next_expense ? (
                  <View style={styles.actionFact}>
                    <Text style={styles.captionMuted}>
                      {a.nextExpense}:{' '}
                      {localize(
                        lang,
                        shortfall.next_expense.label_en,
                        shortfall.next_expense.label_th,
                      )}
                    </Text>
                    <Money
                      amount={shortfall.next_expense.amount_thb}
                      style={styles.rowMoney}
                    />
                  </View>
                ) : null}
                {shortfall.projected_shortfall_thb > 0 ? (
                  <View style={styles.actionFact}>
                    <Text style={styles.captionMuted}>{a.projectedGap}</Text>
                    <Money
                      amount={shortfall.projected_shortfall_thb}
                      style={styles.rowMoney}
                    />
                  </View>
                ) : null}
                <View style={styles.actionFact}>
                  <Text style={styles.captionMuted}>{a.saveMonthly}</Text>
                  <Money
                    amount={shortfall.suggested_monthly_saving_thb}
                    style={styles.rowMoney}
                  />
                </View>
              </View>
              <View style={styles.actionBtns}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onCoverGap}
                  style={({ pressed }) => [
                    styles.btnPrimary,
                    gapCovered && styles.btnDone,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.btnPrimaryText}>
                    {gapCovered ? L[lang].planSet : L[lang].coverGap}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={onRepay}
                  style={({ pressed }) => [
                    styles.btnSecondary,
                    repayLogged && styles.btnDoneOutline,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.btnSecondaryText}>
                    {repayLogged ? L[lang].repayLogged : L[lang].repayLoan}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/voice')}
                style={({ pressed }) => [styles.btnGhost, pressed && styles.pressed]}>
                <Text style={styles.btnGhostText}>{L[lang].askVoice}</Text>
              </Pressable>
              <Text style={styles.captionMuted}>
                {localize(lang, shortfall.source_note_en, shortfall.source_note_th)}
              </Text>
            </Card>
          </StaggerIn>
        ) : null}

        <StaggerIn index={4}>
          <CashflowChart rows={cashflow} lang={lang} />
        </StaggerIn>

        <StaggerIn index={5}>
          <AssetRing data={data} lang={lang} />
        </StaggerIn>

        {shortfall ? (
          <StaggerIn index={6}>
            <SavingPlans shortfall={shortfall} lang={lang} />
          </StaggerIn>
        ) : null}

        {profile?.recordsConfirmed ? (
          <StaggerIn index={7}>
            <Card elevated>
              <Text style={styles.sectionTitle}>{a.statementTitle}</Text>
              <Text style={styles.captionMuted}>{a.unverifiedNote}</Text>
              <View style={styles.itemRow}>
                <Text style={[styles.body, { flex: 1 }]}>{a.sales}</Text>
                <Money amount={history?.total_sales_thb ?? 0} style={styles.rowMoney} />
              </View>
              <View style={styles.itemRow}>
                <Text style={[styles.body, { flex: 1 }]}>{a.expenses}</Text>
                <Money
                  amount={history?.total_expenses_thb ?? 0}
                  style={styles.rowMoney}
                />
              </View>
              <View style={styles.itemRow}>
                <Text style={[styles.body, { flex: 1 }]}>{a.loans}</Text>
                <Money amount={history?.total_debt_thb ?? 0} style={styles.rowMoney} />
              </View>
            </Card>
            <Card elevated>
              <Text style={styles.sectionTitle}>{a.recordsTitle}</Text>
              {!confirmed.length ? (
                <Text style={styles.body}>{a.recordsEmpty}</Text>
              ) : (
                confirmed.map((r) => (
                  <View key={r.id} style={styles.itemRow}>
                    <Text style={[styles.body, { flex: 1 }]}>
                      {t.onboarding.recordKinds[r.kind]}
                      {r.date ? ` · ${r.date}` : ''}
                      {r.crop ? ` · ${r.crop}` : ''}
                    </Text>
                    <Money
                      amount={
                        r.amount_thb ??
                        r.debt_thb ??
                        (r.quantity_kg != null && r.price_thb_per_kg != null
                          ? Math.round(r.quantity_kg * r.price_thb_per_kg)
                          : 0)
                      }
                      style={styles.rowMoney}
                    />
                  </View>
                ))
              )}
            </Card>
          </StaggerIn>
        ) : null}

        <StaggerIn index={8}>
          <Card elevated>
            <Text style={styles.sectionTitle}>{L[lang].items}</Text>
            <Text style={styles.captionMuted}>{a.seedAssetsNote}</Text>
            {data.items.map((i) => {
              const mono = itemMono(i);
              return (
                <View key={i.id} style={styles.itemRow}>
                  <Monogram label={mono.label} color={mono.color} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{assetDisplayName(i, lang)}</Text>
                    {assetDisplayNote(i, lang) ? (
                      <Text style={styles.captionMuted}>{assetDisplayNote(i, lang)}</Text>
                    ) : null}
                  </View>
                  <Money amount={i.value_thb} style={styles.rowMoney} />
                </View>
              );
            })}
          </Card>
        </StaggerIn>
      </ScreenScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    backgroundColor: 'transparent',
  },
  captionMuted: {
    ...typography.caption,
    color: FIN.muted,
  },
  body: { ...typography.body, color: FIN.ink },
  bodySoft: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 21,
    color: FIN.softInk,
  },
  sectionTitle: {
    ...typography.subtitle,
    letterSpacing: -0.4,
    color: FIN.ink,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  financeCard: {
    backgroundColor: FIN.card,
    borderRadius: 28,
    borderColor: 'rgba(27, 67, 50, 0.08)',
  },
  scorePct: {
    fontFamily: fonts.money,
    fontSize: 28,
    lineHeight: 34,
    color: FIN.forest,
    letterSpacing: 0.2,
  },
  scoreStatus: {
    fontFamily: fonts.sansSemi,
    fontSize: 20,
    lineHeight: 26,
    color: FIN.ink,
    marginTop: -4,
  },
  scoreTrack: {
    flexDirection: 'row',
    height: 14,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: FIN.track,
  },
  scoreFill: {
    backgroundColor: FIN.forest,
    borderRadius: radius.pill,
  },
  scoreRest: {
    backgroundColor: FIN.mint,
    borderRadius: radius.pill,
  },
  balanceBlock: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  balanceEyebrow: {
    fontFamily: fonts.sansSemi,
    fontSize: 15,
    color: FIN.softInk,
  },
  balanceSub: {
    ...typography.caption,
    color: FIN.muted,
  },
  balanceHero: {
    fontFamily: fonts.money,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: 0.2,
    color: FIN.forest,
    marginTop: 2,
  },
  balanceHint: {
    ...typography.footnote,
    color: FIN.muted,
    marginBottom: spacing.sm,
  },
  accountRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  accountCard: {
    flex: 1,
    minHeight: 112,
    borderRadius: 24,
    ...continuous,
    padding: spacing.md,
    gap: 4,
    ...shadows.soft,
  },
  accountForest: {
    backgroundColor: FIN.forest,
  },
  accountSage: {
    backgroundColor: '#2D6A4F',
  },
  accountLabelOnDark: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontFamily: fonts.sansMedium,
  },
  accountMoneyOnDark: {
    color: colors.textOnPrimary,
    fontFamily: fonts.money,
    fontSize: 22,
    lineHeight: 28,
  },
  accountMoneyOnDarkSm: {
    color: colors.textOnPrimary,
    fontFamily: fonts.money,
    fontSize: 16,
    lineHeight: 20,
  },
  accountMetaOnDark: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    fontFamily: fonts.sans,
    marginTop: 2,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 148,
    backgroundColor: FIN.card,
    borderRadius: 24,
    ...continuous,
    padding: spacing.md,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(27, 67, 50, 0.08)',
    ...shadows.soft,
  },
  metricIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    ...continuous,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricIconDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: FIN.forest,
    opacity: 0.55,
  },
  metricLabel: {
    ...typography.caption,
    color: FIN.muted,
  },
  metricMoney: {
    fontFamily: fonts.money,
    fontSize: 20,
    lineHeight: 24,
    color: FIN.forest,
  },
  metricCompare: {
    fontSize: 11,
    lineHeight: 14,
    color: FIN.muted,
    fontFamily: fonts.sans,
  },
  trendPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  trendUp: { backgroundColor: FIN.mintSoft },
  trendDown: { backgroundColor: '#FFE5E3' },
  trendText: { fontSize: 11, fontFamily: fonts.sansSemi },
  trendTextUp: { color: FIN.forest },
  trendTextDown: { color: colors.danger },
  chartCard: {
    borderRadius: 28,
  },
  rangePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: FIN.track,
  },
  rangePillText: {
    fontSize: 12,
    fontFamily: fonts.sansMedium,
    color: FIN.softInk,
  },
  cashflowHead: { gap: 2 },
  cashflowBalance: {
    fontFamily: fonts.money,
    fontSize: 24,
    color: FIN.forest,
  },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 120,
    gap: 4,
    paddingTop: spacing.sm,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 100,
  },
  barIncome: {
    width: 8,
    borderRadius: 4,
    backgroundColor: FIN.mint,
  },
  barExpense: {
    width: 8,
    borderRadius: 4,
    backgroundColor: FIN.forest,
  },
  chartAxis: {
    fontSize: 10,
    color: FIN.muted,
    fontFamily: fonts.sans,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  ringWrap: { gap: spacing.md },
  ringStack: {
    alignSelf: 'center',
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    backgroundColor: 'transparent',
  },
  ringCenter: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm,
  },
  ringCenterLabel: {
    fontSize: 11,
    color: FIN.muted,
    fontFamily: fonts.sans,
    textAlign: 'center',
  },
  ringCenterValue: {
    fontFamily: fonts.money,
    fontSize: 18,
    color: FIN.forest,
  },
  ringLegend: { gap: 8 },
  ringLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ringLegendLabel: {
    ...typography.body,
    fontSize: 15,
    flex: 1,
    color: FIN.ink,
  },
  ringLegendPct: {
    ...typography.caption,
    color: FIN.muted,
    minWidth: 36,
    textAlign: 'right',
  },
  plansTotal: {
    fontFamily: fonts.money,
    fontSize: 26,
    color: FIN.forest,
    marginBottom: spacing.xs,
  },
  planRow: { gap: 4 },
  planLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 15,
    color: FIN.ink,
    flex: 1,
  },
  planPct: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: FIN.forest,
  },
  planAmounts: {
    fontSize: 12,
    color: FIN.muted,
    fontFamily: fonts.sans,
  },
  planTrack: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: FIN.track,
    overflow: 'hidden',
  },
  planFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  actionCard: {
    borderRadius: 28,
    borderColor: 'rgba(27, 67, 50, 0.1)',
  },
  actionFacts: { gap: 2 },
  actionFact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  actionBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btnPrimary: {
    flex: 1,
    minHeight: touchTarget,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: FIN.forest,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  btnSecondary: {
    flex: 1,
    minHeight: touchTarget,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: FIN.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  btnGhost: {
    minHeight: touchTarget,
    borderRadius: radius.pill,
    ...continuous,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(27, 67, 50, 0.22)',
  },
  btnDone: { backgroundColor: '#2D6A4F' },
  btnDoneOutline: { backgroundColor: FIN.track },
  btnPrimaryText: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  btnSecondaryText: {
    color: FIN.forest,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  btnGhostText: {
    color: FIN.forest,
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  pressed: { opacity: 0.86 },
  rowMoney: { fontSize: 15, color: FIN.ink, fontFamily: fonts.money },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  itemName: {
    ...typography.body,
    fontFamily: fonts.sansSemi,
    fontSize: 16,
    color: FIN.ink,
  },
});

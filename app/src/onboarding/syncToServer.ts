/**
 * Onboarding → server sync (write endpoints from PR #68).
 *
 * `buildServerSync()` is a pure mapping from what onboarding collected to the
 * request bodies the API accepts; `runServerSync()` sends them. The sync runs
 * after the local save and never blocks finishing onboarding:
 * `syncOnboardingToServer()` swallows every error, keeps the local data, sets
 * a small notice on failure and bumps the data version when it is done.
 *
 * Mapping (own farm):
 * - always `POST /reset` first, so the server starts from the clean Somchai seed;
 * - summary PATCH: name / province when the farmer typed them, `debt_thb` from
 *   confirmed loan records (sum of debt_thb, else amount_thb);
 * - plots: one per parcel with an area > 0 — crop via `toApiCrop`, the parcel's
 *   own planted date when valid, otherwise DEFAULT planted date (below), and
 *   condition "average". Seed plots are deleted so the farm is not double-counted;
 * - confirmed records only (unverified extracts are never treated as fact):
 *     sale        → income transaction "crop_sale" (amount, else qty × price)
 *     expense     → expense transaction (category guessed from notes), or an
 *                   upcoming bill when its date is after "today"
 *     loan        → counts toward debt_thb; a monthly / yearly repayment in its
 *                   terms ("฿2,500 / month") → recurring "loan_repayment" expense
 *     buyer_offer → skipped (FairPrice's offer analyser handles offers)
 *   records without a usable amount are skipped. The history roll-up is derived
 *   from the same records, so it only feeds debt_thb (no double counting).
 *
 * Somchai demo path (nothing changed from the demo fixture): reset only.
 *
 * Default planted date when a parcel has none: annual crops 60 days before the
 * demo "today" (mid-season, so Harvest shows a near-term forecast); rubber and
 * oil palm 10 years before (mature, producing trees). The demo "today" matches
 * the harvest service: EXPO_PUBLIC_DEMO_TODAY, default 2025-11-28.
 */
import { ApiError, client } from '../api/client';
import { isValidIsoDate, shiftIsoDate } from '../components/form/dates';
import { containsThai } from '../i18n';
import { bumpDataVersion } from '../state/dataVersion';
import { setSyncNotice } from '../state/syncNotice';
import type {
  Plot,
  PlotCropKey,
  PlotInput,
  SummaryPatch,
  TransactionInput,
  UpcomingExpenseInput,
} from '../types';
import { cloneDemoParcels, cloneDemoRecords, DEMO_FARM } from './demoFarm';
import {
  rollHistory,
  toApiCrop,
  type ExtractedRecord,
  type OnboardingParcel,
} from './storage';

export const DEMO_TODAY = process.env.EXPO_PUBLIC_DEMO_TODAY ?? '2025-11-28';

const PERENNIALS: readonly PlotCropKey[] = ['rubber', 'oil_palm'];
const ANNUAL_DEFAULT_DAYS_BEFORE = 60;
const PERENNIAL_DEFAULT_YEARS_BEFORE = 10;

export type SyncInput = {
  /** What the farmer typed (may be empty — onboarding has no name step yet). */
  displayName: string;
  province: string;
  parcels: OnboardingParcel[];
  records: ExtractedRecord[];
  recordsConfirmed: boolean;
};

export type ServerSyncPlan =
  | { mode: 'demo' }
  | {
      mode: 'own';
      summary: SummaryPatch | null;
      plots: PlotInput[];
      transactions: TransactionInput[];
      expenses: UpcomingExpenseInput[];
      /** Delete seed plots so the farmer's parcels replace Somchai's. */
      replaceSeedPlots: boolean;
      /** Parcels / records that could not be mapped. */
      skipped: number;
    };

// --- small pure helpers ----------------------------------------------------

const isIsoDate = isValidIsoDate;

export function defaultPlantedOn(crop: PlotCropKey, today: string): string {
  return PERENNIALS.includes(crop)
    ? shiftIsoDate(today, 0, -PERENNIAL_DEFAULT_YEARS_BEFORE)
    : shiftIsoDate(today, -ANNUAL_DEFAULT_DAYS_BEFORE);
}

function recordText(r: ExtractedRecord): string {
  return [r.notes, r.counterparty].filter(Boolean).join(' ').toLowerCase();
}

const CATEGORY_RULES: [RegExp, string][] = [
  [/fertili[sz]|ปุ๋ย/, 'fertiliser'],
  [/pesticide|herbicide|spray|ยาฆ่า|ยากำจัด/, 'pesticide'],
  [/seed|เมล็ด|พันธุ์/, 'seeds'],
  [/fuel|diesel|petrol|gasoline|น้ำมันเชื้อเพลิง|ดีเซล|เบนซิน/, 'fuel'],
  [/labou?r|wage|ค่าแรง|ค่าจ้าง/, 'labour'],
  [/repair|ซ่อม/, 'equipment_repair'],
  [/loan|repay|baac|ธ\.ก\.ส|ผ่อน|เงินกู้/, 'loan_repayment'],
  [/food|household|school|อาหาร|ค่าเทอม|ค่าน้ำ|ค่าไฟ/, 'household'],
];

export function guessExpenseCategory(r: ExtractedRecord): string {
  const text = recordText(r);
  for (const [re, cat] of CATEGORY_RULES) {
    if (re.test(text)) return cat;
  }
  return 'other';
}

function positiveInt(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const v = Math.round(n);
  return v > 0 ? v : null;
}

function saleAmount(r: ExtractedRecord): number | null {
  const direct = positiveInt(r.amount_thb);
  if (direct) return direct;
  if (r.quantity_kg != null && r.price_thb_per_kg != null) {
    return positiveInt(r.quantity_kg * r.price_thb_per_kg);
  }
  return null;
}

/** "฿2,500 / month" → { amount: 2500, recurring: 'monthly' }. */
export function parseRepayment(
  terms: string | null | undefined,
): { amount: number; recurring: 'monthly' | 'yearly' } | null {
  if (!terms) return null;
  const m = terms.match(/([\d][\d,]*(?:\.\d+)?)\s*(?:฿|บาท|thb)?\s*(?:\/|per|ต่อ)\s*(month|mo|เดือน|year|yr|ปี)/i);
  if (!m) return null;
  const amount = positiveInt(Number(m[1].replace(/,/g, '')));
  if (!amount) return null;
  const unit = m[2].toLowerCase();
  return { amount, recurring: unit === 'year' || unit === 'yr' || unit === 'ปี' ? 'yearly' : 'monthly' };
}

function billLabel(r: ExtractedRecord): { label: string; label_en?: string } {
  const label = (r.notes || r.counterparty || '').trim() || 'Expense';
  return containsThai(label) ? { label } : { label, label_en: label };
}

// --- demo detection ----------------------------------------------------------

function sameNum(a: number | null | undefined, b: number | null | undefined): boolean {
  return (a ?? null) === (b ?? null);
}

/** True when the farmer kept the Somchai demo fixture unchanged. */
export function isSomchaiDemo(input: SyncInput): boolean {
  const name = input.displayName.trim();
  const province = input.province.trim();
  if (name && name !== DEMO_FARM.displayName && name !== DEMO_FARM.displayNameTh) return false;
  if (province && province !== DEMO_FARM.province) return false;

  const demoParcels = cloneDemoParcels();
  if (input.parcels.length !== demoParcels.length) return false;
  for (const p of input.parcels) {
    const d = demoParcels.find((x) => x.id === p.id);
    if (!d || d.crop !== p.crop || !sameNum(d.area_rai, p.area_rai)) return false;
    if ((d.planted_on ?? null) !== (p.planted_on ?? null)) return false;
  }

  const demoRecords = cloneDemoRecords();
  if (input.records.length !== demoRecords.length) return false;
  for (const r of input.records) {
    const d = demoRecords.find((x) => x.id === r.id);
    if (!d || d.kind !== r.kind || (d.date ?? null) !== (r.date ?? null)) return false;
    if (!sameNum(d.amount_thb, r.amount_thb) || !sameNum(d.debt_thb, r.debt_thb)) return false;
    if (!sameNum(d.quantity_kg, r.quantity_kg) || !sameNum(d.price_thb_per_kg, r.price_thb_per_kg)) {
      return false;
    }
    if ((d.crop ?? null) !== (r.crop ?? null)) return false;
  }
  return true;
}

// --- the mapping -------------------------------------------------------------

export function buildServerSync(
  input: SyncInput,
  opts: { today?: string } = {},
): ServerSyncPlan {
  if (isSomchaiDemo(input)) return { mode: 'demo' };
  const today = isIsoDate(opts.today) ? opts.today : DEMO_TODAY;
  let skipped = 0;

  // Plots — one per parcel with a real area.
  const plots: PlotInput[] = [];
  for (const p of input.parcels) {
    const area = p.area_rai;
    if (area == null || !Number.isFinite(area) || area <= 0) {
      skipped += 1;
      continue;
    }
    const crop = toApiCrop(p.crop);
    plots.push({
      crop,
      area_rai: area,
      planted_on: isIsoDate(p.planted_on) ? p.planted_on : defaultPlantedOn(crop, today),
      condition: 'average',
    });
  }

  // Records — confirmed only.
  const transactions: TransactionInput[] = [];
  const expenses: UpcomingExpenseInput[] = [];
  const confirmed = input.recordsConfirmed ? input.records.filter((r) => r.verified) : [];
  skipped += input.records.length - confirmed.length;

  for (const r of confirmed) {
    const date = isIsoDate(r.date) ? r.date : today;
    if (r.kind === 'sale') {
      const amount = saleAmount(r);
      if (!amount) {
        skipped += 1;
        continue;
      }
      transactions.push({ date, kind: 'income', category: 'crop_sale', amount_thb: amount, recurring: 'none' });
    } else if (r.kind === 'expense') {
      const amount = positiveInt(r.amount_thb);
      if (!amount) {
        skipped += 1;
        continue;
      }
      if (date > today) {
        expenses.push({ due_date: date, amount_thb: amount, ...billLabel(r) });
      } else {
        transactions.push({
          date,
          kind: 'expense',
          category: guessExpenseCategory(r),
          amount_thb: amount,
          recurring: 'none',
        });
      }
    } else if (r.kind === 'loan') {
      const repay = parseRepayment(r.repayment_terms);
      if (repay) {
        transactions.push({
          date,
          kind: 'expense',
          category: 'loan_repayment',
          amount_thb: repay.amount,
          recurring: repay.recurring,
        });
      }
    } else {
      skipped += 1; // buyer_offer
    }
  }

  // Summary — only what onboarding actually collected.
  const summary: SummaryPatch = {};
  const name = input.displayName.trim();
  if (name) {
    summary.name = name;
    if (!containsThai(name)) summary.name_en = name;
  }
  const province = input.province.trim();
  if (province) summary.province = province;
  const history = rollHistory(confirmed);
  if (history.loan_count > 0 && history.total_debt_thb > 0) {
    summary.debt_thb = history.total_debt_thb;
  }

  return {
    mode: 'own',
    summary: Object.keys(summary).length ? summary : null,
    plots,
    transactions,
    expenses,
    replaceSeedPlots: plots.length > 0,
    skipped,
  };
}

// --- the runner --------------------------------------------------------------

type SyncApi = Pick<
  typeof client,
  | 'resetDemoData'
  | 'updateSummary'
  | 'listPlots'
  | 'deletePlot'
  | 'addPlot'
  | 'addTransaction'
  | 'addExpense'
>;

export type SyncResult = { ok: boolean; failed: number };

export async function runServerSync(
  plan: ServerSyncPlan,
  farmerId: string,
  api: SyncApi = client,
): Promise<SyncResult> {
  await api.resetDemoData(farmerId);
  if (plan.mode === 'demo') return { ok: true, failed: 0 };

  const jobs: Promise<unknown>[] = [];
  if (plan.replaceSeedPlots) {
    const existing: Plot[] = await api.listPlots(farmerId);
    jobs.push(
      ...existing.filter((p) => p.source === 'seed').map((p) => api.deletePlot(p.id, farmerId)),
    );
  }
  if (plan.summary) jobs.push(api.updateSummary(plan.summary, farmerId));
  jobs.push(...plan.plots.map((p) => api.addPlot(p, farmerId)));
  jobs.push(...plan.transactions.map((t) => api.addTransaction(t, farmerId)));
  jobs.push(...plan.expenses.map((e) => api.addExpense(e, farmerId)));

  const settled = await Promise.allSettled(jobs);
  const failed = settled.filter((s) => s.status === 'rejected').length;
  return { ok: failed === 0, failed };
}

/**
 * Fire-and-forget entry point used after the local onboarding save.
 * Never throws; local data is always kept.
 */
export async function syncOnboardingToServer(input: SyncInput, farmerId: string): Promise<void> {
  if (client.useMocks) return;
  try {
    const result = await runServerSync(buildServerSync(input), farmerId);
    setSyncNotice(result.ok ? null : 'partial');
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 0) setSyncNotice('failed');
  } finally {
    bumpDataVersion();
  }
}

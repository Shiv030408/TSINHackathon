/**
 * Local onboarding prefs — satellite photo + parcel boxes + confirmed records.
 * API farmer id stays demo-somchai until a multi-farmer backend exists.
 *
 * Clear COMPLETED_KEY (or PROFILE_KEY) to re-test the flow.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '../i18n';

export const ONBOARDING_COMPLETED_KEY = '@harvestlens/onboarding_completed';
export const ONBOARDING_PROFILE_KEY = '@harvestlens/onboarding_profile';

export const DEMO_FARMER_ID = 'demo-somchai';

/** Parcel crop labels — includes beans/other for onboarding; FairPrice maps to contract crops. */
export type PlotCrop =
  | 'jasmine_rice'
  | 'cassava'
  | 'sugarcane'
  | 'maize'
  | 'pineapple'
  | 'rubber'
  | 'oil_palm'
  | 'beans'
  | 'other';

/** Normalized 0–1 box on the satellite image (top-left origin). */
export type ParcelBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type OnboardingParcel = {
  id: string;
  crop: PlotCrop;
  /** Optional area estimate in rai (farmer-entered; not invented). */
  area_rai: number | null;
  planted_on: string | null;
  harvest_on: string | null;
  qty_kg: number | null;
  /** Costs the farmer entered — never invented. */
  costs_thb: number | null;
  /** Income the farmer entered or from confirmed sale — never invented. */
  income_thb: number | null;
  box: ParcelBox;
  label?: string;
};

/** @deprecated alias — kept for FairPrice helpers that still say "plot". */
export type OnboardingPlot = OnboardingParcel;

export type RecordKind = 'sale' | 'buyer_offer' | 'expense' | 'loan';

export type ExtractedRecord = {
  id: string;
  kind: RecordKind;
  date?: string | null;
  crop?: string | null;
  quantity_kg?: number | null;
  price_thb_per_kg?: number | null;
  amount_thb?: number | null;
  counterparty?: string | null;
  repayment_terms?: string | null;
  debt_thb?: number | null;
  notes?: string | null;
  /** false until farmer confirms — never treat as fact. */
  verified: boolean;
  source_image?: string | null;
};

export type FinancialHistory = {
  total_sales_thb: number;
  total_expenses_thb: number;
  total_debt_thb: number;
  sale_count: number;
  expense_count: number;
  loan_count: number;
  offer_count: number;
};

export type OnboardingProfile = {
  farmerId: string;
  displayName: string;
  displayNameTh: string;
  province: string;
  lang: Lang;
  satelliteUri: string | null;
  parcels: OnboardingParcel[];
  recordImageUris: string[];
  records: ExtractedRecord[];
  history: FinancialHistory;
  /** True only after farmer confirmed extracted records (or skipped with none). */
  recordsConfirmed: boolean;
  completedAt: string;
  /** Schema bump — ignore legacy v1/v2 demo/find profiles. */
  version: 3;
};

export type Draft = {
  displayName: string;
  province: string;
  satelliteUri: string | null;
  parcels: OnboardingParcel[];
  recordImageUris: string[];
  records: ExtractedRecord[];
  history: FinancialHistory;
  recordsConfirmed: boolean;
};

export const emptyHistory = (): FinancialHistory => ({
  total_sales_thb: 0,
  total_expenses_thb: 0,
  total_debt_thb: 0,
  sale_count: 0,
  expense_count: 0,
  loan_count: 0,
  offer_count: 0,
});

export const emptyDraft = (): Draft => ({
  displayName: '',
  province: '',
  satelliteUri: null,
  parcels: [],
  recordImageUris: [],
  records: [],
  history: emptyHistory(),
  recordsConfirmed: false,
});

export function newParcel(partial?: Partial<OnboardingParcel>): OnboardingParcel {
  return {
    id: `parcel-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
    crop: 'jasmine_rice',
    area_rai: null,
    planted_on: null,
    harvest_on: null,
    qty_kg: null,
    costs_thb: null,
    income_thb: null,
    box: { x: 0.2, y: 0.2, width: 0.35, height: 0.25 },
    ...partial,
  };
}

export async function loadOnboardingCompleted(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
    return value === '1';
  } catch {
    return false;
  }
}

export async function loadOnboardingProfile(): Promise<OnboardingProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(ONBOARDING_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingProfile> & {
      mode?: unknown;
      plots?: unknown;
      version?: number;
    };
    // Ignore legacy v1/v2 Welcome→demo/find shapes.
    if (parsed.version !== 3 || !Array.isArray(parsed.parcels)) {
      return null;
    }
    return parsed as OnboardingProfile;
  } catch {
    return null;
  }
}

export async function saveOnboardingComplete(
  profile: Omit<OnboardingProfile, 'completedAt' | 'version'>,
): Promise<OnboardingProfile> {
  const full: OnboardingProfile = {
    ...profile,
    version: 3,
    completedAt: new Date().toISOString().slice(0, 10),
  };
  await AsyncStorage.setItem(ONBOARDING_PROFILE_KEY, JSON.stringify(full));
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, '1');
  return full;
}

/** Clear completion so Welcome shows again; keeps profile for edit if present. */
export async function clearOnboardingCompleted(): Promise<void> {
  await AsyncStorage.removeItem(ONBOARDING_COMPLETED_KEY);
}

/** Dev/re-test helper — clear completion + profile. */
export async function clearOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([ONBOARDING_COMPLETED_KEY, ONBOARDING_PROFILE_KEY]);
}

export function totalRai(parcels: OnboardingParcel[]): number {
  return parcels.reduce(
    (sum, p) => sum + (p.area_rai != null && Number.isFinite(p.area_rai) ? p.area_rai : 0),
    0,
  );
}

export function rollHistory(records: ExtractedRecord[]): FinancialHistory {
  const h = emptyHistory();
  for (const r of records) {
    if (r.kind === 'sale') {
      h.sale_count += 1;
      if (r.amount_thb != null) h.total_sales_thb += Math.round(r.amount_thb);
      else if (r.quantity_kg != null && r.price_thb_per_kg != null) {
        h.total_sales_thb += Math.round(r.quantity_kg * r.price_thb_per_kg);
      }
    } else if (r.kind === 'expense') {
      h.expense_count += 1;
      if (r.amount_thb != null) h.total_expenses_thb += Math.round(r.amount_thb);
    } else if (r.kind === 'loan') {
      h.loan_count += 1;
      if (r.debt_thb != null) h.total_debt_thb += Math.round(r.debt_thb);
      else if (r.amount_thb != null) h.total_debt_thb += Math.round(r.amount_thb);
    } else if (r.kind === 'buyer_offer') {
      h.offer_count += 1;
    }
  }
  return h;
}

/** Map onboarding crop → FairPrice / harvest contract crop when possible. */
export type ApiCrop = Exclude<PlotCrop, 'beans' | 'other'>;

export function toApiCrop(crop: PlotCrop): ApiCrop {
  if (crop === 'beans' || crop === 'other') return 'jasmine_rice';
  return crop;
}

/** Crops FairPrice can analyse (matches tab CROPS + NABC/FAOSTAT). */
const FAIRPRICE_CROPS = [
  'jasmine_rice',
  'cassava',
  'maize',
  'sugarcane',
  'rubber',
  'oil_palm',
  'pineapple',
] as const;

type FairPriceCrop = (typeof FAIRPRICE_CROPS)[number];

export function primaryFairPriceDefaults(parcels: OnboardingParcel[]): {
  crop: FairPriceCrop;
  quantity_kg: number;
} | null {
  const first = parcels.find((p) =>
    (FAIRPRICE_CROPS as readonly string[]).includes(p.crop),
  );
  if (!first) {
    // beans/other → rice so analyse still has a seeded crop
    const fallback = parcels.find((p) => p.crop === 'beans' || p.crop === 'other');
    if (!fallback) return null;
    return {
      crop: 'jasmine_rice',
      quantity_kg: fallback.qty_kg && fallback.qty_kg > 0 ? fallback.qty_kg : 6000,
    };
  }
  return {
    crop: first.crop as FairPriceCrop,
    quantity_kg: first.qty_kg && first.qty_kg > 0 ? first.qty_kg : 6000,
  };
}

/** Expected harvest/income totals from farmer-entered parcel fields only. */
export function parcelTotals(parcels: OnboardingParcel[]): {
  fields: number;
  area_rai: number;
  qty_kg: number;
  income_thb: number;
  costs_thb: number;
  profit_thb: number | null;
} {
  let area = 0;
  let qty = 0;
  let income = 0;
  let costs = 0;
  let hasIncome = false;
  let hasCosts = false;
  for (const p of parcels) {
    if (p.area_rai != null) area += p.area_rai;
    if (p.qty_kg != null) qty += p.qty_kg;
    if (p.income_thb != null) {
      income += p.income_thb;
      hasIncome = true;
    }
    if (p.costs_thb != null) {
      costs += p.costs_thb;
      hasCosts = true;
    }
  }
  return {
    fields: parcels.length,
    area_rai: area,
    qty_kg: qty,
    income_thb: income,
    costs_thb: costs,
    profit_thb: hasIncome || hasCosts ? income - costs : null,
  };
}

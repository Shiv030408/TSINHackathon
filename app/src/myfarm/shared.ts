/** Shared helpers for the My Farm screen (crop meta, formatting, errors). */
import { ApiError, MOCK_WRITE_ERROR } from '../api/client';
import type { Lang, Strings } from '../i18n';
import { humanizeKey, colors } from '../theme';
import type { PlotCropKey } from '../types';

/** Crop picker order — every crop the harvest service forecasts. */
export const PLOT_CROPS: PlotCropKey[] = [
  'jasmine_rice',
  'cassava',
  'sugarcane',
  'maize',
  'pineapple',
  'rubber',
  'oil_palm',
];

/** Monogram + tint per crop (same palette as the Harvest tab cards). */
export const CROP_META: Record<PlotCropKey, { mono: string; color: string }> = {
  jasmine_rice: { mono: 'JR', color: colors.accent },
  cassava: { mono: 'CS', color: colors.assetLivestock },
  sugarcane: { mono: 'SC', color: colors.primaryMid },
  maize: { mono: 'MZ', color: colors.accentDeep },
  pineapple: { mono: 'PA', color: colors.assetCrop },
  rubber: { mono: 'RB', color: colors.assetEquipment },
  oil_palm: { mono: 'OP', color: colors.assetLand },
};

export function cropMeta(crop: string): { mono: string; color: string } {
  return CROP_META[crop as PlotCropKey] ?? { mono: crop.slice(0, 2), color: colors.primary };
}

export const INCOME_CATEGORIES = ['crop_sale', 'off_farm', 'other'] as const;
export const EXPENSE_CATEGORIES = [
  'fertiliser',
  'seeds',
  'fuel',
  'labour',
  'pesticide',
  'household',
  'loan_repayment',
  'equipment_repair',
  'other',
] as const;

type CategoryKey = keyof Strings['myFarm']['categories'];

function knownCategory(category: string, t: Strings): string | undefined {
  return Object.prototype.hasOwnProperty.call(t.myFarm.categories, category)
    ? t.myFarm.categories[category as CategoryKey]
    : undefined;
}

export function categoryLabel(category: string, t: Strings): string {
  return knownCategory(category, t) ?? humanizeKey(category);
}

/** Text shown in the category input: the label for known keys, raw text otherwise. */
export function categoryInputValue(category: string, t: Strings): string {
  return knownCategory(category, t) ?? category;
}

/** Typed text → category: a known label maps back to its key; else trimmed free text. */
export function normalizeCategory(text: string, t: Strings): string {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  for (const [key, label] of Object.entries(t.myFarm.categories)) {
    if (key === trimmed || label.toLowerCase() === lower) return key;
  }
  return trimmed;
}

/** 2025-12-01 → "1 Dec 2025" / "1 ธ.ค. 2568". */
export function formatDay(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

/** Whole baht from user text ("12,500" → 12500); null when not a number. */
export function parseWholeNumber(text: string): number | null {
  const cleaned = text.replace(/[,\s฿]/g, '');
  if (!cleaned || !/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Decimal from user text ("7.5" → 7.5); null when not a number. */
export function parseDecimal(text: string): number | null {
  const cleaned = text.replace(/[,\s]/g, '');
  if (!cleaned || !/^\d*\.?\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Map any write error to short, localized copy. */
export function friendlyError(e: unknown, t: Strings): string {
  const errs = t.myFarm.errors;
  if (e instanceof ApiError) {
    if (e.message === MOCK_WRITE_ERROR) return errs.mock;
    if (e.status === 404 || e.status === 405) return errs.notReady;
    if (e.status === 422) return errs.invalid;
    if (e.status === 504) return errs.offline;
    return errs.failed;
  }
  if (e instanceof TypeError) return errs.offline; // fetch network failure
  return errs.failed;
}

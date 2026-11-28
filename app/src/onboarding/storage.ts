/**
 * Local onboarding prefs. Demo path pins farmerId to Somchai seed;
 * own path still uses demo-somchai for API until a real multi-farmer backend exists,
 * but overlays local name/plots in the UI.
 *
 * Clear COMPLETED_KEY (or PROFILE_KEY) to re-test the flow.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '../i18n';

export const ONBOARDING_COMPLETED_KEY = '@harvestlens/onboarding_completed';
export const ONBOARDING_PROFILE_KEY = '@harvestlens/onboarding_profile';

export const DEMO_FARMER_ID = 'demo-somchai';

/** Contract crop ids used by FairPrice / harvest APIs. */
export type PlotCrop = 'jasmine_rice' | 'cassava' | 'sugarcane';

export type OnboardingPlot = {
  id: string;
  crop: PlotCrop;
  area_rai: number;
  /** YYYY-MM-DD or null when unknown */
  planted_on: string | null;
  /** YYYY-MM-DD or null when unknown */
  harvest_on: string | null;
  /** Expected harvest qty kg; null = unknown */
  qty_kg: number | null;
};

export type FarmMode = 'demo' | 'own';

export type OnboardingProfile = {
  mode: FarmMode;
  farmerId: string;
  displayName: string;
  displayNameTh: string;
  province: string;
  /** WGS84 — demo uses predefined Thai coords; own may be null without GPS */
  latitude: number | null;
  longitude: number | null;
  plots: OnboardingPlot[];
  lang: Lang;
  completedAt: string;
  /** Schema bump so old 3-screen prefs can be ignored cleanly */
  version: 2;
};

/** Somchai seed mirror — Ubon Ratchathani rice + cassava. No GPS needed. */
export const DEMO_FARM = {
  mode: 'demo' as const,
  farmerId: DEMO_FARMER_ID,
  displayName: 'Somchai',
  displayNameTh: 'สมชาย',
  province: 'อุบลราชธานี',
  latitude: 15.244,
  longitude: 104.848,
  plots: [
    {
      id: 'plot-rice-1',
      crop: 'jasmine_rice' as const,
      area_rai: 15,
      planted_on: '2025-09-17',
      harvest_on: '2025-12-20',
      qty_kg: 6000,
    },
    {
      id: 'plot-cassava-1',
      crop: 'cassava' as const,
      area_rai: 8,
      planted_on: '2025-08-24',
      harvest_on: '2026-03-15',
      qty_kg: 24000,
    },
  ] satisfies OnboardingPlot[],
};

export type Draft = {
  mode: FarmMode | null;
  displayName: string;
  province: string;
  latitude: number | null;
  longitude: number | null;
  plots: OnboardingPlot[];
};

export const emptyDraft: Draft = {
  mode: null,
  displayName: '',
  province: '',
  latitude: null,
  longitude: null,
  plots: [],
};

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
      crops?: unknown;
      landRai?: unknown;
      savingsBand?: unknown;
    };
    // Ignore legacy v1 Welcome→Farm→Savings shape (no mode/plots).
    if (parsed.version !== 2 || !parsed.mode || !Array.isArray(parsed.plots)) {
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
    version: 2,
    completedAt: new Date().toISOString().slice(0, 10),
  };
  await AsyncStorage.setItem(ONBOARDING_PROFILE_KEY, JSON.stringify(full));
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, '1');
  return full;
}

/** Dev/re-test helper — clear completion so Welcome shows again. */
export async function clearOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([ONBOARDING_COMPLETED_KEY, ONBOARDING_PROFILE_KEY]);
}

export function totalRai(plots: OnboardingPlot[]): number {
  return plots.reduce((sum, p) => sum + (Number.isFinite(p.area_rai) ? p.area_rai : 0), 0);
}

export function primaryFairPriceDefaults(plots: OnboardingPlot[]): {
  crop: PlotCrop;
  quantity_kg: number;
} | null {
  const first = plots.find((p) => p.crop === 'jasmine_rice' || p.crop === 'cassava');
  if (!first) return null;
  return {
    crop: first.crop,
    quantity_kg: first.qty_kg && first.qty_kg > 0 ? first.qty_kg : 6000,
  };
}

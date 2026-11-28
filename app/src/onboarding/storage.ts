/**
 * Local onboarding prefs — does not touch seed/API farmer data.
 * Clear COMPLETED_KEY (or PROFILE_KEY) to re-test the flow.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '../i18n';

export const ONBOARDING_COMPLETED_KEY = '@harvestlens/onboarding_completed';
export const ONBOARDING_PROFILE_KEY = '@harvestlens/onboarding_profile';

export type CropChoice = 'rice' | 'corn' | 'vegetables' | 'fruit' | 'other';

export type SavingsBand =
  | 'under_5k'
  | '5k_10k'
  | '10k_50k'
  | 'over_50k'
  | 'unsure'
  | null;

export type OnboardingProfile = {
  crops: CropChoice[];
  landRai: number | null;
  savingsBand: SavingsBand;
  lang: Lang;
  completedAt: string;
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
    return JSON.parse(raw) as OnboardingProfile;
  } catch {
    return null;
  }
}

export async function saveOnboardingComplete(
  profile: Omit<OnboardingProfile, 'completedAt'>,
): Promise<void> {
  const full: OnboardingProfile = {
    ...profile,
    completedAt: new Date().toISOString().slice(0, 10),
  };
  await AsyncStorage.setItem(ONBOARDING_PROFILE_KEY, JSON.stringify(full));
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, '1');
}

/** Dev/re-test helper — clear completion so Welcome shows again. */
export async function clearOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([ONBOARDING_COMPLETED_KEY, ONBOARDING_PROFILE_KEY]);
}

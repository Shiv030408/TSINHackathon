/**
 * Shared farmer decision scratchpad across tabs (not onboarding).
 * Persists last harvest income calc + preferred crop for FairPrice CTA.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const FARMER_ID_KEY = '@harvestlens/farmer_id';
export const LAST_INCOME_KEY = '@harvestlens/last_income_calc';
export const PREFERRED_CROP_KEY = '@harvestlens/preferred_crop';

export const DEFAULT_FARMER_ID = 'demo-somchai';

export type LastIncomeCalc = {
  crop: string;
  quantity_kg: number;
  price_thb_per_kg: number;
  income_thb: number;
  price_source: string;
  savedAt: string;
};

export async function loadFarmerId(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(FARMER_ID_KEY)) || DEFAULT_FARMER_ID;
  } catch {
    return DEFAULT_FARMER_ID;
  }
}

export async function saveFarmerId(id: string): Promise<void> {
  await AsyncStorage.setItem(FARMER_ID_KEY, id);
}

export async function savePreferredCrop(crop: string): Promise<void> {
  await AsyncStorage.setItem(PREFERRED_CROP_KEY, crop);
}

export async function loadLastIncome(): Promise<LastIncomeCalc | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_INCOME_KEY);
    return raw ? (JSON.parse(raw) as LastIncomeCalc) : null;
  } catch {
    return null;
  }
}

export async function saveLastIncome(row: Omit<LastIncomeCalc, 'savedAt'>): Promise<void> {
  const full: LastIncomeCalc = {
    ...row,
    savedAt: new Date().toISOString().slice(0, 10),
  };
  await AsyncStorage.setItem(LAST_INCOME_KEY, JSON.stringify(full));
  await AsyncStorage.setItem(PREFERRED_CROP_KEY, row.crop);
}

export async function loadPreferredCrop(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PREFERRED_CROP_KEY);
  } catch {
    return null;
  }
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { client, seedData } from '../api/client';
import type { FarmerSummary } from '../types';
import {
  DEFAULT_FARMER_ID,
  loadFarmerId,
  loadLastIncome,
  loadPreferredCrop,
  saveLastIncome,
  type LastIncomeCalc,
} from './storage';

type FarmerContextValue = {
  ready: boolean;
  farmerId: string;
  summary: FarmerSummary | null;
  lastIncome: LastIncomeCalc | null;
  preferredCrop: string | null;
  refreshSummary: () => Promise<void>;
  recordIncomeCalc: (row: Omit<LastIncomeCalc, 'savedAt'>) => Promise<void>;
};

const FarmerContext = createContext<FarmerContextValue | null>(null);

export function FarmerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [farmerId, setFarmerId] = useState(DEFAULT_FARMER_ID);
  // Seed first so Home can paint <1s even while Render wakes up.
  const [summary, setSummary] = useState<FarmerSummary | null>(seedData.summary);
  const [lastIncome, setLastIncome] = useState<LastIncomeCalc | null>(null);
  const [preferredCrop, setPreferredCrop] = useState<string | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      setSummary(await client.getSummary(farmerId));
    } catch {
      // Keep prior summary; screens still fetch their own data.
    }
  }, [farmerId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [id, income, crop] = await Promise.all([
        loadFarmerId(),
        loadLastIncome(),
        loadPreferredCrop(),
      ]);
      if (cancelled) return;
      setFarmerId(id);
      setLastIncome(income);
      setPreferredCrop(crop);
      try {
        const s = await client.getSummary(id);
        if (!cancelled) setSummary(s);
      } catch {
        /* offline / cold start */
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const recordIncomeCalc = useCallback(async (row: Omit<LastIncomeCalc, 'savedAt'>) => {
    await saveLastIncome(row);
    setLastIncome({ ...row, savedAt: new Date().toISOString().slice(0, 10) });
    setPreferredCrop(row.crop);
  }, []);

  const value = useMemo(
    () => ({
      ready,
      farmerId,
      summary,
      lastIncome,
      preferredCrop,
      refreshSummary,
      recordIncomeCalc,
    }),
    [ready, farmerId, summary, lastIncome, preferredCrop, refreshSummary, recordIncomeCalc],
  );

  return <FarmerContext.Provider value={value}>{children}</FarmerContext.Provider>;
}

export function useFarmer(): FarmerContextValue {
  const ctx = useContext(FarmerContext);
  if (!ctx) {
    throw new Error('useFarmer must be used within FarmerProvider');
  }
  return ctx;
}

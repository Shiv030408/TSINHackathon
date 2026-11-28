import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { saveFarmerId, savePreferredCrop } from '../farmer/storage';
import { useLanguage } from '../i18n/LanguageContext';
import {
  DEMO_FARM,
  DEMO_FARMER_ID,
  emptyDraft,
  loadOnboardingCompleted,
  loadOnboardingProfile,
  saveOnboardingComplete,
  type Draft,
  type FarmMode,
  type OnboardingPlot,
  type OnboardingProfile,
} from './storage';

type OnboardingContextValue = {
  ready: boolean;
  completed: boolean;
  profile: OnboardingProfile | null;
  draft: Draft;
  /** API farmer id — always Somchai seed for demo; own path also uses seed for now. */
  farmerId: string;
  startDemo: () => void;
  startOwn: () => void;
  setDisplayName: (name: string) => void;
  setProvince: (province: string) => void;
  setPlots: (plots: OnboardingPlot[]) => void;
  updatePlot: (id: string, patch: Partial<OnboardingPlot>) => void;
  addPlot: (plot: OnboardingPlot) => void;
  removePlot: (id: string) => void;
  completeOnboarding: () => Promise<void>;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLanguage();
  const [ready, setReady] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [done, saved] = await Promise.all([
        loadOnboardingCompleted(),
        loadOnboardingProfile(),
      ]);
      if (cancelled) return;
      // Legacy v1 completion without a v2 profile → re-run onboarding once.
      if (done && !saved) {
        setCompleted(false);
        setProfile(null);
      } else {
        setCompleted(done && !!saved);
        setProfile(saved);
      }
      if (saved?.lang === 'en' || saved?.lang === 'th') {
        setLang(saved.lang);
      }
      setReady(true);
    })().catch(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [setLang]);

  const startDemo = useCallback(() => {
    setDraft({
      mode: 'demo',
      displayName: DEMO_FARM.displayName,
      province: DEMO_FARM.province,
      latitude: DEMO_FARM.latitude,
      longitude: DEMO_FARM.longitude,
      plots: DEMO_FARM.plots.map((p) => ({ ...p })),
    });
  }, []);

  const startOwn = useCallback(() => {
    setDraft({
      mode: 'own',
      displayName: '',
      province: '',
      latitude: null,
      longitude: null,
      plots: [
        {
          id: `plot-${Date.now()}`,
          crop: 'jasmine_rice',
          area_rai: 10,
          planted_on: null,
          harvest_on: null,
          qty_kg: null,
        },
      ],
    });
  }, []);

  const setDisplayName = useCallback((name: string) => {
    setDraft((prev) => ({ ...prev, displayName: name }));
  }, []);

  const setProvince = useCallback((province: string) => {
    setDraft((prev) => ({ ...prev, province }));
  }, []);

  const setPlots = useCallback((plots: OnboardingPlot[]) => {
    setDraft((prev) => ({ ...prev, plots }));
  }, []);

  const updatePlot = useCallback((id: string, patch: Partial<OnboardingPlot>) => {
    setDraft((prev) => ({
      ...prev,
      plots: prev.plots.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const addPlot = useCallback((plot: OnboardingPlot) => {
    setDraft((prev) => ({ ...prev, plots: [...prev.plots, plot] }));
  }, []);

  const removePlot = useCallback((id: string) => {
    setDraft((prev) => ({
      ...prev,
      plots: prev.plots.filter((p) => p.id !== id),
    }));
  }, []);

  const completeOnboarding = useCallback(async () => {
    const mode: FarmMode = draft.mode ?? 'demo';
    const isDemo = mode === 'demo';
    const plots = draft.plots.length
      ? draft.plots
      : isDemo
        ? DEMO_FARM.plots.map((p) => ({ ...p }))
        : [];
    const next = await saveOnboardingComplete({
      mode,
      farmerId: DEMO_FARMER_ID,
      displayName: isDemo
        ? DEMO_FARM.displayName
        : draft.displayName.trim() || 'Farmer',
      displayNameTh: isDemo
        ? DEMO_FARM.displayNameTh
        : draft.displayName.trim() || 'เกษตรกร',
      province: isDemo
        ? DEMO_FARM.province
        : draft.province.trim() || 'ประเทศไทย',
      latitude: isDemo ? DEMO_FARM.latitude : draft.latitude,
      longitude: isDemo ? DEMO_FARM.longitude : draft.longitude,
      plots,
      lang,
    });
    // Keep FarmerContext / tabs aligned with the onboarding farmer id + crop.
    await saveFarmerId(DEMO_FARMER_ID);
    const preferred = plots.find(
      (p) => p.crop === 'jasmine_rice' || p.crop === 'cassava',
    );
    if (preferred) {
      await savePreferredCrop(preferred.crop);
    }
    setProfile(next);
    setCompleted(true);
  }, [draft, lang]);

  const farmerId = profile?.farmerId ?? DEMO_FARMER_ID;

  const value = useMemo(
    () => ({
      ready,
      completed,
      profile,
      draft,
      farmerId,
      startDemo,
      startOwn,
      setDisplayName,
      setProvince,
      setPlots,
      updatePlot,
      addPlot,
      removePlot,
      completeOnboarding,
    }),
    [
      ready,
      completed,
      profile,
      draft,
      farmerId,
      startDemo,
      startOwn,
      setDisplayName,
      setProvince,
      setPlots,
      updatePlot,
      addPlot,
      removePlot,
      completeOnboarding,
    ],
  );

  return (
    <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error('useOnboarding must be used within OnboardingProvider');
  }
  return ctx;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useLanguage } from '../i18n/LanguageContext';
import {
  loadOnboardingCompleted,
  loadOnboardingProfile,
  saveOnboardingComplete,
  type CropChoice,
  type OnboardingProfile,
  type SavingsBand,
} from './storage';

type Draft = {
  crops: CropChoice[];
  landRai: string;
  savingsBand: SavingsBand;
};

type OnboardingContextValue = {
  ready: boolean;
  completed: boolean;
  profile: OnboardingProfile | null;
  draft: Draft;
  setCrops: (crops: CropChoice[]) => void;
  toggleCrop: (crop: CropChoice) => void;
  setLandRai: (value: string) => void;
  setSavingsBand: (band: SavingsBand) => void;
  completeOnboarding: (opts?: { savingsBand?: SavingsBand }) => Promise<void>;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

const emptyDraft: Draft = {
  crops: [],
  landRai: '',
  savingsBand: null,
};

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
      setCompleted(done);
      setProfile(saved);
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

  const setCrops = useCallback((crops: CropChoice[]) => {
    setDraft((prev) => ({ ...prev, crops }));
  }, []);

  const toggleCrop = useCallback((crop: CropChoice) => {
    setDraft((prev) => {
      const has = prev.crops.includes(crop);
      return {
        ...prev,
        crops: has ? prev.crops.filter((c) => c !== crop) : [...prev.crops, crop],
      };
    });
  }, []);

  const setLandRai = useCallback((value: string) => {
    const cleaned = value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
    setDraft((prev) => ({ ...prev, landRai: cleaned }));
  }, []);

  const setSavingsBand = useCallback((band: SavingsBand) => {
    setDraft((prev) => ({ ...prev, savingsBand: band }));
  }, []);

  const completeOnboarding = useCallback(
    async (opts?: { savingsBand?: SavingsBand }) => {
      const land = draft.landRai.trim() === '' ? null : Number(draft.landRai);
      const savingsBand =
        opts && 'savingsBand' in opts ? (opts.savingsBand ?? null) : draft.savingsBand;
      if (opts && 'savingsBand' in opts) {
        setDraft((prev) => ({ ...prev, savingsBand }));
      }
      const nextProfile = {
        crops: draft.crops,
        landRai: land !== null && Number.isFinite(land) ? land : null,
        savingsBand,
        lang,
      };
      await saveOnboardingComplete(nextProfile);
      setProfile({
        ...nextProfile,
        completedAt: new Date().toISOString().slice(0, 10),
      });
      setCompleted(true);
    },
    [draft, lang],
  );

  const value = useMemo(
    () => ({
      ready,
      completed,
      profile,
      draft,
      setCrops,
      toggleCrop,
      setLandRai,
      setSavingsBand,
      completeOnboarding,
    }),
    [
      ready,
      completed,
      profile,
      draft,
      setCrops,
      toggleCrop,
      setLandRai,
      setSavingsBand,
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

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
  DEMO_FARMER_ID,
  clearOnboardingCompleted,
  emptyDraft,
  emptyHistory,
  loadOnboardingCompleted,
  loadOnboardingProfile,
  newParcel,
  rollHistory,
  saveOnboardingComplete,
  toApiCrop,
  type Draft,
  type ExtractedRecord,
  type FinancialHistory,
  type OnboardingParcel,
  type OnboardingProfile,
} from './storage';

type OnboardingContextValue = {
  ready: boolean;
  completed: boolean;
  /** True while user reopened setup from Home — allows onboarding while completed. */
  reopening: boolean;
  profile: OnboardingProfile | null;
  draft: Draft;
  farmerId: string;
  setDisplayName: (name: string) => void;
  setProvince: (province: string) => void;
  setSatelliteUri: (uri: string | null) => void;
  setParcels: (parcels: OnboardingParcel[]) => void;
  updateParcel: (id: string, patch: Partial<OnboardingParcel>) => void;
  addParcel: (parcel?: Partial<OnboardingParcel>) => void;
  removeParcel: (id: string) => void;
  setRecordImageUris: (uris: string[]) => void;
  setRecords: (records: ExtractedRecord[]) => void;
  updateRecord: (id: string, patch: Partial<ExtractedRecord>) => void;
  setRecordsConfirmed: (confirmed: boolean) => void;
  setHistory: (history: FinancialHistory) => void;
  reopenOnboarding: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  /** Persist parcel edits after onboarding (Harvest tab). */
  saveParcelsToProfile: (parcels: OnboardingParcel[]) => Promise<void>;
  /** Persist confirmed records after onboarding (Assets / FairPrice). */
  saveRecordsToProfile: (
    records: ExtractedRecord[],
    opts?: { confirmed?: boolean },
  ) => Promise<void>;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/** Temporary testing: skip completed check and always show onboarding on launch. */
const FORCE_ONBOARDING =
  (process.env.EXPO_PUBLIC_FORCE_ONBOARDING ?? 'false').toLowerCase() === 'true';

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLanguage();
  const [ready, setReady] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [reopening, setReopening] = useState(false);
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
      // Testing flag: always treat as incomplete so onboarding shows every launch.
      if (FORCE_ONBOARDING) {
        setCompleted(false);
        setProfile(saved);
        if (saved) {
          setDraft({
            displayName: saved.displayName,
            province: saved.province,
            satelliteUri: saved.satelliteUri,
            parcels: saved.parcels.map((p) => ({ ...p, box: { ...p.box } })),
            recordImageUris: [...saved.recordImageUris],
            records: saved.records.map((r) => ({ ...r })),
            history: { ...saved.history },
            recordsConfirmed: saved.recordsConfirmed,
          });
        }
      } else if (done && !saved) {
        // Legacy v1/v2 completion without a v3 profile → re-run onboarding once.
        setCompleted(false);
        setProfile(null);
      } else {
        setCompleted(done && !!saved);
        setProfile(saved);
        if (saved) {
          setDraft({
            displayName: saved.displayName,
            province: saved.province,
            satelliteUri: saved.satelliteUri,
            parcels: saved.parcels.map((p) => ({ ...p, box: { ...p.box } })),
            recordImageUris: [...saved.recordImageUris],
            records: saved.records.map((r) => ({ ...r })),
            history: { ...saved.history },
            recordsConfirmed: saved.recordsConfirmed,
          });
        }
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

  const setDisplayName = useCallback((name: string) => {
    setDraft((prev) => ({ ...prev, displayName: name }));
  }, []);

  const setProvince = useCallback((province: string) => {
    setDraft((prev) => ({ ...prev, province }));
  }, []);

  const setSatelliteUri = useCallback((uri: string | null) => {
    setDraft((prev) => ({ ...prev, satelliteUri: uri }));
  }, []);

  const setParcels = useCallback((parcels: OnboardingParcel[]) => {
    setDraft((prev) => ({ ...prev, parcels }));
  }, []);

  const updateParcel = useCallback((id: string, patch: Partial<OnboardingParcel>) => {
    setDraft((prev) => ({
      ...prev,
      parcels: prev.parcels.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const addParcel = useCallback((partial?: Partial<OnboardingParcel>) => {
    setDraft((prev) => ({
      ...prev,
      parcels: [...prev.parcels, newParcel(partial)],
    }));
  }, []);

  const removeParcel = useCallback((id: string) => {
    setDraft((prev) => ({
      ...prev,
      parcels: prev.parcels.filter((p) => p.id !== id),
    }));
  }, []);

  const setRecordImageUris = useCallback((uris: string[]) => {
    setDraft((prev) => ({ ...prev, recordImageUris: uris }));
  }, []);

  const setRecords = useCallback((records: ExtractedRecord[]) => {
    setDraft((prev) => ({
      ...prev,
      records,
      history: rollHistory(records),
    }));
  }, []);

  const updateRecord = useCallback((id: string, patch: Partial<ExtractedRecord>) => {
    setDraft((prev) => {
      const records = prev.records.map((r) => (r.id === id ? { ...r, ...patch } : r));
      return { ...prev, records, history: rollHistory(records) };
    });
  }, []);

  const setRecordsConfirmed = useCallback((confirmed: boolean) => {
    setDraft((prev) => ({ ...prev, recordsConfirmed: confirmed }));
  }, []);

  const setHistory = useCallback((history: FinancialHistory) => {
    setDraft((prev) => ({ ...prev, history }));
  }, []);

  const reopenOnboarding = useCallback(async () => {
    await clearOnboardingCompleted();
    setCompleted(false);
    setReopening(true);
    if (profile) {
      setDraft({
        displayName: profile.displayName,
        province: profile.province,
        satelliteUri: profile.satelliteUri,
        parcels: profile.parcels.map((p) => ({ ...p, box: { ...p.box } })),
        recordImageUris: [...profile.recordImageUris],
        records: profile.records.map((r) => ({ ...r })),
        history: { ...profile.history },
        recordsConfirmed: profile.recordsConfirmed,
      });
    } else {
      setDraft(emptyDraft());
    }
  }, [profile]);

  const completeOnboarding = useCallback(async () => {
    const parcels = draft.parcels.length ? draft.parcels : [];
    const records = draft.recordsConfirmed
      ? draft.records.map((r) => ({ ...r, verified: true }))
      : draft.records;
    const history = rollHistory(records);
    const next = await saveOnboardingComplete({
      farmerId: DEMO_FARMER_ID,
      displayName: draft.displayName.trim() || 'Farmer',
      displayNameTh: draft.displayName.trim() || 'เกษตรกร',
      province: draft.province.trim() || 'ประเทศไทย',
      lang,
      satelliteUri: draft.satelliteUri,
      parcels,
      recordImageUris: draft.recordImageUris,
      records,
      history,
      recordsConfirmed: draft.recordsConfirmed,
    });
    await saveFarmerId(DEMO_FARMER_ID);
    const preferred = parcels.find(
      (p) => p.crop === 'jasmine_rice' || p.crop === 'cassava' || p.crop === 'beans',
    );
    if (preferred) {
      await savePreferredCrop(toApiCrop(preferred.crop));
    }
    setProfile(next);
    setCompleted(true);
    setReopening(false);
  }, [draft, lang]);

  const saveParcelsToProfile = useCallback(
    async (parcels: OnboardingParcel[]) => {
      if (!profile) return;
      const next = await saveOnboardingComplete({
        ...profile,
        parcels,
        lang,
      });
      setProfile(next);
      setDraft((prev) => ({ ...prev, parcels }));
    },
    [profile, lang],
  );

  const saveRecordsToProfile = useCallback(
    async (records: ExtractedRecord[], opts?: { confirmed?: boolean }) => {
      if (!profile) return;
      const confirmed = opts?.confirmed ?? profile.recordsConfirmed;
      const normalized = confirmed
        ? records.map((r) => ({ ...r, verified: true }))
        : records;
      const history = rollHistory(normalized);
      const next = await saveOnboardingComplete({
        ...profile,
        records: normalized,
        history,
        recordsConfirmed: confirmed,
        lang,
      });
      setProfile(next);
      setDraft((prev) => ({
        ...prev,
        records: normalized,
        history,
        recordsConfirmed: confirmed,
      }));
    },
    [profile, lang],
  );

  const farmerId = profile?.farmerId ?? DEMO_FARMER_ID;

  const value = useMemo(
    () => ({
      ready,
      completed,
      reopening,
      profile,
      draft,
      farmerId,
      setDisplayName,
      setProvince,
      setSatelliteUri,
      setParcels,
      updateParcel,
      addParcel,
      removeParcel,
      setRecordImageUris,
      setRecords,
      updateRecord,
      setRecordsConfirmed,
      setHistory,
      reopenOnboarding,
      completeOnboarding,
      saveParcelsToProfile,
      saveRecordsToProfile,
    }),
    [
      ready,
      completed,
      reopening,
      profile,
      draft,
      farmerId,
      setDisplayName,
      setProvince,
      setSatelliteUri,
      setParcels,
      updateParcel,
      addParcel,
      removeParcel,
      setRecordImageUris,
      setRecords,
      updateRecord,
      setRecordsConfirmed,
      setHistory,
      reopenOnboarding,
      completeOnboarding,
      saveParcelsToProfile,
      saveRecordsToProfile,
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

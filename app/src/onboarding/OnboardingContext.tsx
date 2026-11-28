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
  cloneDemoParcels,
  cloneDemoRecords,
  demoAnalysedFarmUri,
  resolveSatelliteUri,
} from './demoFarm';
import { FORCE_ONBOARDING } from './flags';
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
import { syncOnboardingToServer } from './syncToServer';

type OnboardingContextValue = {
  ready: boolean;
  completed: boolean;
  /** True while user reopened setup from Home — allows onboarding while completed. */
  reopening: boolean;
  /**
   * True after completeOnboarding() in this JS session.
   * Lets FORCE_ONBOARDING still exit to tabs after finish (cold launch still forced).
   */
  finishedThisSession: boolean;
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

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLanguage();
  const [ready, setReady] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [finishedThisSession, setFinishedThisSession] = useState(false);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Demo: wipe completion on every cold launch so the route gate re-opens Welcome.
      // Profile stays so finish can reuse Somchai data; back button still works in-stack.
      if (FORCE_ONBOARDING) {
        await clearOnboardingCompleted();
      }
      const [done, saved] = await Promise.all([
        loadOnboardingCompleted(),
        loadOnboardingProfile(),
      ]);
      if (cancelled) return;
      if (FORCE_ONBOARDING) {
        setCompleted(false);
        setFinishedThisSession(false);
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
    setFinishedThisSession(false);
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
    // Always land on Somchai fixture so Home/Harvest/Assets stay coherent.
    const parcels = draft.parcels.length ? draft.parcels : cloneDemoParcels();
    const baseRecords = draft.records.length ? draft.records : cloneDemoRecords();
    const recordsConfirmed = draft.recordsConfirmed || !draft.records.length;
    const records = recordsConfirmed
      ? baseRecords.map((r) => ({ ...r, verified: true }))
      : baseRecords;
    const history = rollHistory(records);
    // Prefer pre-analysed farm visual so Home matches parcels reveal.
    const satelliteUri =
      demoAnalysedFarmUri() || resolveSatelliteUri(draft.satelliteUri);
    const next = await saveOnboardingComplete({
      farmerId: DEMO_FARMER_ID,
      displayName: draft.displayName.trim() || DEMO_FARM.displayName,
      displayNameTh: draft.displayName.trim() || DEMO_FARM.displayNameTh,
      province: draft.province.trim() || DEMO_FARM.province,
      lang,
      satelliteUri,
      parcels,
      recordImageUris: draft.recordImageUris,
      records,
      history,
      recordsConfirmed,
    });
    await saveFarmerId(DEMO_FARMER_ID);
    const preferred = parcels.find(
      (p) =>
        p.crop === 'jasmine_rice' ||
        p.crop === 'cassava' ||
        p.crop === 'maize' ||
        p.crop === 'sugarcane' ||
        p.crop === 'rubber' ||
        p.crop === 'oil_palm' ||
        p.crop === 'pineapple' ||
        p.crop === 'beans',
    );
    if (preferred) {
      await savePreferredCrop(toApiCrop(preferred.crop));
    }
    setProfile(next);
    setCompleted(true);
    setFinishedThisSession(true);
    setReopening(false);
    // Background: push the farmer's own data to the server (reset only on the
    // Somchai demo path). Never awaited — finishing onboarding cannot fail on it.
    void syncOnboardingToServer(
      {
        displayName: draft.displayName,
        province: draft.province,
        parcels,
        records,
        recordsConfirmed,
      },
      DEMO_FARMER_ID,
    );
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
      finishedThisSession,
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
      finishedThisSession,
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

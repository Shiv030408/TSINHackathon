/**
 * Optional Google-font bootstrap with hard fallbacks.
 *
 * Never block the UI on font load. StyleSheets use system fonts (SF Pro on
 * iOS) so first paint is never blank — custom DM Sans is applied at render
 * time only after a successful load (typography.md › Using system fonts).
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useFonts } from 'expo-font';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';

import { customFonts, systemFonts, type FontPack } from './theme';

const FONT_TIMEOUT_MS = 2500;

type AppFontsValue = {
  /** True only when custom fonts registered successfully. */
  customLoaded: boolean;
  /** True after load success, load error, or timeout — safe to hide splash. */
  settled: boolean;
  /** Pack for runtime text styles (prefer over StyleSheet-baked families). */
  fonts: FontPack;
};

const AppFontsContext = createContext<AppFontsValue>({
  customLoaded: false,
  settled: false,
  fonts: systemFonts,
});

export function AppFontsProvider({ children }: { children: ReactNode }) {
  // SF-like single family only — no serif display that fights HIG familiarity.
  const [loaded, error] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), FONT_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, []);

  const customLoaded = Boolean(loaded && !error);
  const settled = customLoaded || error != null || timedOut;

  const value = useMemo<AppFontsValue>(
    () => ({
      customLoaded,
      settled,
      fonts: customLoaded ? customFonts : systemFonts,
    }),
    [customLoaded, settled],
  );

  // Always mount children — system fonts in theme.ts keep text visible.
  return (
    <AppFontsContext.Provider value={value}>{children}</AppFontsContext.Provider>
  );
}

export function useAppFonts(): AppFontsValue {
  return useContext(AppFontsContext);
}

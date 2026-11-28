/**
 * Tiny "farm data changed" signal. Call `bumpDataVersion()` after every
 * successful write; screens call `useRefetchOnChange(load)` to re-run their
 * loader when that happens.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

let version = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDataVersion(): number {
  return version;
}

export function bumpDataVersion(): void {
  version += 1;
  listeners.forEach((l) => l());
}

/** Current data version (re-renders on bump). */
export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, getDataVersion, getDataVersion);
}

/**
 * Re-run `load` when farm data changes:
 * - immediately, if the screen is focused when the version bumps;
 * - on regaining focus, if a bump happened while it was in the background
 *   (e.g. edits made on My Farm on top of the tabs).
 * The screen keeps doing its own initial load; this hook never double-loads it.
 */
export function useRefetchOnChange(load: () => unknown): void {
  const loadRef = useRef(load);
  const seen = useRef(version);
  const focused = useRef(false);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  const run = useCallback(() => {
    seen.current = version;
    void loadRef.current();
  }, []);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (seen.current !== version) run();
      return () => {
        focused.current = false;
      };
    }, [run]),
  );

  useEffect(
    () =>
      subscribe(() => {
        if (focused.current) run();
      }),
    [run],
  );
}

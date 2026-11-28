/**
 * Tiny "server data changed" signal. Every write (My Farm, onboarding sync)
 * calls bumpDataVersion(); tab screens add one `useRefetchOnChange(load)` line
 * and reload when they gain focus (or while focused) after a bump.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

let version = 0;
const listeners = new Set<() => void>();

export function getDataVersion(): number {
  return version;
}

export function bumpDataVersion(): void {
  version += 1;
  for (const fn of [...listeners]) fn();
}

export function subscribeDataVersion(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Re-run `load` when server data changed since this screen last loaded.
 * Checks on focus and listens while focused; the screen's own mount effect
 * still does the first load.
 */
export function useRefetchOnChange(load: () => unknown): void {
  const seen = useRef(version);
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      const check = () => {
        if (seen.current === version) return;
        seen.current = version;
        void loadRef.current();
      };
      check();
      return subscribeDataVersion(check);
    }, []),
  );
}

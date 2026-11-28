/**
 * One-shot notice for the background onboarding → server sync.
 * Set by syncOnboardingToServer(); shown by <SyncNotice /> in the root layout.
 */
import { useSyncExternalStore } from 'react';

export type SyncNoticeKind = 'failed' | 'partial' | null;

let current: SyncNoticeKind = null;
const listeners = new Set<() => void>();

export function setSyncNotice(kind: SyncNoticeKind): void {
  current = kind;
  for (const fn of [...listeners]) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useSyncNotice(): SyncNoticeKind {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Pure helpers shared by the form kit, My Farm, and FairPrice "add an offer". */
import { Alert, Platform } from 'react-native';

import { ApiError, ReadOnlyError } from '../../api/client';
import type { Lang, Strings } from '../../i18n';

// ---- text templates ---------------------------------------------------------

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

// ---- numbers ------------------------------------------------------------------

/** Keep digits (and one '.', when decimals are allowed). */
export function sanitizeNumeric(text: string, decimal: boolean): string {
  let s = text.replace(/[^\d.]/g, '');
  if (!decimal) return s.replace(/\./g, '');
  const dot = s.indexOf('.');
  if (dot >= 0) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
  return s;
}

/** "45000.5" → "45,000.5" (display only; state keeps the raw string). */
export function groupDigits(raw: string): string {
  if (!raw) return '';
  const [int, frac] = raw.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac !== undefined ? `${grouped}.${frac}` : grouped;
}

/** Parse a raw numeric field; '' → NaN. */
export function parseNum(raw: string): number {
  const s = raw.replace(/,/g, '').trim();
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Number → editable raw string ('' for null/undefined). */
export function numToRaw(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? '' : String(n);
}

// ---- dates ----------------------------------------------------------------------

/**
 * "Today" for the demo world. The seed + harvest/insight engines are anchored to
 * 2025-11-28 (EXPO_PUBLIC_DEMO_TODAY overrides, same as the Harvest tab).
 */
export const DEMO_TODAY = process.env.EXPO_PUBLIC_DEMO_TODAY ?? '2025-11-28';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toIso(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function fromIso(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

/** Strict YYYY-MM-DD that is also a real calendar date. */
export function isIsoDate(iso: string): boolean {
  return fromIso(iso) != null;
}

export function addDays(iso: string, days: number): string {
  const d = fromIso(iso) ?? fromIso(DEMO_TODAY)!;
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Calendar month shift, clamped to month end (Jan 31 + 1m → Feb 28). */
export function addMonths(iso: string, months: number): string {
  const d = fromIso(iso) ?? fromIso(DEMO_TODAY)!;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
}

export function formatDate(iso: string, lang: Lang): string {
  const d = fromIso(iso);
  if (!d) return iso;
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

// ---- errors ---------------------------------------------------------------------

/** Map any write/read failure to friendly, localized copy. */
export function friendlyError(e: unknown, t: Strings): string {
  if (e instanceof ReadOnlyError) return t.form.needsLiveApi;
  if (e instanceof ApiError) {
    if (e.status === 422) {
      return /^API \d+:/.test(e.message)
        ? t.form.serverRejectedGeneric
        : fill(t.form.serverRejected, { detail: e.message });
    }
    if (e.status === 404) return t.form.notFound;
    return e.message;
  }
  // fetch() network failures surface as TypeError ("Network request failed").
  if (e instanceof TypeError) return t.form.offline;
  return e instanceof Error && e.message ? e.message : t.common.error;
}

export function isNotFound(e: unknown): boolean {
  return e instanceof ApiError && e.status === 404;
}

// ---- confirm dialog ---------------------------------------------------------------

/**
 * Cross-platform confirm. RN-web's Alert.alert is a no-op, so web uses
 * window.confirm; native uses a destructive Alert.
 */
export function confirmAction(opts: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}): Promise<boolean> {
  if (Platform.OS === 'web') {
    const g = globalThis as { confirm?: (msg: string) => boolean };
    return Promise.resolve(g.confirm ? g.confirm(`${opts.title}\n\n${opts.message}`) : true);
  }
  return new Promise((resolve) => {
    Alert.alert(
      opts.title,
      opts.message,
      [
        { text: opts.cancelLabel, style: 'cancel', onPress: () => resolve(false) },
        { text: opts.confirmLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

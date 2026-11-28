/** Field validators mirroring the user-data API contract. Return an error or undefined. */
import type { Strings } from '../../i18n';
import { isIsoDate, parseNum } from './helpers';

type Opt = { optional?: boolean };

export const validate = {
  required(value: string, t: Strings): string | undefined {
    return value.trim() ? undefined : t.form.required;
  },

  /** > 0 */
  positive(raw: string, t: Strings): string | undefined {
    const n = parseNum(raw);
    if (Number.isNaN(n)) return t.form.required;
    return n > 0 ? undefined : t.form.mustBePositive;
  },

  /** ≥ 0 (blank allowed when optional → treated as 0 / default). */
  nonNegative(raw: string, t: Strings, { optional }: Opt = {}): string | undefined {
    const n = parseNum(raw);
    if (Number.isNaN(n)) return optional ? undefined : t.form.required;
    return n >= 0 ? undefined : t.form.mustBeZeroOrMore;
  },

  /** 0–100 (blank allowed when optional). */
  percent(raw: string, t: Strings, { optional }: Opt = {}): string | undefined {
    const n = parseNum(raw);
    if (Number.isNaN(n)) return optional ? undefined : t.form.required;
    return n >= 0 && n <= 100 ? undefined : t.form.pctRange;
  },

  /** Whole number ≥ min. */
  intAtLeast(raw: string, min: number, t: Strings, { optional }: Opt = {}): string | undefined {
    const n = parseNum(raw);
    if (Number.isNaN(n)) return optional ? undefined : t.form.required;
    if (!Number.isInteger(n)) return t.form.wholeNumber;
    return n >= min ? undefined : min === 1 ? t.form.atLeastOne : t.form.mustBeZeroOrMore;
  },

  year(raw: string, t: Strings): string | undefined {
    const n = parseNum(raw);
    if (Number.isNaN(n)) return t.form.required;
    return Number.isInteger(n) && n >= 1950 && n <= 2030 ? undefined : t.form.yearRange;
  },

  date(value: string, t: Strings): string | undefined {
    if (!value.trim()) return t.form.required;
    return isIsoDate(value) ? undefined : t.form.invalidDate;
  },
};

/** Parsed optional number: blank → fallback. */
export function numOr(raw: string, fallback: number): number {
  const n = parseNum(raw);
  return Number.isNaN(n) ? fallback : n;
}

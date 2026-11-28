import { en } from './en';
import { th } from './th';

export type Lang = 'en' | 'th';

type DeepStringify<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]>;
};

export type Strings = DeepStringify<typeof en>;

export const catalogs: Record<Lang, Strings> = { en, th };

export function getStrings(lang: Lang): Strings {
  return catalogs[lang];
}

/** True when the string contains Thai script characters. */
export function containsThai(text: string | null | undefined): boolean {
  return /[\u0E00-\u0E7F]/.test(text ?? '');
}

/**
 * Prefer the active language field.
 * When lang==='en', never return Thai-script text — use English, or '' if missing
 * (callers may synthesize a structured English fallback).
 * When lang==='th', prefer Thai then English.
 */
export function localize(
  lang: Lang,
  enText: string | null | undefined,
  thText: string | null | undefined,
): string {
  const english = (enText ?? '').trim();
  const thai = (thText ?? '').trim();
  if (lang === 'en') {
    if (english) return english;
    if (thai && !containsThai(thai)) return thai;
    return '';
  }
  return thai || english;
}

export { en, th };

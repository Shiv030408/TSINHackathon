import { en } from './en';
import { th } from './th';

export type Lang = 'en' | 'th';

type DeepStringify<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]>;
};

export type Strings = DeepStringify<typeof en>;

export const catalogs: Record<Lang, Strings> = { en, th };

export function getStrings(lang: Lang): Strings {
  // Only exact 'th' selects Thai; anything else (including typos) stays English.
  return lang === 'th' ? catalogs.th : catalogs.en;
}

/** True when the string contains Thai letters/digits (not the ฿ baht sign). */
export function containsThai(text: string | null | undefined): boolean {
  // U+0E3F is BAHT SIGN — used in English copy too, so exclude it.
  return /[\u0E00-\u0E3E\u0E40-\u0E7F]/.test(text ?? '');
}

/**
 * Prefer the active language field.
 * When lang==='en', prefer Thai-free text — even if the "English" API field
 * accidentally embeds Thai (e.g. expense labels). If neither field is
 * Thai-free, fall back to whatever text exists (English first) rather than ''
 * so the UI never shows a blank; callers can check containsThai() on the
 * result to synthesize a structured English fallback.
 * Returns '' only when both fields are empty.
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
    if (english && !containsThai(english)) return english;
    if (thai && !containsThai(thai)) return thai;
    return english || thai;
  }
  return thai || english;
}

export { en, th };

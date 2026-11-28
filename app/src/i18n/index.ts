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

/**
 * Prefer the active language field; fall back to the other when empty.
 * When lang==='en', uses English first then Thai; when 'th', Thai then English.
 */
export function localize(
  lang: Lang,
  enText: string | null | undefined,
  thText: string | null | undefined,
): string {
  const en = (enText ?? '').trim();
  const th = (thText ?? '').trim();
  if (lang === 'en') return en || th;
  return th || en;
}

export { en, th };

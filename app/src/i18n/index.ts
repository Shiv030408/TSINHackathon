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

export { en, th };

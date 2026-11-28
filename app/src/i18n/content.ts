import type { Lang } from './index';
import { containsThai, localize } from './index';
import type { AssetOverview, HarvestPrediction, OfferBreakdown } from '../types';

/** Known buyer English names (covers live API/seed without name_en). */
export const BUYER_NAME_EN: Record<string, string> = {
  'buyer-coop-ubon': 'Ubon Agricultural Coop',
  'buyer-middle-local': 'Ban Don middleman',
  'buyer-mill-bangkok': 'Bangkok Charoen Mill',
  'buyer-mill-korat': 'Korat Thong Mill',
};

/** Known asset English names by id. */
export const ASSET_NAME_EN: Record<string, string> = {
  'asset-land-1': 'Jasmine rice paddy',
  'asset-land-2': 'Cassava plot',
  'asset-eq-1': 'Walk-behind tractor',
  'asset-eq-2': 'Water pump',
  'asset-eq-3': 'Used rice harvester',
  'asset-eq-4': 'Farm truck (e-taen)',
  'asset-eq-5': 'Sprayer',
  'asset-live-1': 'Cattle',
  'asset-live-2': 'Chickens',
  'asset-crop-1': 'Standing rice (forecast)',
  'asset-crop-2': 'Standing cassava (forecast)',
};

export const ASSET_NOTE_EN: Record<string, string> = {
  'asset-land-1': '15 rai × ฿40k',
  'asset-land-2': '8 rai × ฿40k',
  'asset-eq-1': '2020 · 10y',
  'asset-crop-1': 'Forecast × 0.8',
  'asset-crop-2': 'Forecast × 0.8',
};

export function buyerDisplayName(o: OfferBreakdown, lang: Lang): string {
  const mapped = BUYER_NAME_EN[o.buyer_id];
  const text = localize(lang, o.buyer_name_en ?? mapped, o.buyer_name);
  if (lang === 'en' && (!text || containsThai(text))) {
    return mapped ?? o.buyer_id;
  }
  return text || o.buyer_name;
}

const CROP_LABEL: Record<string, { en: string; th: string }> = {
  jasmine_rice: { en: 'Jasmine rice', th: 'ข้าวหอมมะลิ' },
  cassava: { en: 'Cassava', th: 'มันสำปะหลัง' },
  sugarcane: { en: 'Sugarcane', th: 'อ้อย' },
  maize: { en: 'Maize', th: 'ข้าวโพด' },
  pineapple: { en: 'Pineapple', th: 'สับปะรด' },
  rubber: { en: 'Rubber', th: 'ยางพารา' },
  oil_palm: { en: 'Oil palm', th: 'ปาล์มน้ำมัน' },
};

/** Display name for crop API keys (never show raw jasmine_rice). */
export function cropDisplayName(crop: string, lang: Lang): string {
  const known = CROP_LABEL[crop];
  if (known) return known[lang];
  const spaced = crop.replace(/_/g, ' ').trim();
  if (!spaced) return crop;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function harvestExplanation(p: HarvestPrediction, lang: Lang): string {
  const text = localize(lang, p.explanation_en, p.explanation_th);
  if (lang === 'en' && (!text || containsThai(text))) {
    const crop = cropDisplayName(p.crop, 'en');
    return `${p.area_rai} rai · ${crop} · ~${p.yield_kg.expected} kg`;
  }
  return text;
}

export function assetDisplayName(
  item: AssetOverview['items'][number],
  lang: Lang,
): string {
  const mapped = ASSET_NAME_EN[item.id];
  const text = localize(lang, item.name_en ?? mapped, item.name);
  if (lang === 'en' && (!text || containsThai(text))) {
    return mapped ?? item.type;
  }
  return text || item.name;
}

export function assetDisplayNote(
  item: AssetOverview['items'][number],
  lang: Lang,
): string {
  const mapped = ASSET_NOTE_EN[item.id];
  const text = localize(lang, item.note_en ?? mapped, item.note_th);
  if (lang === 'en' && containsThai(text)) return mapped ?? '';
  return text;
}

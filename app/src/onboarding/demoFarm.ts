/**
 * Canonical Somchai demo farm — FairPrice 7 crops + sat image + extract theatre.
 *
 * Home (TH-46) uses DEMO_SATELLITE_SOURCE + DEMO_FARM_PARCELS when profile
 * has no sat/parcels yet. Onboarding detect/extract reveals the same fixture.
 */
import { Image, type ImageSourcePropType } from 'react-native';

import type { DetectParcelsResponse, ExtractRecordsResponse } from '../types';
import {
  DEMO_FARMER_ID,
  rollHistory,
  type ExtractedRecord,
  type OnboardingParcel,
} from './storage';

type DemoParcelJson = {
  id: string;
  crop: OnboardingParcel['crop'];
  area_rai: number;
  planted_on: string | null;
  harvest_on: string | null;
  qty_kg: number | null;
  costs_thb: number | null;
  income_thb: number | null;
  box: OnboardingParcel['box'];
  label?: string;
};

type DemoRecordJson = Omit<ExtractedRecord, 'verified'> & { verified?: boolean };

type DemoFarmJson = {
  farmer_id: string;
  display_name: string;
  display_name_th: string;
  province: string;
  satellite_asset?: string;
  parcels: DemoParcelJson[];
  records: DemoRecordJson[];
  detect_disclaimer_th: string;
  detect_disclaimer_en: string;
  extract_disclaimer_th: string;
  extract_disclaimer_en: string;
};

const raw = require('../../../shared/mock/demo-farm-onboarding.json') as DemoFarmJson;

/** Bundled raw aerial (under Analysing / photo skip seed). */
export const DEMO_SATELLITE_SOURCE: ImageSourcePropType = require('../../assets/images/demo-farm-satellite.jpg');

/**
 * Pre-analysed AgroAI-style farm (outlines + crop labels baked in).
 * Shown after Analysing theatre and on Home — avoids fragile live detect boxes.
 */
export const DEMO_ANALYSED_FARM_SOURCE: ImageSourcePropType = require('../../assets/demo-analysed-farm.jpg');

export const DEMO_FARM = {
  farmerId: (raw.farmer_id || DEMO_FARMER_ID) as typeof DEMO_FARMER_ID,
  displayName: raw.display_name,
  displayNameTh: raw.display_name_th,
  province: raw.province,
};

/** Fresh parcel copies for draft / detect reveal (includes boxes). */
export function cloneDemoParcels(): OnboardingParcel[] {
  return raw.parcels.map((p) => ({
    id: p.id,
    crop: p.crop,
    area_rai: p.area_rai,
    planted_on: p.planted_on,
    harvest_on: p.harvest_on,
    qty_kg: p.qty_kg,
    costs_thb: p.costs_thb,
    income_thb: p.income_thb,
    box: { ...p.box },
    label: p.label,
  }));
}

/**
 * Stable parcel list for Home when onboarding profile is empty.
 * Same geometry as cloneDemoParcels() / detect fallback.
 */
export const DEMO_FARM_PARCELS: OnboardingParcel[] = cloneDemoParcels();

/** Resolvable URI for Image / profile.satelliteUri (Metro asset or file://). */
export function demoSatelliteUri(): string {
  try {
    const resolved = Image.resolveAssetSource(DEMO_SATELLITE_SOURCE);
    if (resolved?.uri) return resolved.uri;
  } catch {
    // fall through
  }
  return '';
}

/** URI for the pre-analysed demo farm image (post-analyse + Home). */
export function demoAnalysedFarmUri(): string {
  try {
    const resolved = Image.resolveAssetSource(DEMO_ANALYSED_FARM_SOURCE);
    if (resolved?.uri) return resolved.uri;
  } catch {
    // fall through
  }
  return '';
}

/** Prefer user pick; otherwise bundled raw demo sat (pre-analyse). */
export function resolveSatelliteUri(uri: string | null | undefined): string | null {
  const trimmed = uri?.trim();
  if (trimmed) return trimmed;
  const demo = demoSatelliteUri();
  return demo || null;
}

/** Prefer saved URI; fall back to pre-analysed demo visual. */
export function resolveAnalysedFarmUri(uri: string | null | undefined): string | null {
  const trimmed = uri?.trim();
  if (trimmed) return trimmed;
  const analysed = demoAnalysedFarmUri();
  return analysed || null;
}

/** Fresh unverified record copies for extract reveal. */
export function cloneDemoRecords(): ExtractedRecord[] {
  return raw.records.map((r) => ({
    id: r.id,
    kind: r.kind,
    date: r.date ?? null,
    crop: r.crop ?? null,
    quantity_kg: r.quantity_kg ?? null,
    price_thb_per_kg: r.price_thb_per_kg ?? null,
    amount_thb: r.amount_thb ?? null,
    counterparty: r.counterparty ?? null,
    repayment_terms: r.repayment_terms ?? null,
    debt_thb: r.debt_thb ?? null,
    notes: r.notes ?? null,
    verified: false,
    source_image: r.source_image ?? 'demo-fixture',
  }));
}

export function demoDetectParcelsResponse(): DetectParcelsResponse {
  return {
    parcels: raw.parcels.map((p) => ({
      id: p.id,
      box: { ...p.box },
      confidence: 0.92,
    })),
    source: 'fallback',
    disclaimer_th: raw.detect_disclaimer_th,
    disclaimer_en: raw.detect_disclaimer_en,
  };
}

export function demoExtractRecordsResponse(): ExtractRecordsResponse {
  const records = cloneDemoRecords();
  const history = rollHistory(records);
  return {
    records,
    history,
    source: 'fallback',
    verified: false,
    disclaimer_th: raw.extract_disclaimer_th,
    disclaimer_en: raw.extract_disclaimer_en,
  };
}

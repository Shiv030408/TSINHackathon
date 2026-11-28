/**
 * Demo farm fixture — Somchai’s seed plots + template parcel boxes.
 * Used on Home when onboarding has no satellite / parcels yet.
 */
import type { ImageSourcePropType } from 'react-native';

import type { OnboardingParcel } from './storage';

/** Bundled aerial stand-in (offline-friendly). */
export const DEMO_SATELLITE_SOURCE: ImageSourcePropType = require('../../assets/images/demo-farm-satellite.jpg');

/** Matches API seed plots (15 rai rice + 8 rai cassava) and detect-parcels fallback boxes. */
export const DEMO_FARM_PARCELS: OnboardingParcel[] = [
  {
    id: 'demo-parcel-rice',
    crop: 'jasmine_rice',
    area_rai: 15,
    planted_on: '2025-09-17',
    harvest_on: '2025-12-01',
    qty_kg: null,
    costs_thb: null,
    income_thb: null,
    box: { x: 0.08, y: 0.12, width: 0.38, height: 0.32 },
  },
  {
    id: 'demo-parcel-cassava',
    crop: 'cassava',
    area_rai: 8,
    planted_on: '2025-08-24',
    harvest_on: null,
    qty_kg: null,
    costs_thb: null,
    income_thb: null,
    box: { x: 0.52, y: 0.18, width: 0.36, height: 0.28 },
  },
];

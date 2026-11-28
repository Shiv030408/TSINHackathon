/**
 * Demo default: every cold launch shows onboarding.
 * Override with EXPO_PUBLIC_FORCE_ONBOARDING=false in app/.env to keep completion.
 */
export const FORCE_ONBOARDING =
  (process.env.EXPO_PUBLIC_FORCE_ONBOARDING ?? 'true').toLowerCase() === 'true';

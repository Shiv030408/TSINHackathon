/** HarvestLens visual tokens — premium Thai farm finance (rice-green + straw gold). */
import { Platform } from 'react-native';

export const colors = {
  /** Soft field mist — 60% surface */
  bg: '#E8F0E4',
  bgElevated: '#F7FBF5',
  surface: '#D8E6D2',
  surfaceMuted: '#C5D6BE',
  border: '#B4C8AC',
  borderSoft: 'rgba(27, 77, 46, 0.10)',

  /** Deep rice / ink — 30% */
  text: '#13281A',
  textSecondary: 'rgba(19, 40, 26, 0.78)',
  /** Stronger muted ink for WCAG-ish captions on light surfaces */
  textMuted: 'rgba(19, 40, 26, 0.78)',
  textOnPrimary: '#F7FBF5',
  textOnPrimaryMuted: 'rgba(247, 251, 245, 0.88)',
  textOnAccent: '#1A1408',

  /** Asset-type accents (land stays brand green) */
  assetLand: '#1B4D2E',
  assetEquipment: '#3D6B8C',
  assetLivestock: '#8B5E3C',
  assetCrop: '#C49A3C',

  /** Brand green — 10% accent moments */
  primary: '#1B4D2E',
  primaryMid: '#2A6B40',
  primarySoft: '#D4E8D6',
  primaryGhost: 'rgba(27, 77, 46, 0.06)',

  /** Warm straw / harvest gold */
  accent: '#C49A3C',
  accentSoft: '#F3E6C4',
  accentDeep: '#8F6A1C',

  danger: '#A33A2C',
  dangerSoft: '#F8E4E0',
  warning: '#A67C12',
  warningSoft: '#F6EBD0',
  success: '#1B4D2E',
  successSoft: '#D4E8D6',

  mic: '#163F26',
  tabInactive: '#6B7D68',
  white: '#FFFFFF',
  black: '#0A120C',

  /** Atmospheric gradient stops */
  atmosphereTop: '#DDEDD6',
  atmosphereMid: '#E8F0E4',
  atmosphereBottom: '#F4F7F0',
  heroGreen: '#1B4D2E',
  heroGreenDeep: '#0F3320',
} as const;

/** 8-point grid (also allows 4pt half-steps). */
export const spacing = {
  xxs: 4,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  section: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

/**
 * Always-available platform fonts. Custom Google fonts are applied at render time
 * via `useAppFonts()` when load succeeds — never bake unloaded PostScript names
 * into StyleSheets (iOS renders those as invisible text → blank white UI).
 */
const systemSans = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'system-ui',
}) as string;

const systemSansMedium = Platform.select({
  ios: 'System',
  android: 'sans-serif-medium',
  default: 'system-ui',
}) as string;

const systemSansBold = Platform.select({
  ios: 'System',
  android: 'sans-serif-bold',
  default: 'system-ui',
}) as string;

const systemSerif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
}) as string;

export const systemFonts = {
  sans: systemSans,
  sansMedium: systemSansMedium,
  sansSemi: systemSansBold,
  sansBold: systemSansBold,
  display: systemSerif,
  displayBold: systemSerif,
  money: systemSansBold,
} as const;

/** PostScript names registered by @expo-google-fonts/* after a successful load. */
export const customFonts = {
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemi: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  display: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  money: 'DMSans_700Bold',
} as const;

export type FontPack = typeof systemFonts;

/**
 * StyleSheet-safe default: system fonts so first paint is never blank.
 * Prefer `useAppFonts().fonts` in components that can take runtime styles.
 */
export const fonts: FontPack = { ...systemFonts };

export const shadows = {
  card: {
    shadowColor: '#13281A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  fab: {
    shadowColor: '#0F3320',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  soft: {
    shadowColor: '#1B4D2E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
} as const;

export const motion = {
  screenEnterMs: 420,
  cardStaggerMs: 70,
  pressMs: 160,
} as const;

export const hitSlop = {
  sm: { top: 8, bottom: 8, left: 8, right: 8 },
  md: { top: 12, bottom: 12, left: 12, right: 12 },
} as const;

/** Minimum touch target (iOS HIG / skill). */
export const touchTarget = 44;

/** Tab bar heights — keep in sync with `app/(tabs)/_layout.tsx`. */
export const tabBarLayout = {
  heightIos: 88,
  heightAndroid: 64,
  /** Web uses the android-sized bar in our tabs layout. */
  heightWeb: 64,
} as const;

/** Clear air between tab bar top and FAB bottom edge. */
const FAB_TAB_GAP = 24;

/** Shared layout — web readability + FAB/tab clearance. */
export const layout = {
  contentMaxWidth: 720,
  /** Scroll padding so last cards clear FAB + tab bar */
  scrollBottomClearance: 168,
  /**
   * FAB `bottom` offset = tab bar height + gap.
   * Must clear tab icons/labels (esp. Assets on the right). Safe-area is
   * already baked into the iOS tab bar height; MicButton does not add insets.
   */
  fabBottomIos: tabBarLayout.heightIos + FAB_TAB_GAP,
  fabBottomAndroid: tabBarLayout.heightAndroid + FAB_TAB_GAP,
  fabBottomWeb: tabBarLayout.heightWeb + FAB_TAB_GAP,
} as const;

export const typography = {
  brand: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 30,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  caption: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  money: {
    fontFamily: fonts.money,
    fontSize: 22,
    lineHeight: 28,
    color: colors.primary,
    fontVariant: ['tabular-nums'] as const,
  },
  moneyHero: {
    fontFamily: fonts.money,
    fontSize: 32,
    lineHeight: 38,
    color: colors.textOnPrimary,
    fontVariant: ['tabular-nums'] as const,
  },
  label: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: colors.textSecondary,
    textTransform: 'uppercase' as const,
  },
};

/** Format integer THB with proper minus sign (−฿600, not ฿-600). */
export function formatThb(amount: number, lang: 'en' | 'th' = 'th'): string {
  const locale = lang === 'en' ? 'en-US' : 'th-TH';
  const abs = Math.abs(Math.round(amount));
  const body = new Intl.NumberFormat(locale).format(abs);
  return amount < 0 ? `−฿${body}` : `฿${body}`;
}

/** Rewrite embedded -฿600 / ฿-600 style strings inside API copy. */
export function normalizeThbInText(text: string): string {
  return text
    .replace(/฿-(\d[\d,]*)/g, '−฿$1')
    .replace(/-฿(\d[\d,]*)/g, '−฿$1');
}

/** Compact cashflow axis label, e.g. −฿1k. */
export function formatThbCompactK(amount: number): string {
  const k = Math.round(amount / 1000);
  const abs = Math.abs(k);
  return k < 0 ? `−฿${abs}k` : `฿${abs}k`;
}

/** Humanize API snake_case keys for UI (jasmine_rice → Jasmine rice). */
export function humanizeKey(key: string): string {
  const spaced = key.replace(/_/g, ' ').trim();
  if (!spaced) return key;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

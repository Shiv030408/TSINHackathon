/**
 * HarvestLens visual tokens — Apple HIG-inspired (iOS finance calm).
 *
 * Semantic roles mirror UIKit dynamic colors (grouped backgrounds, label
 * hierarchy) while keeping HarvestLens rice-green as the single accent.
 * See apple-design-skill: color.md › System colors, typography.md › iOS,
 * layout.md › Guides and safe areas, buttons.md › 44×44.
 */
import { Platform } from 'react-native';

export const colors = {
  /** Grouped system background — content layer (60%) */
  bg: '#F2F2F7',
  bgElevated: '#FFFFFF',
  /** secondarySystemGroupedBackground */
  surface: '#FFFFFF',
  surfaceMuted: '#E5E5EA',
  /** Separators */
  border: '#C6C6C8',
  borderSoft: 'rgba(60, 60, 67, 0.12)',
  separator: 'rgba(60, 60, 67, 0.29)',

  /** Label hierarchy (label / secondary / tertiary) */
  text: '#000000',
  textSecondary: 'rgba(60, 60, 67, 0.72)',
  textMuted: 'rgba(60, 60, 67, 0.48)',
  textOnPrimary: '#FFFFFF',
  textOnPrimaryMuted: 'rgba(255, 255, 255, 0.78)',
  textOnAccent: '#1A1408',

  /** Asset-type accents (land stays brand green) */
  assetLand: '#1B4332',
  assetEquipment: '#3A5F78',
  assetLivestock: '#7A5234',
  assetCrop: '#A8842E',

  /** Brand tint — reserved for primary actions + selected tab (10%) */
  primary: '#1B4332',
  primaryMid: '#2D6A4F',
  primarySoft: '#E8F0EC',
  primaryGhost: 'rgba(27, 67, 50, 0.06)',

  /** Warm harvest gold — secondary signal only */
  accent: '#B08D2E',
  accentSoft: '#F5F0E0',
  accentDeep: '#6B5414',

  danger: '#FF3B30',
  dangerSoft: '#FFE5E3',
  warning: '#FF9500',
  warningSoft: '#FFF1DB',
  success: '#1B4332',
  successSoft: '#E8F0EC',

  mic: '#1B4332',
  /** Tab dock — high-contrast black (active solid, idle muted). */
  tabActive: '#000000',
  tabInactive: 'rgba(0, 0, 0, 0.42)',
  tabActiveSoft: 'rgba(0, 0, 0, 0.06)',
  white: '#FFFFFF',
  black: '#000000',

  /** Soft field atmosphere under content */
  atmosphereTop: '#E8EEE9',
  atmosphereMid: '#F2F2F7',
  atmosphereBottom: '#F7F7FA',
  heroGreen: '#1B4332',
  heroGreenDeep: '#0F2B20',

  /**
   * Liquid-glass / frosted dock (functional layer only).
   * Slightly denser fill + clearer rim so the floating pill reads on light bg.
   */
  glassFill: 'rgba(255, 255, 255, 0.78)',
  glassFillAndroid: 'rgba(255, 255, 255, 0.96)',
  glassBorder: 'rgba(0, 0, 0, 0.08)',
  glassHighlight: 'rgba(255, 255, 255, 0.92)',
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

/**
 * Continuous corner radii — iOS-like (larger than Material).
 * Cards use xl; chips/inputs use lg; pills stay full.
 */
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 999,
} as const;

/** iOS continuous corners — use on cards, chips, FABs. */
export const continuous = { borderCurve: 'continuous' as const };

/**
 * Always-available platform fonts. Prefer system (SF Pro on iOS) so first
 * paint is never blank. Custom Google fonts are applied at render time via
 * `useAppFonts()` when load succeeds — never bake unloaded PostScript names
 * into StyleSheets.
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

/** Display uses system sans for Apple HIG familiarity (brand via color/weight). */
const systemDisplay = systemSans;
const systemDisplayBold = systemSansBold;

export const systemFonts = {
  sans: systemSans,
  sansMedium: systemSansMedium,
  sansSemi: systemSansBold,
  sansBold: systemSansBold,
  display: systemDisplay,
  displayBold: systemDisplayBold,
  money: systemSansBold,
} as const;

/** PostScript names registered by @expo-google-fonts/* after a successful load. */
export const customFonts = {
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemi: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  display: 'DMSans_700Bold',
  displayBold: 'DMSans_700Bold',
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
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  fab: {
    shadowColor: '#0F2B20',
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  soft: {
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  /** Floating glass tab dock — soft lift + edge definition. */
  dock: {
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
} as const;

export const motion = {
  screenEnterMs: 380,
  cardStaggerMs: 56,
  pressMs: 140,
} as const;

export const hitSlop = {
  sm: { top: 8, bottom: 8, left: 8, right: 8 },
  md: { top: 12, bottom: 12, left: 12, right: 12 },
} as const;

/** Minimum touch target (iOS HIG / buttons.md). */
export const touchTarget = 44;

/**
 * Floating tab dock geometry — keep in sync with `app/(tabs)/_layout.tsx`.
 * Occupied height = contentHeight + floatMargin + max(safe-area bottom, minBottomInset).
 * Fallbacks assume a typical home-indicator (~34) / gesture inset.
 */
export const tabBarLayout = {
  /** Icon + label row inside the floating pill (not including float margin / safe area). */
  contentHeight: 56,
  /** Floor when safe-area reports 0 (web / some Android). */
  minBottomInset: 8,
  /** Gap between dock bottom edge and the safe-area / home indicator. */
  floatMargin: 12,
  /** Horizontal inset from screen edges — clear side margins so the pill floats. */
  floatInset: 20,
  /** Fallback totals (content + inset + float margin) when insets are unavailable. */
  heightIos: 56 + 34 + 12,
  heightAndroid: 56 + 12 + 12,
  heightWeb: 56 + 8 + 12,
} as const;

/** Clear air between dock top and FAB bottom edge (Assets must stay tappable). */
export const FAB_TAB_GAP = 36;

/** Mic FAB diameter — used for scroll clearance math. */
export const FAB_SIZE = 56;

/** Shared layout — web readability + FAB/tab clearance. */
export const layout = {
  contentMaxWidth: 680,
  /** Screen body padding (HIG content margins ~16–20). Symmetric L/R — never add FAB gutter. */
  screenPadding: spacing.md,
  /**
   * Scroll padding so last cards clear FAB + floating dock.
   * = fabBottom fallback + FAB_SIZE + small cushion.
   */
  scrollBottomClearance: tabBarLayout.heightIos + FAB_TAB_GAP + FAB_SIZE + 8,
  /**
   * FAB `bottom` fallbacks = dock occupied height + gap.
   * Prefer `fabBottomForInset(safeAreaBottom)` in MicButton so clearance
   * tracks the live dock on every device.
   */
  fabBottomIos: tabBarLayout.heightIos + FAB_TAB_GAP,
  fabBottomAndroid: tabBarLayout.heightAndroid + FAB_TAB_GAP,
  fabBottomWeb: tabBarLayout.heightWeb + FAB_TAB_GAP,
} as const;

/** Screen-bottom → dock top (content + float margin + safe-area). */
export function tabBarOccupiedHeight(safeAreaBottom: number): number {
  const bottomInset = Math.max(safeAreaBottom, tabBarLayout.minBottomInset);
  return tabBarLayout.contentHeight + tabBarLayout.floatMargin + bottomInset;
}

/** Live FAB offset: floating dock top + gap above the bar. */
export function fabBottomForInset(safeAreaBottom: number): number {
  return tabBarOccupiedHeight(safeAreaBottom) + FAB_TAB_GAP;
}

/**
 * Typography — aligned to iOS Dynamic Type Large (default) where practical.
 * Body 17, Title 2 ~22, Large Title ~34; min readable 11.
 */
export const typography = {
  brand: {
    fontFamily: fonts.displayBold,
    fontSize: 34,
    lineHeight: 41,
    letterSpacing: 0.37,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.36,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 17,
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
    fontSize: 34,
    lineHeight: 41,
    color: colors.textOnPrimary,
    fontVariant: ['tabular-nums'] as const,
  },
  label: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.08,
    color: colors.textSecondary,
    textTransform: 'uppercase' as const,
  },
  footnote: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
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

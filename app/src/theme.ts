/** HarvestLens visual tokens — warm paddy green / earth, light UI. */

export const colors = {
  bg: '#F3F7F0',
  bgElevated: '#FFFFFF',
  surface: '#E7EFE3',
  border: '#C9D6C2',
  text: '#1C2A1A',
  textMuted: '#5A6B56',
  primary: '#2F6B3A',
  primarySoft: '#D7EAD9',
  accent: '#C47A1A',
  danger: '#B33A2B',
  warning: '#B8840F',
  success: '#2F6B3A',
  mic: '#1F4D2A',
  tabInactive: '#7A8B76',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const, color: colors.text },
  subtitle: { fontSize: 16, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  caption: { fontSize: 13, fontWeight: '400' as const, color: colors.textMuted },
  money: { fontSize: 20, fontWeight: '700' as const, color: colors.primary },
};

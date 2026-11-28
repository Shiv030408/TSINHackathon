import { StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius, spacing, typography } from '../theme';

type Props = {
  title: string;
  subtitle?: string;
  /** Show HarvestLens brand mark above the screen title */
  showBrand?: boolean;
};

/**
 * Large-title style header — brand is a quiet signal; title is Title 1 scale
 * (typography.md › Conveying hierarchy; branding.md: brand defers to content).
 */
export function BrandHeader({ title, subtitle, showBrand = true }: Props) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();

  return (
    <View style={styles.wrap}>
      {showBrand ? (
        <View style={styles.brandRow}>
          <View style={styles.brandMark} />
          <Text
            style={[styles.brand, { fontFamily: active.sansSemi }]}
            accessibilityRole="header">
            {t.appName}
          </Text>
        </View>
      ) : null}
      <Text style={[styles.title, { fontFamily: active.displayBold }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.sub, { fontFamily: active.sans }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, marginBottom: spacing.xs },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 2,
  },
  brandMark: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: colors.primary,
  },
  brand: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.2,
    color: colors.textSecondary,
  },
  title: {
    ...typography.title,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.36,
  },
  sub: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
});

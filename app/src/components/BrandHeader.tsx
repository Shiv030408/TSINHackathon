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

/** One-composition screen header: brand + title + supporting line. */
export function BrandHeader({ title, subtitle, showBrand = true }: Props) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();

  return (
    <View style={styles.wrap}>
      {showBrand ? (
        <View style={styles.brandRow}>
          <View style={styles.brandMark} />
          <Text
            style={[styles.brand, { fontFamily: active.displayBold }]}
            accessibilityRole="header">
            {t.appName}
          </Text>
        </View>
      ) : null}
      <Text style={[styles.title, { fontFamily: active.display }]}>{title}</Text>
      {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginBottom: spacing.xs },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandMark: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    ...continuous,
    backgroundColor: colors.accent,
  },
  brand: {
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.accentDeep,
  },
  title: {
    ...typography.title,
    fontSize: 26,
    lineHeight: 32,
  },
  sub: {
    ...typography.caption,
    color: colors.textMuted,
  },
});

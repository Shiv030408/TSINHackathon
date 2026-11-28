import { StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, fonts, spacing, typography } from '../theme';

type Props = {
  title: string;
  subtitle?: string;
  /** Show HarvestLens brand mark above the screen title */
  showBrand?: boolean;
};

/** One-composition screen header: brand + title + supporting line. */
export function BrandHeader({ title, subtitle, showBrand = true }: Props) {
  const { t } = useLanguage();

  return (
    <View style={styles.wrap}>
      {showBrand ? (
        <Text style={styles.brand} accessibilityRole="header">
          {t.appName}
        </Text>
      ) : null}
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  brand: {
    fontFamily: fonts.displayBold,
    fontSize: 13,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.accentDeep,
  },
  title: {
    ...typography.title,
  },
  sub: {
    ...typography.caption,
    color: colors.textMuted,
  },
});

import { StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing, typography } from '../theme';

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
        <Text
          style={[styles.brand, { fontFamily: active.displayBold }]}
          accessibilityRole="header">
          {t.appName}
        </Text>
      ) : null}
      <Text style={[styles.title, { fontFamily: active.display }]}>{title}</Text>
      {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  brand: {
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
    color: colors.textSecondary,
  },
});

import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing, typography } from '../theme';

type Props = {
  title: string;
  subtitle?: string;
  /** Show HarvestLens brand mark above the screen title */
  showBrand?: boolean;
  /** Optional trailing action (e.g. Home's "My farm" button). */
  right?: ReactNode;
};

/** One-composition screen header: brand + title + supporting line. */
export function BrandHeader({ title, subtitle, showBrand = true, right }: Props) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();

  const text = (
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

  if (!right) return text;
  return (
    <View style={styles.row}>
      <View style={styles.grow}>{text}</View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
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

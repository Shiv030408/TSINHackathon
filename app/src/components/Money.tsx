import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, formatThb, typography } from '../theme';

type Props = {
  amount: number;
  style?: StyleProp<TextStyle>;
  /** Shrink long amounts to one line (StatTile / narrow cards). */
  fit?: boolean;
};

/** Formats integer THB as ฿12,500 — tabular nums; negatives as −฿600. */
export function Money({ amount, style, fit = false }: Props) {
  const { lang } = useLanguage();
  const formatted = formatThb(amount, lang);
  return (
    <Text
      style={[styles.money, amount < 0 && styles.negative, fit && styles.fit, style]}
      numberOfLines={fit ? 1 : undefined}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.62 : undefined}
      accessibilityLabel={`${formatted} THB`}>
      {formatted}
    </Text>
  );
}

const styles = StyleSheet.create({
  money: {
    ...typography.money,
    color: colors.primary,
  },
  fit: {
    width: '100%',
    flexShrink: 1,
  },
  negative: {
    color: colors.danger,
  },
});

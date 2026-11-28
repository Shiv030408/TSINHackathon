import { StyleSheet, Text, TextStyle } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, formatThb, typography } from '../theme';

type Props = {
  amount: number;
  style?: TextStyle;
};

/** Formats integer THB as ฿12,500 — tabular nums; negatives as −฿600. */
export function Money({ amount, style }: Props) {
  const { lang } = useLanguage();
  const formatted = formatThb(amount, lang);
  return (
    <Text
      style={[styles.money, amount < 0 && styles.negative, style]}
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
  negative: {
    color: colors.danger,
  },
});

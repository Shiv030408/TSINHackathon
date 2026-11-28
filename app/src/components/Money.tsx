import { StyleSheet, Text, TextStyle } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, typography } from '../theme';

type Props = {
  amount: number;
  style?: TextStyle;
};

/** Formats integer THB as ฿12,500 — tabular nums for trust. */
export function Money({ amount, style }: Props) {
  const { lang } = useLanguage();
  const locale = lang === 'en' ? 'en-US' : 'th-TH';
  const formatted = new Intl.NumberFormat(locale).format(Math.round(amount));
  return (
    <Text
      style={[styles.money, style]}
      accessibilityLabel={`${formatted} THB`}>
      ฿{formatted}
    </Text>
  );
}

const styles = StyleSheet.create({
  money: {
    ...typography.money,
    color: colors.primary,
  },
});

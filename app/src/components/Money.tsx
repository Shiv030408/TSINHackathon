import { StyleSheet, Text, TextStyle } from 'react-native';

import { colors, typography } from '../theme';

type Props = {
  amount: number;
  style?: TextStyle;
};

/** Formats integer THB as ฿12,500 */
export function Money({ amount, style }: Props) {
  const formatted = new Intl.NumberFormat('th-TH').format(Math.round(amount));
  return <Text style={[styles.money, style]}>฿{formatted}</Text>;
}

const styles = StyleSheet.create({
  money: {
    ...typography.money,
    color: colors.primary,
  },
});

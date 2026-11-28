import { StyleSheet, View } from 'react-native';

import { useLanguage } from '../../i18n/LanguageContext';
import { spacing } from '../../theme';
import { Field, QuickChips } from './Field';
import { addDays, addMonths, DEMO_TODAY, formatDate, isIsoDate } from './helpers';

export type QuickDate = 'today' | 'yesterday' | 'lastMonth' | 'nextWeek' | 'nextMonth' | 'in3Months';

function resolve(kind: QuickDate): string {
  switch (kind) {
    case 'today':
      return DEMO_TODAY;
    case 'yesterday':
      return addDays(DEMO_TODAY, -1);
    case 'lastMonth':
      return addMonths(DEMO_TODAY, -1);
    case 'nextWeek':
      return addDays(DEMO_TODAY, 7);
    case 'nextMonth':
      return addMonths(DEMO_TODAY, 1);
    case 'in3Months':
      return addMonths(DEMO_TODAY, 3);
  }
}

type Props = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string | null;
  quick?: QuickDate[];
};

/** YYYY-MM-DD text input with live validation and quick-pick chips. */
export function DateField({ label, value, onChange, error, quick = ['today'] }: Props) {
  const { t, lang } = useLanguage();
  const valid = isIsoDate(value);
  const helper = valid ? formatDate(value, lang) : t.form.dateHelper;

  return (
    <View style={styles.wrap}>
      <Field
        label={label}
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^\d-]/g, '').slice(0, 10))}
        placeholder={DEMO_TODAY}
        helper={helper}
        error={error}
        maxLength={10}
      />
      <QuickChips
        value={value}
        onSelect={onChange}
        options={quick.map((k) => ({ value: resolve(k), label: t.form.quick[k] }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
});

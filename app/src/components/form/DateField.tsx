import { useLanguage } from '../../i18n/LanguageContext';
import { colors } from '../../theme';
import { AppIcon } from '../AppIcon';
import { maskIsoDate } from './dates';
import { Field } from './Field';

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
};

/** Date input with a YYYY-MM-DD mask — no native picker dependency. */
export function DateField({ label, value, onChange, error }: Props) {
  const { t } = useLanguage();
  return (
    <Field
      label={label}
      value={value}
      onChangeText={(v) => onChange(maskIsoDate(v))}
      placeholder={t.myFarm.dateHint}
      keyboardType="number-pad"
      maxLength={10}
      error={error}
      leading={<AppIcon name="calendar" size={18} color={colors.textMuted} />}
    />
  );
}

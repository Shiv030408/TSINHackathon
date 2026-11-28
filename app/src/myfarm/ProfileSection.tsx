import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { client } from '../api/client';
import { Money } from '../components/Money';
import {
  Field,
  GhostButton,
  ListRow,
  PillButton,
  PrimaryButton,
  Sheet,
} from '../components/form';
import { useAppFonts } from '../fonts';
import { localize } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { colors } from '../theme';
import type { FarmerSummary, SummaryPatch } from '../types';
import { SectionCard } from './SectionCard';
import { friendlyError, parseWholeNumber } from './shared';

type Props = {
  summary: FarmerSummary | null;
  farmerId: string;
  onDone: (message: string) => void;
};

type Form = {
  name: string;
  nameEn: string;
  province: string;
  household: string;
  cash: string;
  savings: string;
  debt: string;
};

type FormErrors = Partial<Record<keyof Form, string>>;

function toForm(s: FarmerSummary): Form {
  return {
    name: s.name,
    nameEn: s.name_en ?? '',
    province: s.province,
    household: String(s.household_size),
    cash: String(s.cash_on_hand_thb),
    savings: String(s.savings_thb),
    debt: String(s.debt_thb),
  };
}

export function ProfileSection({ summary, farmerId, onDone }: Props) {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const m = t.myFarm;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const startEdit = () => {
    if (!summary) return;
    setForm(toForm(summary));
    setErrors({});
    setFormError(null);
    setOpen(true);
  };

  const set = (key: keyof Form) => (value: string) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  /** Validate and keep only the fields that changed. */
  const buildPatch = (f: Form, s: FarmerSummary): { patch: SummaryPatch; errs: FormErrors } => {
    const patch: SummaryPatch = {};
    const errs: FormErrors = {};
    const name = f.name.trim();
    const nameEn = f.nameEn.trim();
    const province = f.province.trim();
    if (name !== s.name) {
      if (!name) errs.name = m.errors.required;
      else patch.name = name;
    }
    if (nameEn !== (s.name_en ?? '')) {
      if (!nameEn) errs.nameEn = m.errors.required;
      else patch.name_en = nameEn;
    }
    if (province !== s.province) {
      if (!province) errs.province = m.errors.required;
      else patch.province = province;
    }
    const household = parseWholeNumber(f.household);
    if (household == null || household < 1) errs.household = m.errors.household;
    else if (household !== s.household_size) patch.household_size = household;

    const money: [keyof Form, keyof SummaryPatch, number][] = [
      ['cash', 'cash_on_hand_thb', s.cash_on_hand_thb],
      ['savings', 'savings_thb', s.savings_thb],
      ['debt', 'debt_thb', s.debt_thb],
    ];
    for (const [key, field, current] of money) {
      const n = parseWholeNumber(f[key]);
      if (n == null) errs[key] = m.errors.money;
      else if (n !== current) (patch as Record<string, number>)[field] = n;
    }
    return { patch, errs };
  };

  const save = async () => {
    if (!form || !summary || busy) return;
    const { patch, errs } = buildPatch(form, summary);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!Object.keys(patch).length) {
      setOpen(false);
      onDone(m.noChanges);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await client.updateSummary(patch, farmerId);
      setOpen(false);
      onDone(m.saved);
    } catch (e) {
      setFormError(friendlyError(e, t));
    } finally {
      setBusy(false);
    }
  };

  const name = summary ? localize(lang, summary.name_en, summary.name) : '—';

  return (
    <SectionCard
      title={m.profileTitle}
      action={
        <PillButton label={m.edit} icon="person" onPress={startEdit} disabled={!summary} />
      }>
      <ListRow first title={m.name} trailing={<Value text={name} />} />
      <ListRow title={m.province} trailing={<Value text={summary?.province ?? '—'} />} />
      <ListRow
        title={m.household}
        trailing={
          <Value
            text={summary ? m.people.replace('{n}', String(summary.household_size)) : '—'}
          />
        }
      />
      <ListRow
        title={m.cash}
        trailing={summary ? <Money amount={summary.cash_on_hand_thb} style={styles.money} /> : null}
      />
      <ListRow
        title={m.savings}
        trailing={summary ? <Money amount={summary.savings_thb} style={styles.money} /> : null}
      />
      <ListRow
        title={m.debt}
        trailing={
          summary ? (
            <Money amount={summary.debt_thb} style={[styles.money, styles.debt]} />
          ) : null
        }
      />

      <Sheet
        visible={open}
        title={m.editProfile}
        onClose={() => setOpen(false)}
        footer={
          <>
            {formError ? (
              <Text style={[styles.formError, { fontFamily: active.sansMedium }]}>{formError}</Text>
            ) : null}
            <PrimaryButton
              label={busy ? m.saving : m.save}
              disabled={busy}
              onPress={() => void save()}
            />
            <GhostButton label={m.cancel} onPress={() => setOpen(false)} />
          </>
        }>
        {form ? (
          <>
            <Field label={m.name} value={form.name} onChangeText={set('name')} error={errors.name} />
            <Field
              label={m.nameEn}
              value={form.nameEn}
              onChangeText={set('nameEn')}
              error={errors.nameEn}
            />
            <Field
              label={m.province}
              value={form.province}
              onChangeText={set('province')}
              error={errors.province}
            />
            <Field
              label={m.household}
              value={form.household}
              onChangeText={set('household')}
              keyboardType="number-pad"
              error={errors.household}
            />
            <Field
              label={`${m.cash} (฿)`}
              value={form.cash}
              onChangeText={set('cash')}
              keyboardType="number-pad"
              error={errors.cash}
            />
            <Field
              label={`${m.savings} (฿)`}
              value={form.savings}
              onChangeText={set('savings')}
              keyboardType="number-pad"
              error={errors.savings}
            />
            <Field
              label={`${m.debt} (฿)`}
              value={form.debt}
              onChangeText={set('debt')}
              keyboardType="number-pad"
              error={errors.debt}
            />
          </>
        ) : null}
      </Sheet>
    </SectionCard>
  );
}

function Value({ text }: { text: string }) {
  const { fonts: active } = useAppFonts();
  return (
    <Text style={[styles.value, { fontFamily: active.sansMedium }]} numberOfLines={1}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  value: {
    fontSize: 16,
    lineHeight: 21,
    color: colors.textSecondary,
    maxWidth: 200,
  },
  money: {
    fontSize: 17,
    lineHeight: 22,
  },
  debt: {
    color: colors.text,
  },
  formError: {
    fontSize: 14,
    lineHeight: 19,
    color: colors.danger,
    textAlign: 'center',
  },
});

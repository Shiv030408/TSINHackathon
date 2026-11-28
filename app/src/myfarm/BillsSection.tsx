import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { client } from '../api/client';
import { AppIcon } from '../components/AppIcon';
import { Money } from '../components/Money';
import {
  DateField,
  EmptyState,
  Field,
  isValidIsoDate,
  ListRow,
  PillButton,
  Sheet,
} from '../components/form';
import { containsThai, localize } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius } from '../theme';
import type { UpcomingExpense, UpcomingExpenseInput } from '../types';
import { EditorFooter, useRowEditor } from './editor';
import { SectionCard } from './SectionCard';
import { formatDay, parseWholeNumber } from './shared';
import { SourceBadge } from './SourceBadge';

type Props = {
  expenses: UpcomingExpense[];
  farmerId: string;
  onDone: (message: string) => void;
};

type Form = { label: string; amount: string; due: string };
type Errors = { label?: string; amount?: string; due?: string };

const blank = (): Form => ({ label: '', amount: '', due: '' });

export function BillsSection({ expenses, farmerId, onDone }: Props) {
  const { t, lang } = useLanguage();
  const m = t.myFarm;
  const [errors, setErrors] = useState<Errors>({});

  // Edit the label in the active language; keep the other language as-is.
  const fromRow = useMemo(
    () =>
      (r: UpcomingExpense): Form => ({
        label: localize(lang, r.label_en, r.label),
        amount: String(r.amount_thb),
        due: r.due_date,
      }),
    [lang],
  );
  const ed = useRowEditor<UpcomingExpense, Form>(fromRow, blank);

  const sorted = useMemo(
    () => [...expenses].sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0)),
    [expenses],
  );

  const openNew = () => {
    setErrors({});
    ed.openNew();
  };
  const openEdit = (r: UpcomingExpense) => {
    setErrors({});
    ed.openEdit(r);
  };

  const save = () => {
    const f = ed.form;
    if (!f || ed.busy) return;
    const label = f.label.trim();
    const amount = parseWholeNumber(f.amount);
    const errs: Errors = {};
    if (!label) errs.label = m.errors.required;
    if (amount == null || amount <= 0) errs.amount = m.errors.amount;
    if (!isValidIsoDate(f.due)) errs.due = m.errors.date;
    setErrors(errs);
    if (Object.keys(errs).length || amount == null) return;

    const row = ed.row;
    // The typed text becomes the label; non-Thai text also fills label_en so
    // English screens show it (a stale translation is never kept).
    const body: UpcomingExpenseInput = {
      due_date: f.due,
      amount_thb: amount,
      label,
      ...(containsThai(label) ? {} : { label_en: label }),
    };

    void ed.run(
      'save',
      () => (row ? client.updateExpense(row.id, body, farmerId) : client.addExpense(body, farmerId)),
      () => onDone(m.saved),
    );
  };

  const remove = () => {
    const row = ed.row;
    if (!row || ed.busy) return;
    void ed.run('delete', () => client.deleteExpense(row.id, farmerId), () => onDone(m.deleted));
  };

  return (
    <SectionCard title={m.billsTitle} action={<PillButton label={m.add} onPress={openNew} />}>
      {!sorted.length ? <EmptyState label={m.billsEmpty} icon="calendar" /> : null}
      {sorted.map((r, i) => (
        <ListRow
          key={r.id}
          first={i === 0}
          leading={
            <View style={styles.icon}>
              <AppIcon name="calendar" size={18} color={colors.accentDeep} />
            </View>
          }
          title={localize(lang, r.label_en, r.label) || r.label}
          subtitle={m.dueOn.replace('{date}', formatDay(r.due_date, lang))}
          trailing={<Money amount={r.amount_thb} style={styles.money} />}
          badge={<SourceBadge source={r.source} />}
          onPress={() => openEdit(r)}
        />
      ))}

      <Sheet
        visible={ed.open}
        title={ed.row ? m.editBill : m.addBill}
        onClose={ed.close}
        footer={
          <EditorFooter
            editing={!!ed.row}
            busy={ed.busy}
            formError={ed.formError}
            onSave={save}
            onDelete={remove}
            onCancel={ed.close}
          />
        }>
        {ed.form ? (
          <>
            <Field
              label={m.billLabel}
              value={ed.form.label}
              onChangeText={(label) => ed.update({ label })}
              error={errors.label}
            />
            <Field
              label={m.amount}
              value={ed.form.amount}
              onChangeText={(amount) => ed.update({ amount })}
              keyboardType="number-pad"
              placeholder="0"
              error={errors.amount}
            />
            <DateField
              label={m.dueDate}
              value={ed.form.due}
              onChange={(due) => ed.update({ due })}
              error={errors.due}
            />
          </>
        ) : null}
      </Sheet>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    ...continuous,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  money: {
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
  },
});

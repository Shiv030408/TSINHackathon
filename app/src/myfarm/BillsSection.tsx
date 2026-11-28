import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { client } from '../api/client';
import { Money } from '../components/Money';
import {
  addMonths,
  DateField,
  DEMO_TODAY,
  EmptyState,
  Field,
  fill,
  formatDate,
  ListRow,
  numToRaw,
  parseNum,
  Sheet,
  validate,
} from '../components/form';
import { localize } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, fonts } from '../theme';
import type { UpcomingExpense, UpcomingExpenseInput } from '../types';
import { CollectionApi, useCollection, useEditor } from './hooks';
import {
  FormError,
  SectionCard,
  SectionStatus,
  SheetFooter,
  SourceBadge,
  useConfirmDelete,
} from './shared';

const api: CollectionApi<UpcomingExpense, UpcomingExpenseInput> = {
  list: () => client.listExpenses(),
  add: (i) => client.addExpense(i),
  update: (id, i) => client.updateExpense(id, i),
  remove: (id) => client.deleteExpense(id),
};

type Form = { label: string; labelEn: string; amount: string; due: string };

const empty = (): Form => ({ label: '', labelEn: '', amount: '', due: addMonths(DEMO_TODAY, 1) });
const fromRow = (r: UpcomingExpense): Form => ({
  label: r.label ?? '',
  labelEn: r.label_en ?? '',
  amount: numToRaw(r.amount_thb),
  due: r.due_date,
});

export function BillsSection() {
  const { t, lang } = useLanguage();
  const m = t.myFarm.bills;
  const { rows, error, load, save, remove } = useCollection(api);
  const ed = useEditor<UpcomingExpense, Form, UpcomingExpenseInput>({
    empty,
    fromRow,
    validate: (f, tt) => ({
      label: validate.required(f.label, tt),
      amount: validate.positive(f.amount, tt),
      due: validate.date(f.due, tt),
    }),
    toInput: (f) => ({
      due_date: f.due,
      label: f.label.trim(),
      ...(f.labelEn.trim() ? { label_en: f.labelEn.trim() } : {}),
      amount_thb: Math.round(parseNum(f.amount)),
    }),
    save,
    reload: load,
    savedMessage: m.saved,
  });
  const confirmDelete = useConfirmDelete(remove, m.deleted);
  const label = (r: UpcomingExpense) => localize(lang, r.label_en, r.label) || r.label;

  const sorted = useMemo(
    () => (rows ?? []).slice().sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [rows],
  );

  return (
    <SectionCard title={m.title} sub={m.sub} addLabel={m.add} onAdd={() => ed.open()}>
      {!rows ? (
        <SectionStatus error={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState icon="📅" title={m.emptyTitle} body={m.emptyBody} actionLabel={m.add} onAction={() => ed.open()} />
      ) : (
        <View>
          {sorted.map((r, i) => (
            <ListRow
              key={r.id}
              divider={i > 0}
              leading="📅"
              title={label(r)}
              subtitle={fill(m.due, { date: formatDate(r.due_date, lang) })}
              badges={<SourceBadge source={r.source} />}
              trailing={<Money amount={r.amount_thb} style={styles.money} />}
              onPress={() => ed.open(r)}
              onDelete={() => void confirmDelete(r.id, label(r))}
            />
          ))}
        </View>
      )}

      <Sheet
        visible={ed.visible}
        onClose={ed.close}
        title={ed.isNew ? m.add : m.edit}
        footer={
          <SheetFooter
            isNew={ed.isNew}
            saving={ed.saving}
            onSave={() => void ed.submit()}
            onDelete={async () => {
              const row = rows?.find((r) => r.id === ed.editingId);
              if (row && (await confirmDelete(row.id, label(row)))) ed.close();
            }}
          />
        }>
        <Field
          label={m.label}
          value={ed.form.label}
          onChangeText={(v) => ed.set('label', v)}
          placeholder={m.labelPlaceholder}
          error={ed.errors.label}
        />
        <Field label={m.labelEn} value={ed.form.labelEn} onChangeText={(v) => ed.set('labelEn', v)} />
        <Field
          label={m.amount}
          value={ed.form.amount}
          onChangeText={(v) => ed.set('amount', v)}
          numeric
          prefix="฿"
          placeholder="18,000"
          error={ed.errors.amount}
        />
        <DateField
          label={m.dueDate}
          value={ed.form.due}
          onChange={(v) => ed.set('due', v)}
          error={ed.errors.due}
          quick={['nextWeek', 'nextMonth', 'in3Months']}
        />
        <FormError message={ed.formError} />
      </Sheet>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  money: { fontSize: 15, lineHeight: 20, fontFamily: fonts.money, color: colors.text },
});

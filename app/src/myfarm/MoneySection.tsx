import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { client } from '../api/client';
import { AppIcon } from '../components/AppIcon';
import { Money } from '../components/Money';
import {
  Chip,
  ChipRow,
  DateField,
  EmptyState,
  Field,
  isValidIsoDate,
  ListRow,
  PillButton,
  Segmented,
  Sheet,
} from '../components/form';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius, spacing } from '../theme';
import type {
  Transaction,
  TransactionInput,
  TransactionKind,
  TransactionRecurring,
} from '../types';
import { EditorFooter, useRowEditor } from './editor';
import { SectionCard } from './SectionCard';
import {
  categoryInputValue,
  categoryLabel,
  EXPENSE_CATEGORIES,
  formatDay,
  INCOME_CATEGORIES,
  normalizeCategory,
  parseWholeNumber,
} from './shared';
import { SourceBadge } from './SourceBadge';

type Props = {
  transactions: Transaction[];
  farmerId: string;
  onDone: (message: string) => void;
};

type Form = {
  kind: TransactionKind;
  category: string;
  amount: string;
  date: string;
  recurring: TransactionRecurring;
};

type Errors = { category?: string; amount?: string; date?: string };

const COLLAPSED_COUNT = 6;
const RECURRING: TransactionRecurring[] = ['none', 'monthly', 'yearly'];

const fromRow = (r: Transaction): Form => ({
  kind: r.kind,
  category: r.category,
  amount: String(r.amount_thb),
  date: r.date,
  recurring: r.recurring,
});

const blank = (): Form => ({
  kind: 'expense',
  category: 'fertiliser',
  amount: '',
  date: '',
  recurring: 'none',
});

export function MoneySection({ transactions, farmerId, onDone }: Props) {
  const { t, lang } = useLanguage();
  const { fonts: active } = useAppFonts();
  const m = t.myFarm;
  const ed = useRowEditor<Transaction, Form>(fromRow, blank);
  const [errors, setErrors] = useState<Errors>({});
  const [expanded, setExpanded] = useState(false);

  const sorted = useMemo(
    () => [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [transactions],
  );
  const visible = expanded ? sorted : sorted.slice(0, COLLAPSED_COUNT);

  const openNew = () => {
    setErrors({});
    ed.openNew();
  };
  const openEdit = (r: Transaction) => {
    setErrors({});
    ed.openEdit(r);
  };

  const save = () => {
    const f = ed.form;
    if (!f || ed.busy) return;
    const amount = parseWholeNumber(f.amount);
    const category = normalizeCategory(f.category, t);
    const errs: Errors = {};
    if (!category) errs.category = m.errors.required;
    if (amount == null || amount <= 0) errs.amount = m.errors.amount;
    if (!isValidIsoDate(f.date)) errs.date = m.errors.date;
    setErrors(errs);
    if (Object.keys(errs).length || amount == null) return;
    const body: TransactionInput = {
      date: f.date,
      kind: f.kind,
      category,
      amount_thb: amount,
      recurring: f.recurring,
    };
    const row = ed.row;
    void ed.run(
      'save',
      () =>
        row
          ? client.updateTransaction(row.id, body, farmerId)
          : client.addTransaction(body, farmerId),
      () => onDone(m.saved),
    );
  };

  const remove = () => {
    const row = ed.row;
    if (!row || ed.busy) return;
    void ed.run(
      'delete',
      () => client.deleteTransaction(row.id, farmerId),
      () => onDone(m.deleted),
    );
  };

  const quick = ed.form?.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <SectionCard title={m.moneyTitle} action={<PillButton label={m.add} onPress={openNew} />}>
      {!sorted.length ? <EmptyState label={m.moneyEmpty} icon="money" /> : null}
      {visible.map((r, i) => {
        const income = r.kind === 'income';
        return (
          <ListRow
            key={r.id}
            first={i === 0}
            leading={
              <View style={[styles.icon, income ? styles.iconIncome : styles.iconExpense]}>
                <AppIcon
                  name={income ? 'money' : 'receipt'}
                  size={18}
                  color={income ? colors.primary : colors.danger}
                />
              </View>
            }
            title={categoryLabel(r.category, t)}
            subtitle={[
              formatDay(r.date, lang),
              r.recurring !== 'none' ? m.recurrings[r.recurring] : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            trailing={
              <Money
                amount={income ? r.amount_thb : -r.amount_thb}
                style={[styles.money, income && styles.moneyIncome]}
              />
            }
            badge={<SourceBadge source={r.source} />}
            onPress={() => openEdit(r)}
          />
        );
      })}
      {sorted.length > COLLAPSED_COUNT ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded((v) => !v)}
          hitSlop={8}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <Text style={[styles.moreText, { fontFamily: active.sansSemi }]}>
            {expanded ? m.showLess : m.showAll.replace('{n}', String(sorted.length))}
          </Text>
        </Pressable>
      ) : null}

      <Sheet
        visible={ed.open}
        title={ed.row ? m.editEntry : m.addEntry}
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
            <Segmented
              label={m.kind}
              options={[
                { value: 'income' as const, label: m.kinds.income },
                { value: 'expense' as const, label: m.kinds.expense },
              ]}
              value={ed.form.kind}
              onChange={(kind) =>
                ed.update({ kind, category: kind === 'income' ? 'crop_sale' : 'fertiliser' })
              }
            />
            <Field
              label={m.category}
              value={categoryInputValue(ed.form.category, t)}
              onChangeText={(category) => ed.update({ category })}
              error={errors.category}
            />
            <ChipRow>
              {quick.map((c) => (
                <Chip
                  key={c}
                  label={categoryLabel(c, t)}
                  selected={ed.form?.category === c}
                  onPress={() => ed.update({ category: c })}
                />
              ))}
            </ChipRow>
            <Field
              label={m.amount}
              value={ed.form.amount}
              onChangeText={(amount) => ed.update({ amount })}
              keyboardType="number-pad"
              placeholder="0"
              error={errors.amount}
            />
            <DateField
              label={m.date}
              value={ed.form.date}
              onChange={(date) => ed.update({ date })}
              error={errors.date}
            />
            <Segmented
              label={m.recurring}
              options={RECURRING.map((r) => ({ value: r, label: m.recurrings[r] }))}
              value={ed.form.recurring}
              onChange={(recurring) => ed.update({ recurring })}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconIncome: { backgroundColor: colors.primarySoft },
  iconExpense: { backgroundColor: colors.dangerSoft },
  money: {
    fontSize: 16,
    lineHeight: 21,
  },
  moneyIncome: {
    color: colors.primary,
  },
  more: {
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  moreText: {
    fontSize: 15,
    color: colors.primary,
  },
  pressed: { opacity: 0.7 },
});

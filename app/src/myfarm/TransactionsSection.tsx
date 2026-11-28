import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { client } from '../api/client';
import {
  Badge,
  DateField,
  DEMO_TODAY,
  EmptyState,
  Field,
  fill,
  formatDate,
  GhostButton,
  ListRow,
  numToRaw,
  parseNum,
  QuickChips,
  Segmented,
  Sheet,
  validate,
} from '../components/form';
import type { Strings } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, fonts, formatThb, humanizeKey, spacing } from '../theme';
import type { Recurring, Transaction, TransactionInput, TransactionKind } from '../types';
import { CollectionApi, useCollection, useEditor } from './hooks';
import {
  FormError,
  SectionCard,
  sectionStyles,
  SectionStatus,
  SheetFooter,
  SourceBadge,
  useConfirmDelete,
} from './shared';

const api: CollectionApi<Transaction, TransactionInput> = {
  list: () => client.listTransactions(),
  add: (i) => client.addTransaction(i),
  update: (id, i) => client.updateTransaction(id, i),
  remove: (id) => client.deleteTransaction(id),
};

const RECURRING: Recurring[] = ['none', 'monthly', 'yearly'];
const QUICK: Record<TransactionKind, string[]> = {
  income: ['crop_sale', 'off_farm', 'livestock_sale'],
  expense: ['fertiliser', 'school', 'fuel', 'loan_repayment', 'household'],
};
const CATEGORY_ICON: Record<string, string> = {
  crop_sale: '🌾',
  off_farm: '🛠️',
  livestock_sale: '🐄',
  fertiliser: '🧪',
  school: '🎒',
  fuel: '⛽',
  loan_repayment: '🏦',
  household: '🏠',
  seeds: '🌱',
  labour: '👷',
  equipment_repair: '🔧',
  pesticide: '🧴',
};
const COLLAPSED = 6;

type Form = {
  kind: TransactionKind;
  category: string;
  amount: string;
  date: string;
  recurring: Recurring;
};

const empty = (): Form => ({
  kind: 'expense',
  category: '',
  amount: '',
  date: DEMO_TODAY,
  recurring: 'none',
});

const fromRow = (r: Transaction): Form => ({
  kind: r.kind === 'income' ? 'income' : 'expense',
  category: r.category ?? '',
  amount: numToRaw(r.amount_thb),
  date: r.date,
  recurring: (RECURRING as string[]).includes(r.recurring) ? r.recurring : 'none',
});

function categoryLabels(t: Strings): Record<string, string> {
  return t.myFarm.tx.categories as Record<string, string>;
}

export function categoryLabel(category: string, t: Strings): string {
  return categoryLabels(t)[category] ?? humanizeKey(category);
}

export function TransactionsSection() {
  const { t, lang } = useLanguage();
  const m = t.myFarm.tx;
  const { rows, error, load, save, remove } = useCollection(api);
  const [expanded, setExpanded] = useState(false);
  const ed = useEditor<Transaction, Form, TransactionInput>({
    empty,
    fromRow,
    validate: (f, tt) => ({
      category: validate.required(f.category, tt),
      amount: validate.positive(f.amount, tt),
      date: validate.date(f.date, tt),
    }),
    toInput: (f) => ({
      date: f.date,
      kind: f.kind,
      category: f.category.trim(),
      amount_thb: Math.round(parseNum(f.amount)),
      recurring: f.recurring,
    }),
    save,
    reload: load,
    savedMessage: m.saved,
  });
  const confirmDelete = useConfirmDelete(remove, m.deleted);

  const sorted = useMemo(
    () =>
      (rows ?? [])
        .slice()
        .sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date))),
    [rows],
  );
  const visible = expanded ? sorted : sorted.slice(0, COLLAPSED);

  // Category input shows the localized label for known keys; typing a known
  // label maps back to its key so the API keeps stable categories.
  const labels = categoryLabels(t);
  const shownCategory = labels[ed.form.category] ?? ed.form.category;
  const onCategoryText = (text: string) => {
    const key = Object.keys(labels).find((k) => labels[k] === text.trim());
    ed.set('category', key ?? text);
  };

  const describe = (r: Transaction) =>
    `${categoryLabel(r.category, t)} · ${formatThb(r.amount_thb, lang)}`;

  return (
    <SectionCard title={m.title} sub={m.sub} addLabel={m.add} onAdd={() => ed.open()}>
      {!rows ? (
        <SectionStatus error={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState icon="💸" title={m.emptyTitle} body={m.emptyBody} actionLabel={m.add} onAction={() => ed.open()} />
      ) : (
        <View>
          {visible.map((r, i) => {
            const income = r.kind === 'income';
            return (
              <ListRow
                key={r.id}
                divider={i > 0}
                leading={CATEGORY_ICON[r.category] ?? (income ? '💰' : '🧾')}
                title={categoryLabel(r.category, t)}
                subtitle={formatDate(r.date, lang)}
                badges={
                  <>
                    {r.recurring !== 'none' && m.recurringOptions[r.recurring] ? (
                      <Badge label={`↻ ${m.recurringOptions[r.recurring]}`} tone="neutral" />
                    ) : null}
                    <SourceBadge source={r.source} />
                  </>
                }
                trailing={
                  <Text
                    style={[styles.amount, income ? styles.income : styles.expense]}
                    accessibilityLabel={`${income ? m.income : m.expense} ${formatThb(r.amount_thb, lang)}`}>
                    {income ? '+' : '−'}
                    {formatThb(r.amount_thb, lang)}
                  </Text>
                }
                onPress={() => ed.open(r)}
                onDelete={() => void confirmDelete(r.id, describe(r))}
              />
            );
          })}
          {sorted.length > COLLAPSED ? (
            <View style={sectionStyles.moreRow}>
              <GhostButton
                compact
                label={expanded ? t.myFarm.showLess : fill(t.myFarm.showAll, { n: sorted.length })}
                onPress={() => setExpanded((v) => !v)}
              />
            </View>
          ) : null}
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
              if (row && (await confirmDelete(row.id, describe(row)))) ed.close();
            }}
          />
        }>
        <Segmented
          label={m.kind}
          value={ed.form.kind}
          onChange={(v) => ed.set('kind', v)}
          options={[
            { value: 'income', label: m.income, icon: '⬇️' },
            { value: 'expense', label: m.expense, icon: '⬆️' },
          ]}
        />
        <View style={styles.group}>
          <Field
            label={m.category}
            value={shownCategory}
            onChangeText={onCategoryText}
            placeholder={m.categoryPlaceholder}
            error={ed.errors.category}
          />
          <QuickChips
            value={ed.form.category}
            onSelect={(v) => ed.set('category', v)}
            options={QUICK[ed.form.kind].map((k) => ({
              value: k,
              label: `${CATEGORY_ICON[k] ?? ''} ${labels[k] ?? k}`.trim(),
            }))}
          />
        </View>
        <Field
          label={m.amount}
          value={ed.form.amount}
          onChangeText={(v) => ed.set('amount', v)}
          numeric
          prefix="฿"
          placeholder="4,500"
          error={ed.errors.amount}
        />
        <DateField
          label={m.date}
          value={ed.form.date}
          onChange={(v) => ed.set('date', v)}
          error={ed.errors.date}
          quick={['today', 'yesterday', 'lastMonth']}
        />
        <Segmented
          label={m.recurring}
          value={ed.form.recurring}
          onChange={(v) => ed.set('recurring', v)}
          options={RECURRING.map((r) => ({ value: r, label: m.recurringOptions[r] }))}
        />
        <FormError message={ed.formError} />
      </Sheet>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  amount: { fontSize: 15, lineHeight: 20, fontFamily: fonts.money, fontVariant: ['tabular-nums'] },
  income: { color: colors.primary },
  expense: { color: colors.danger },
});

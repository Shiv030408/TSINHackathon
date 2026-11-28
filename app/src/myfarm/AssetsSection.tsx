import { StyleSheet, Text, View } from 'react-native';

import { client } from '../api/client';
import { Money } from '../components/Money';
import {
  EmptyState,
  Field,
  FieldRow,
  fill,
  ListRow,
  numToRaw,
  parseNum,
  Segmented,
  Sheet,
  validate,
} from '../components/form';
import { localize } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { fonts, formatThb, spacing, typography } from '../theme';
import type { Asset, AssetInput, AssetType } from '../types';
import { CollectionApi, useCollection, useEditor } from './hooks';
import {
  FormError,
  SectionCard,
  SectionStatus,
  SheetFooter,
  SourceBadge,
  useConfirmDelete,
} from './shared';

const TYPES: AssetType[] = ['land', 'equipment', 'livestock', 'crop'];
const TYPE_ICON: Record<AssetType, string> = {
  land: '🏞️',
  equipment: '🚜',
  livestock: '🐄',
  crop: '🌾',
};
/** Land and livestock don't depreciate on a fixed life (server defaults to 30). */
const LIFE_OPTIONAL: AssetType[] = ['land', 'livestock'];

const api: CollectionApi<Asset, AssetInput> = {
  list: () => client.listAssets(),
  add: (i) => client.addAsset(i),
  update: (id, i) => client.updateAsset(id, i),
  remove: (id) => client.deleteAsset(id),
};

type Form = {
  type: AssetType;
  name: string;
  nameEn: string;
  quantity: string;
  unitValue: string;
  year: string;
  life: string;
};

const empty = (): Form => ({
  type: 'equipment',
  name: '',
  nameEn: '',
  quantity: '1',
  unitValue: '',
  year: '2025',
  life: '',
});

const fromRow = (a: Asset): Form => ({
  type: (TYPES as string[]).includes(a.type) ? a.type : 'equipment',
  name: a.name ?? '',
  nameEn: a.name_en ?? '',
  quantity: numToRaw(a.quantity),
  unitValue: numToRaw(a.unit_value_thb),
  year: numToRaw(a.purchase_year),
  life: numToRaw(a.useful_life_years),
});

export function AssetsSection() {
  const { t, lang } = useLanguage();
  const m = t.myFarm.assets;
  const { rows, error, load, save, remove } = useCollection(api);
  const ed = useEditor<Asset, Form, AssetInput>({
    empty,
    fromRow,
    validate: (f, tt) => ({
      name: validate.required(f.name, tt),
      quantity: validate.positive(f.quantity, tt),
      unitValue: validate.nonNegative(f.unitValue, tt),
      year: validate.year(f.year, tt),
      life: validate.intAtLeast(f.life, 1, tt, { optional: LIFE_OPTIONAL.includes(f.type) }),
    }),
    toInput: (f) => {
      const life = parseNum(f.life);
      return {
        type: f.type,
        name: f.name.trim(),
        ...(f.nameEn.trim() ? { name_en: f.nameEn.trim() } : {}),
        quantity: parseNum(f.quantity),
        unit_value_thb: Math.round(parseNum(f.unitValue)),
        purchase_year: parseNum(f.year),
        ...(Number.isNaN(life) ? {} : { useful_life_years: life }),
      };
    },
    save,
    reload: load,
    savedMessage: m.saved,
  });
  const confirmDelete = useConfirmDelete(remove, m.deleted);
  const name = (a: Asset) => localize(lang, a.name_en, a.name) || a.name;

  return (
    <SectionCard title={m.title} sub={m.sub} addLabel={m.add} onAdd={() => ed.open()}>
      {!rows ? (
        <SectionStatus error={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState icon="🚜" title={m.emptyTitle} body={m.emptyBody} actionLabel={m.add} onAction={() => ed.open()} />
      ) : (
        <View>
          {rows.map((a, i) => (
            <ListRow
              key={a.id}
              divider={i > 0}
              leading={TYPE_ICON[a.type as AssetType] ?? '•'}
              title={name(a)}
              subtitle={fill(m.line, {
                qty: a.quantity,
                value: formatThb(a.unit_value_thb, lang),
                year: a.purchase_year,
              })}
              badges={<SourceBadge source={a.source} />}
              trailing={<Money amount={a.quantity * a.unit_value_thb} style={styles.money} />}
              onPress={() => ed.open(a)}
              onDelete={() => void confirmDelete(a.id, name(a))}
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
              if (row && (await confirmDelete(row.id, name(row)))) ed.close();
            }}
          />
        }>
        <Segmented
          label={m.type}
          value={ed.form.type}
          onChange={(v) => ed.set('type', v)}
          options={TYPES.map((ty) => ({ value: ty, label: m.types[ty], icon: TYPE_ICON[ty] }))}
        />
        <Field
          label={m.name}
          value={ed.form.name}
          onChangeText={(v) => ed.set('name', v)}
          placeholder={m.namePlaceholder}
          error={ed.errors.name}
        />
        <Field label={m.nameEn} value={ed.form.nameEn} onChangeText={(v) => ed.set('nameEn', v)} />
        <FieldRow>
          <Field
            label={m.quantity}
            value={ed.form.quantity}
            onChangeText={(v) => ed.set('quantity', v)}
            numeric
            decimal
            error={ed.errors.quantity}
          />
          <Field
            label={m.unitValue}
            value={ed.form.unitValue}
            onChangeText={(v) => ed.set('unitValue', v)}
            numeric
            prefix="฿"
            placeholder="45,000"
            error={ed.errors.unitValue}
          />
        </FieldRow>
        <Text style={styles.hint}>{m.quantityHelper}</Text>
        <FieldRow>
          <Field
            label={m.purchaseYear}
            value={ed.form.year}
            onChangeText={(v) => ed.set('year', v)}
            numeric
            grouping={false}
            maxLength={4}
            error={ed.errors.year}
          />
          <Field
            label={m.usefulLife}
            value={ed.form.life}
            onChangeText={(v) => ed.set('life', v)}
            numeric
            grouping={false}
            suffix={t.form.units.years}
            placeholder={LIFE_OPTIONAL.includes(ed.form.type) ? '30' : '10'}
            error={ed.errors.life}
          />
        </FieldRow>
        <Text style={styles.hint}>{m.usefulLifeHelper}</Text>
        <FormError message={ed.formError} />
      </Sheet>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  hint: { ...typography.caption, fontSize: 12, lineHeight: 18, marginTop: -spacing.sm },
  money: { fontSize: 15, lineHeight: 20, fontFamily: fonts.money },
});

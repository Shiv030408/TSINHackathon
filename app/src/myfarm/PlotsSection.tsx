import { View } from 'react-native';

import { client } from '../api/client';
import {
  Badge,
  DateField,
  DEMO_TODAY,
  EmptyState,
  Field,
  fill,
  formatDate,
  ListRow,
  numToRaw,
  parseNum,
  Segmented,
  Sheet,
  validate,
} from '../components/form';
import { cropDisplayName } from '../i18n/content';
import { useLanguage } from '../i18n/LanguageContext';
import type { Plot, PlotCondition, PlotCrop, PlotInput } from '../types';
import { CollectionApi, useCollection, useEditor } from './hooks';
import {
  FormError,
  SectionCard,
  SectionStatus,
  SheetFooter,
  SourceBadge,
  useConfirmDelete,
} from './shared';

export const CROP_ICON: Record<PlotCrop, string> = {
  jasmine_rice: '🌾',
  cassava: '🥔',
  sugarcane: '🎋',
};
const CROPS: PlotCrop[] = ['jasmine_rice', 'cassava', 'sugarcane'];
const CONDITIONS: PlotCondition[] = ['good', 'average', 'poor'];
const CONDITION_TONE = { good: 'good', average: 'warning', poor: 'danger' } as const;

const api: CollectionApi<Plot, PlotInput> = {
  list: () => client.listPlots(),
  add: (i) => client.addPlot(i),
  update: (id, i) => client.updatePlot(id, i),
  remove: (id) => client.deletePlot(id),
};

type Form = { crop: PlotCrop; area: string; planted: string; condition: PlotCondition };

const empty = (): Form => ({ crop: 'jasmine_rice', area: '', planted: DEMO_TODAY, condition: 'good' });
const fromRow = (p: Plot): Form => ({
  crop: (CROPS as string[]).includes(p.crop) ? p.crop : 'jasmine_rice',
  area: numToRaw(p.area_rai),
  planted: p.planted_on,
  condition: (CONDITIONS as string[]).includes(p.condition) ? p.condition : 'average',
});

export function PlotsSection() {
  const { t, lang } = useLanguage();
  const m = t.myFarm.plots;
  const { rows, error, load, save, remove } = useCollection(api);
  const ed = useEditor<Plot, Form, PlotInput>({
    empty,
    fromRow,
    validate: (f, tt) => ({
      area: validate.positive(f.area, tt),
      planted: validate.date(f.planted, tt),
    }),
    toInput: (f) => ({
      crop: f.crop,
      area_rai: parseNum(f.area),
      planted_on: f.planted,
      condition: f.condition,
    }),
    save,
    reload: load,
    savedMessage: m.saved,
  });
  const confirmDelete = useConfirmDelete(remove, m.deleted);
  const label = (p: Plot) => `${cropDisplayName(p.crop, lang)} · ${p.area_rai} ${t.form.units.rai}`;

  return (
    <SectionCard title={m.title} sub={m.sub} addLabel={m.add} onAdd={() => ed.open()}>
      {!rows ? (
        <SectionStatus error={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState icon="🌾" title={m.emptyTitle} body={m.emptyBody} actionLabel={m.add} onAction={() => ed.open()} />
      ) : (
        <View>
          {rows.map((p, i) => (
            <ListRow
              key={p.id}
              divider={i > 0}
              leading={CROP_ICON[p.crop as PlotCrop] ?? '🌱'}
              title={label(p)}
              subtitle={fill(m.planted, { date: formatDate(p.planted_on, lang) })}
              badges={
                <>
                  <Badge
                    label={m.conditions[p.condition as PlotCondition] ?? p.condition}
                    tone={CONDITION_TONE[p.condition as PlotCondition] ?? 'neutral'}
                  />
                  <SourceBadge source={p.source} />
                </>
              }
              onPress={() => ed.open(p)}
              onDelete={() => void confirmDelete(p.id, label(p))}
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
        <Segmented
          label={m.crop}
          value={ed.form.crop}
          onChange={(v) => ed.set('crop', v)}
          options={CROPS.map((c) => ({ value: c, label: cropDisplayName(c, lang), icon: CROP_ICON[c] }))}
        />
        <Field
          label={m.area}
          value={ed.form.area}
          onChangeText={(v) => ed.set('area', v)}
          numeric
          decimal
          suffix={t.form.units.rai}
          placeholder="15"
          error={ed.errors.area}
        />
        <DateField
          label={m.plantedOn}
          value={ed.form.planted}
          onChange={(v) => ed.set('planted', v)}
          error={ed.errors.planted}
          quick={['today', 'lastMonth']}
        />
        <Segmented
          label={m.condition}
          value={ed.form.condition}
          onChange={(v) => ed.set('condition', v)}
          options={CONDITIONS.map((c) => ({ value: c, label: m.conditions[c] }))}
        />
        <FormError message={ed.formError} />
      </Sheet>
    </SectionCard>
  );
}

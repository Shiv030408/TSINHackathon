import { useState } from 'react';

import { client } from '../api/client';
import { Monogram } from '../components/AppIcon';
import {
  Chip,
  ChipRow,
  DateField,
  EmptyState,
  Field,
  FieldLabel,
  isValidIsoDate,
  ListRow,
  PillButton,
  Segmented,
  Sheet,
} from '../components/form';
import { cropDisplayName } from '../i18n/content';
import { useLanguage } from '../i18n/LanguageContext';
import type { Plot, PlotCondition, PlotCropKey, PlotInput } from '../types';
import { EditorFooter, useRowEditor } from './editor';
import { SectionCard } from './SectionCard';
import { cropMeta, formatDay, parseDecimal, PLOT_CROPS } from './shared';
import { SourceBadge } from './SourceBadge';

type Props = {
  plots: Plot[];
  farmerId: string;
  onDone: (message: string) => void;
};

type Form = {
  crop: PlotCropKey;
  area: string;
  planted: string;
  condition: PlotCondition;
};

type Errors = { area?: string; planted?: string };

const CONDITIONS: PlotCondition[] = ['good', 'average', 'poor'];

const fromRow = (p: Plot): Form => ({
  crop: p.crop,
  area: String(p.area_rai),
  planted: p.planted_on,
  condition: p.condition,
});

const blank = (): Form => ({ crop: 'jasmine_rice', area: '', planted: '', condition: 'average' });

export function PlotsSection({ plots, farmerId, onDone }: Props) {
  const { t, lang } = useLanguage();
  const m = t.myFarm;
  const ed = useRowEditor<Plot, Form>(fromRow, blank);
  const [errors, setErrors] = useState<Errors>({});

  const openNew = () => {
    setErrors({});
    ed.openNew();
  };
  const openEdit = (p: Plot) => {
    setErrors({});
    ed.openEdit(p);
  };

  const save = () => {
    const f = ed.form;
    if (!f || ed.busy) return;
    const area = parseDecimal(f.area);
    const errs: Errors = {};
    if (area == null || area <= 0) errs.area = m.errors.area;
    if (!isValidIsoDate(f.planted)) errs.planted = m.errors.date;
    setErrors(errs);
    if (Object.keys(errs).length || area == null) return;
    const body: PlotInput = {
      crop: f.crop,
      area_rai: area,
      planted_on: f.planted,
      condition: f.condition,
    };
    const row = ed.row;
    void ed.run(
      'save',
      () => (row ? client.updatePlot(row.id, body, farmerId) : client.addPlot(body, farmerId)),
      () => onDone(m.saved),
    );
  };

  const remove = () => {
    const row = ed.row;
    if (!row || ed.busy) return;
    void ed.run('delete', () => client.deletePlot(row.id, farmerId), () => onDone(m.deleted));
  };

  return (
    <SectionCard title={m.plotsTitle} action={<PillButton label={m.add} onPress={openNew} />}>
      {!plots.length ? <EmptyState label={m.plotsEmpty} icon="land" /> : null}
      {plots.map((p, i) => {
        const meta = cropMeta(p.crop);
        return (
          <ListRow
            key={p.id}
            first={i === 0}
            leading={<Monogram label={meta.mono} color={meta.color} size={40} />}
            title={cropDisplayName(p.crop, lang)}
            subtitle={[
              `${p.area_rai} ${m.rai}`,
              m.plantedOn.replace('{date}', formatDay(p.planted_on, lang)),
              m.conditions[p.condition] ?? p.condition,
            ].join(' · ')}
            badge={<SourceBadge source={p.source} />}
            onPress={() => openEdit(p)}
          />
        );
      })}

      <Sheet
        visible={ed.open}
        title={ed.row ? m.editPlot : m.addPlot}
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
            <FieldLabel label={m.crop} />
            <ChipRow>
              {PLOT_CROPS.map((crop) => {
                const meta = cropMeta(crop);
                return (
                  <Chip
                    key={crop}
                    label={cropDisplayName(crop, lang)}
                    selected={ed.form?.crop === crop}
                    onPress={() => ed.update({ crop })}
                    leading={<Monogram label={meta.mono} color={meta.color} size={20} />}
                  />
                );
              })}
            </ChipRow>
            <Field
              label={m.area}
              value={ed.form.area}
              onChangeText={(area) => ed.update({ area })}
              keyboardType="decimal-pad"
              placeholder="0"
              error={errors.area}
            />
            <DateField
              label={m.planted}
              value={ed.form.planted}
              onChange={(planted) => ed.update({ planted })}
              error={errors.planted}
            />
            <Segmented
              label={m.condition}
              options={CONDITIONS.map((c) => ({ value: c, label: m.conditions[c] }))}
              value={ed.form.condition}
              onChange={(condition) => ed.update({ condition })}
            />
          </>
        ) : null}
      </Sheet>
    </SectionCard>
  );
}

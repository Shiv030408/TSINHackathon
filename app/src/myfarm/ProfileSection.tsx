import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { client } from '../api/client';
import {
  confirmAction,
  DangerButton,
  Field,
  FieldRow,
  friendlyError,
  numToRaw,
  parseNum,
  PrimaryButton,
  SkeletonBlock,
  useToast,
  validate,
} from '../components/form';
import { useLanguage } from '../i18n/LanguageContext';
import { bumpDataVersion } from '../state/dataVersion';
import { colors, spacing, typography } from '../theme';
import type { FarmerSummary, SummaryPatch } from '../types';
import { FieldErrors } from './hooks';
import { FormError, SectionCard } from './shared';

type Form = {
  name: string;
  nameEn: string;
  province: string;
  household: string;
  cash: string;
  savings: string;
  debt: string;
};

function toForm(s: FarmerSummary): Form {
  return {
    name: s.name ?? '',
    nameEn: s.name_en ?? '',
    province: s.province ?? '',
    household: numToRaw(s.household_size),
    cash: numToRaw(s.cash_on_hand_thb),
    savings: numToRaw(s.savings_thb),
    debt: numToRaw(s.debt_thb),
  };
}

/** Only the fields that changed (PATCH semantics); blank optional strings are skipped. */
function diff(form: Form, base: Form): SummaryPatch {
  const patch: SummaryPatch = {};
  if (form.name.trim() !== base.name) patch.name = form.name.trim();
  if (form.nameEn.trim() && form.nameEn.trim() !== base.nameEn) patch.name_en = form.nameEn.trim();
  if (form.province.trim() !== base.province) patch.province = form.province.trim();
  if (form.household !== base.household) patch.household_size = parseNum(form.household);
  if (form.cash !== base.cash) patch.cash_on_hand_thb = parseNum(form.cash);
  if (form.savings !== base.savings) patch.savings_thb = parseNum(form.savings);
  if (form.debt !== base.debt) patch.debt_thb = parseNum(form.debt);
  return patch;
}

type Props = {
  summary: FarmerSummary | null;
  onSaved: (s: FarmerSummary) => void;
};

export function ProfileSection({ summary, onSaved }: Props) {
  const { t } = useLanguage();
  const m = t.myFarm.profile;
  const toast = useToast();
  const base = useMemo(() => (summary ? toForm(summary) : null), [summary]);
  const [form, setForm] = useState<Form | null>(base);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Re-sync from the server copy (initial load, reset, refetch).
  useEffect(() => {
    setForm(base);
    setErrors({});
  }, [base]);

  if (!form || !base) {
    return (
      <SectionCard title={m.title} sub={m.sub}>
        <View style={styles.skeleton}>
          <SkeletonBlock height={48} rounded={12} />
          <SkeletonBlock height={48} rounded={12} />
          <SkeletonBlock height={48} rounded={12} />
        </View>
      </SectionCard>
    );
  }

  const patch = diff(form, base);
  const dirty = Object.keys(patch).length > 0;
  const set = (key: keyof Form, value: string) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async () => {
    const found: FieldErrors<Form> = {
      name: validate.required(form.name, t),
      province: validate.required(form.province, t),
      household: validate.intAtLeast(form.household, 1, t),
      cash: validate.nonNegative(form.cash, t),
      savings: validate.nonNegative(form.savings, t),
      debt: validate.nonNegative(form.debt, t),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setFormError(t.form.fixErrors);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const updated = await client.updateSummary(patch);
      onSaved(updated);
      bumpDataVersion();
      toast(m.saved);
    } catch (e) {
      setFormError(friendlyError(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title={m.title} sub={m.sub}>
      <Field label={m.name} value={form.name} onChangeText={(v) => set('name', v)} error={errors.name} />
      <Field
        label={m.nameEn}
        value={form.nameEn}
        onChangeText={(v) => set('nameEn', v)}
        helper={m.nameEnHelper}
      />
      <FieldRow>
        <Field
          label={m.province}
          value={form.province}
          onChangeText={(v) => set('province', v)}
          error={errors.province}
        />
        <Field
          label={m.household}
          value={form.household}
          onChangeText={(v) => set('household', v)}
          numeric
          suffix={t.form.units.people}
          error={errors.household}
        />
      </FieldRow>
      <Field
        label={m.cash}
        value={form.cash}
        onChangeText={(v) => set('cash', v)}
        numeric
        prefix="฿"
        error={errors.cash}
      />
      <FieldRow>
        <Field
          label={m.savings}
          value={form.savings}
          onChangeText={(v) => set('savings', v)}
          numeric
          prefix="฿"
          error={errors.savings}
        />
        <Field
          label={m.debt}
          value={form.debt}
          onChangeText={(v) => set('debt', v)}
          numeric
          prefix="฿"
          error={errors.debt}
        />
      </FieldRow>
      <FormError message={formError} />
      <PrimaryButton
        label={saving ? t.form.saving : dirty ? m.save : m.noChanges}
        onPress={() => void submit()}
        loading={saving}
        disabled={!dirty}
        icon={dirty ? '✓' : undefined}
      />
    </SectionCard>
  );
}

/** Danger zone: wipe every user edit (POST /farmers/{id}/reset). */
export function ResetSection() {
  const { t } = useLanguage();
  const m = t.myFarm.reset;
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const onReset = async () => {
    const ok = await confirmAction({
      title: m.confirmTitle,
      message: m.confirmBody,
      confirmLabel: m.button,
      cancelLabel: t.form.cancel,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await client.resetDemoData();
      bumpDataVersion();
      toast(m.done);
    } catch (e) {
      toast(friendlyError(e, t), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.danger}>
      <Text accessibilityRole="header" style={styles.dangerTitle}>
        ⚠️ {m.title}
      </Text>
      <Text style={styles.dangerBody}>{m.body}</Text>
      <DangerButton label={m.button} onPress={() => void onReset()} loading={busy} outline />
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: spacing.md },
  danger: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(163, 58, 44, 0.28)',
    backgroundColor: colors.dangerSoft,
  },
  dangerTitle: { ...typography.subtitle, color: colors.danger },
  dangerBody: { ...typography.body, color: colors.text, lineHeight: 22 },
});

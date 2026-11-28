import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { client } from '../api/client';
import {
  Field,
  FieldRow,
  fill,
  friendlyError,
  numOr,
  parseNum,
  PrimaryButton,
  Segmented,
  Sheet,
  validate,
} from '../components/form';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { FormError } from '../myfarm/shared';
import { bumpDataVersion } from '../state/dataVersion';
import { colors, spacing, typography } from '../theme';
import type { BuyerOffer, BuyerType } from '../types';

type Form = {
  name: string;
  type: BuyerType;
  price: string;
  distance: string;
  commission: string;
  fees: string;
  quality: string;
  days: string;
};

const EMPTY: Form = {
  name: '',
  type: 'middleman',
  price: '',
  distance: '',
  commission: '',
  fees: '',
  quality: '',
  days: '',
};

type Errors = Partial<Record<keyof Form, string>>;

type Props = {
  visible: boolean;
  crop: string;
  cropLabel: string;
  onClose: () => void;
  /** Called after a successful POST (data version already bumped). */
  onAdded: (offer: BuyerOffer) => void;
};

/** "Add an offer I received" — POST /farmers/{id}/offers for the selected crop. */
export function AddOfferSheet({ visible, crop, cropLabel, onClose, onAdded }: Props) {
  const { t } = useLanguage();
  const { fonts } = useAppFonts();
  const f = t.fairprice;
  const u = t.form.units;
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setForm(EMPTY);
      setErrors({});
      setFormError(null);
    }
  }, [visible]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async () => {
    const found: Errors = {
      name: validate.required(form.name, t),
      price: validate.positive(form.price, t),
      distance: validate.nonNegative(form.distance, t),
      commission: validate.percent(form.commission, t, { optional: true }),
      fees: validate.nonNegative(form.fees, t, { optional: true }),
      quality: validate.percent(form.quality, t, { optional: true }),
      days: validate.intAtLeast(form.days, 0, t, { optional: true }),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setFormError(t.form.fixErrors);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const offer = await client.addOffer({
        name: form.name.trim(),
        type: form.type,
        crop,
        offer_thb_per_kg: parseNum(form.price),
        distance_km: parseNum(form.distance),
        commission_pct: numOr(form.commission, 0),
        fixed_fees_thb: Math.round(numOr(form.fees, 0)),
        quality_deduction_pct: numOr(form.quality, 0),
        days_to_payment: numOr(form.days, 0),
      });
      onAdded(offer);
      bumpDataVersion();
    } catch (e) {
      setFormError(friendlyError(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={fill(f.offerSheetTitle, { crop: cropLabel })}
      subtitle={f.offerSheetSub}
      footer={
        <PrimaryButton
          label={saving ? t.form.saving : f.saveOffer}
          icon="⚖️"
          onPress={() => void submit()}
          loading={saving}
          style={styles.grow}
        />
      }>
      <Field
        label={f.buyerName}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        placeholder={f.buyerNamePlaceholder}
        error={errors.name}
      />
      <Segmented
        label={f.buyerType}
        value={form.type}
        onChange={(v) => set('type', v)}
        options={[
          { value: 'mill', label: f.buyerTypes.mill, icon: '🏭' },
          { value: 'middleman', label: f.buyerTypes.middleman, icon: '🛻' },
          { value: 'cooperative', label: f.buyerTypes.cooperative, icon: '🤝' },
        ]}
      />
      <FieldRow>
        <Field
          label={f.price}
          value={form.price}
          onChangeText={(v) => set('price', v)}
          numeric
          decimal
          prefix="฿"
          suffix={u.perKg}
          placeholder="14.50"
          error={errors.price}
        />
        <Field
          label={f.distance}
          value={form.distance}
          onChangeText={(v) => set('distance', v)}
          numeric
          decimal
          suffix={u.km}
          placeholder="12"
          error={errors.distance}
        />
      </FieldRow>

      <View style={styles.subhead}>
        <Text style={[styles.subheadTitle, { fontFamily: fonts.sansSemi }]}>{f.costsTitle}</Text>
        <Text style={styles.subheadHint}>{f.costsHint}</Text>
      </View>
      <FieldRow>
        <Field
          label={f.commission}
          value={form.commission}
          onChangeText={(v) => set('commission', v)}
          numeric
          decimal
          suffix="%"
          placeholder="0"
          error={errors.commission}
        />
        <Field
          label={f.qualityDeduction}
          value={form.quality}
          onChangeText={(v) => set('quality', v)}
          numeric
          decimal
          suffix="%"
          placeholder="0"
          error={errors.quality}
        />
      </FieldRow>
      <FieldRow>
        <Field
          label={f.fixedFees}
          value={form.fees}
          onChangeText={(v) => set('fees', v)}
          numeric
          prefix="฿"
          placeholder="0"
          error={errors.fees}
        />
        <Field
          label={f.daysToPayment}
          value={form.days}
          onChangeText={(v) => set('days', v)}
          numeric
          suffix={u.days}
          placeholder="0"
          error={errors.days}
        />
      </FieldRow>
      <FormError message={formError} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  subhead: {
    gap: 2,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  subheadTitle: { ...typography.subtitle, fontSize: 15 },
  subheadHint: { ...typography.caption, fontSize: 12, lineHeight: 18 },
});

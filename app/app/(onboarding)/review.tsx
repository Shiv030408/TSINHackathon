import { router } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Enter } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useAppFonts } from '@/src/fonts';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { useOnboarding } from '@/src/onboarding/OnboardingContext';
import type { ExtractedRecord, RecordKind } from '@/src/onboarding/storage';
import {
  BackLink,
  GhostButton,
  OnboardingShell,
  PrimaryButton,
  StepHint,
} from '@/src/onboarding/ui';
import { colors, continuous, radius, shadows, spacing, typography } from '@/src/theme';

const KINDS: RecordKind[] = ['sale', 'buyer_offer', 'expense', 'loan'];

function blankRecord(): ExtractedRecord {
  return {
    id: `manual-${Date.now()}`,
    kind: 'sale',
    verified: false,
  };
}

export default function ReviewRecordsScreen() {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const { draft, setRecords, updateRecord, setRecordsConfirmed } = useOnboarding();
  const [busy, setBusy] = useState(false);

  const confirmAll = () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = draft.records.map((r) => ({ ...r, verified: true }));
      setRecords(next);
      setRecordsConfirmed(true);
      router.push('/(onboarding)/confirm');
    } finally {
      setBusy(false);
    }
  };

  const kindLabel = (k: RecordKind) => t.onboarding.recordKinds[k];

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <OnboardingShell
          header={
            <BackLink label={t.onboarding.back} onPress={() => router.back()} />
          }
          footer={
            <>
              <PrimaryButton
                label={t.onboarding.confirmRecords}
                disabled={busy}
                onPress={confirmAll}
              />
              <GhostButton
                label={t.onboarding.addManualRecord}
                onPress={() => setRecords([...draft.records, blankRecord()])}
              />
              <GhostButton
                label={t.onboarding.skipConfirm}
                onPress={() => {
                  setRecordsConfirmed(false);
                  router.push('/(onboarding)/confirm');
                }}
              />
            </>
          }>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Enter>
              <StepHint label={t.onboarding.reviewStep} />
              <View style={styles.titleRow}>
                <Text style={[styles.title, { fontFamily: active.displayBold }]}>
                  {t.onboarding.reviewTitle}
                </Text>
                <Text style={[styles.sampleBadge, { fontFamily: active.sans }]}>
                  {t.onboarding.sampleLabel}
                </Text>
              </View>
              <Text style={[styles.sub, { fontFamily: active.sans }]}>
                {t.onboarding.reviewSubtitle}
              </Text>
              <Text style={[styles.warn, { fontFamily: active.sans }]}>
                {t.onboarding.unverifiedWarn}
              </Text>
            </Enter>

            {!draft.records.length ? (
              <Text style={[styles.empty, { fontFamily: active.sans }]}>
                {t.onboarding.reviewEmpty}
              </Text>
            ) : null}

            {draft.records.map((r, idx) => (
              <View key={r.id} style={styles.card}>
                <Text style={[styles.cardTitle, { fontFamily: active.sansSemi }]}>
                  {t.onboarding.recordLabel} {idx + 1}
                  {r.verified ? '' : ` · ${t.onboarding.unverifiedBadge}`}
                </Text>
                <View style={styles.kindRow}>
                  {KINDS.map((k) => (
                    <GhostButton
                      key={k}
                      label={kindLabel(k)}
                      onPress={() => updateRecord(r.id, { kind: k })}
                    />
                  ))}
                </View>
                <Text style={styles.fieldLabel}>{t.onboarding.dateLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={r.date ?? ''}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  onChangeText={(v) => updateRecord(r.id, { date: v || null })}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.cropLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={r.crop ?? ''}
                  onChangeText={(v) => updateRecord(r.id, { crop: v || null })}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.qtyLabel}</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  value={r.quantity_kg != null ? String(r.quantity_kg) : ''}
                  onChangeText={(v) => {
                    const n = Number(v.replace(/,/g, ''));
                    updateRecord(r.id, {
                      quantity_kg: v.trim() && Number.isFinite(n) ? n : null,
                    });
                  }}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.priceLabel}</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  value={
                    r.price_thb_per_kg != null ? String(r.price_thb_per_kg) : ''
                  }
                  onChangeText={(v) => {
                    const n = Number(v.replace(/,/g, ''));
                    updateRecord(r.id, {
                      price_thb_per_kg: v.trim() && Number.isFinite(n) ? n : null,
                    });
                  }}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.amountLabel}</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={r.amount_thb != null ? String(r.amount_thb) : ''}
                  onChangeText={(v) => {
                    const n = Number(v.replace(/[^\d]/g, ''));
                    updateRecord(r.id, {
                      amount_thb: v.trim() && Number.isFinite(n) ? Math.round(n) : null,
                    });
                  }}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.debtLabel}</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={r.debt_thb != null ? String(r.debt_thb) : ''}
                  onChangeText={(v) => {
                    const n = Number(v.replace(/[^\d]/g, ''));
                    updateRecord(r.id, {
                      debt_thb: v.trim() && Number.isFinite(n) ? Math.round(n) : null,
                    });
                  }}
                />
                <Text style={styles.fieldLabel}>{t.onboarding.repaymentLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={r.repayment_terms ?? ''}
                  onChangeText={(v) =>
                    updateRecord(r.id, { repayment_terms: v || null })
                  }
                />
                <Text style={styles.fieldLabel}>{t.onboarding.counterpartyLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={r.counterparty ?? ''}
                  onChangeText={(v) =>
                    updateRecord(r.id, { counterparty: v || null })
                  }
                />
              </View>
            ))}
          </ScrollView>
        </OnboardingShell>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: spacing.md, paddingBottom: spacing.md },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  title: { ...typography.brand, fontSize: 28, lineHeight: 34 },
  sampleBadge: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
    letterSpacing: 0.2,
  },
  sub: {
    ...typography.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  warn: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    color: colors.accentDeep,
  },
  empty: { color: colors.textMuted, fontSize: 15 },
  card: {
    borderRadius: radius.xl,
    ...continuous,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
    ...shadows.soft,
  },
  cardTitle: { fontSize: 16, marginBottom: spacing.xs },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  fieldLabel: {
    ...typography.label,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.bg,
  },
});

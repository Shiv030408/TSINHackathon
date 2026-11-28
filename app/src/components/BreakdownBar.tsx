import { StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageContext';
import { colors, radius, spacing, typography } from '../theme';
import type { OfferBreakdown } from '../types';

/** Muted, distinguishable colours for each deduction (net uses theme primary). */
const SEGMENT_COLORS = {
  net: colors.primary,
  transport: colors.accent,
  commission: '#6B8F71',
  fees: '#8A9E7A',
  quality: colors.accentDeep,
  delay: colors.danger,
} as const;

type SegmentKey = keyof typeof SEGMENT_COLORS;

type Segment = { key: SegmentKey; value: number };

/** Finite, non-negative number (NaN / negative -> 0). */
function safe(n: number | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

function formatThb(n: number, locale: string): string {
  return `฿${new Intl.NumberFormat(locale).format(Math.round(n))}`;
}

/** Payment-delay cost: optional contract field, else derived as the unexplained remainder. */
export function paymentDelayCost(o: OfferBreakdown): number {
  const provided = (o as OfferBreakdown & { payment_delay_cost_thb?: number })
    .payment_delay_cost_thb;
  const delay =
    provided ??
    Math.max(
      0,
      o.gross_thb -
        o.quality_deduction_thb -
        o.commission_thb -
        o.fixed_fees_thb -
        o.transport_thb -
        o.net_thb,
    );
  return safe(delay);
}

export function getSegments(o: OfferBreakdown): Segment[] {
  return [
    { key: 'net', value: safe(o.net_thb) },
    { key: 'transport', value: safe(o.transport_thb) },
    { key: 'commission', value: safe(o.commission_thb) },
    { key: 'fees', value: safe(o.fixed_fees_thb) },
    { key: 'quality', value: safe(o.quality_deduction_thb) },
    { key: 'delay', value: paymentDelayCost(o) },
  ];
}

type Props = { offer: OfferBreakdown };

/** Stacked horizontal bar: gross split into net + each deduction, with a compact legend. */
export function BreakdownBar({ offer }: Props) {
  const { t, lang } = useLanguage();
  const locale = lang === 'en' ? 'en-US' : 'th-TH';
  const segments = getSegments(offer);
  const sum = segments.reduce((acc, s) => acc + s.value, 0);
  // Widths are proportional to gross; if deductions exceed gross (NET_NEGATIVE),
  // fall back to the segment total so the bar still fills exactly 100%.
  const total = Math.max(safe(offer.gross_thb), sum);
  const L = t.fairprice.breakdown;

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {total > 0
          ? segments
              .filter((s) => s.value > 0)
              .map((s) => (
                <View
                  key={s.key}
                  style={{
                    width: `${(s.value / total) * 100}%`,
                    backgroundColor: SEGMENT_COLORS[s.key],
                  }}
                />
              ))
          : null}
      </View>
      <View style={styles.legend}>
        <Text style={styles.gross}>
          {L.gross} {formatThb(safe(offer.gross_thb), locale)}
        </Text>
        {segments
          .filter((s) => s.key === 'net' || s.value > 0)
          .map((s) => (
            <View key={s.key} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: SEGMENT_COLORS[s.key] }]} />
              <Text style={styles.legendText}>
                {L[s.key]} {s.key === 'net' ? '' : '−'}
                {formatThb(s.value, locale)}
              </Text>
            </View>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  bar: {
    flexDirection: 'row',
    height: 14,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: 2,
  },
  gross: { ...typography.caption, width: '100%', color: colors.text },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: colors.textSecondary },
});

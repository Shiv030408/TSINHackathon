import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { useLanguage } from '../../i18n/LanguageContext';
import { colors, radius, spacing, touchTarget, typography } from '../../theme';

type Tone = 'neutral' | 'good' | 'warning' | 'danger' | 'accent' | 'brand';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surface, fg: colors.textSecondary },
  good: { bg: colors.successSoft, fg: colors.primary },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  accent: { bg: colors.accentSoft, fg: colors.accentDeep },
  brand: { bg: colors.primary, fg: colors.textOnPrimary },
};

/** Small status pill (condition, recurring, demo vs yours). */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

type Props = {
  title: string;
  subtitle?: string;
  /** Emoji / icon in a soft tile. */
  leading?: string;
  badges?: ReactNode;
  /** Right-aligned value (Money, text…). */
  trailing?: ReactNode;
  onPress?: () => void;
  onDelete?: () => void;
  /** Hairline above the row (for stacked lists). */
  divider?: boolean;
};

/** Tappable list row: tap to edit, trash button to delete. */
export function ListRow({
  title,
  subtitle,
  leading,
  badges,
  trailing,
  onPress,
  onDelete,
  divider = true,
}: Props) {
  const { t } = useLanguage();
  const { fonts } = useAppFonts();

  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress ? `${t.form.edit}: ${title}` : title}
        accessibilityHint={subtitle}
        style={({ pressed }) => [styles.main, pressed && styles.mainPressed]}>
        {leading ? (
          <View style={styles.leading}>
            <Text style={styles.leadingText}>{leading}</Text>
          </View>
        ) : null}
        <View style={styles.text}>
          <Text style={[styles.title, { fontFamily: fonts.sansSemi }]} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
          {badges ? <View style={styles.badges}>{badges}</View> : null}
        </View>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </Pressable>
      {onDelete ? (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`${t.form.delete}: ${title}`}
          hitSlop={4}
          style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}>
          <Text style={styles.deleteText}>🗑</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSoft },
  main: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
  mainPressed: { backgroundColor: colors.primaryGhost },
  leading: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryGhost,
  },
  leadingText: { fontSize: 22, lineHeight: 28 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.body, lineHeight: 22, color: colors.text },
  subtitle: { ...typography.caption, lineHeight: 20 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  trailing: { alignItems: 'flex-end', maxWidth: '40%' },
  delete: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePressed: { backgroundColor: colors.dangerSoft },
  deleteText: { fontSize: 18, opacity: 0.75 },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
});

import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, touchTarget, typography } from '../../theme';
import { AppIcon } from '../AppIcon';

type Props = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  /** Right side: money, value text… */
  trailing?: ReactNode;
  /** Small tag under the trailing value (Demo / Yours). */
  badge?: ReactNode;
  onPress?: () => void;
  /** First row in a card — no top separator. */
  first?: boolean;
};

/** Inset list row with hairline separators; tappable rows show a chevron. */
export function ListRow({ title, subtitle, leading, trailing, badge, onPress, first }: Props) {
  const { fonts: active } = useAppFonts();
  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <Text style={[styles.title, { fontFamily: active.sansSemi }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { fontFamily: active.sans }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing || badge ? (
        <View style={styles.trailing}>
          {trailing}
          {badge}
        </View>
      ) : null}
      {onPress ? <AppIcon name="chevronRight" size={14} color={colors.textMuted} /> : null}
    </>
  );
  if (!onPress) {
    return <View style={[styles.row, !first && styles.separator]}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.separator, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTarget + 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  separator: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...typography.subtitle,
    fontSize: 16,
    lineHeight: 21,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  trailing: {
    alignItems: 'flex-end',
    gap: 4,
  },
  pressed: { opacity: 0.7 },
});

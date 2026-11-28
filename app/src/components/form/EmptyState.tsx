import { StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, radius, spacing, typography } from '../../theme';
import { GhostButton } from './Buttons';

type Props = {
  icon?: string;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon = '🌱', title, body, actionLabel, onAction }: Props) {
  const { fonts } = useAppFonts();
  return (
    <View style={styles.wrap}>
      <View style={styles.iconWrap}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={[styles.title, { fontFamily: fonts.sansSemi }]}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <GhostButton label={actionLabel} onPress={onAction} icon="＋" compact />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.primaryGhost,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
  },
  icon: { fontSize: 26, lineHeight: 32 },
  title: { ...typography.subtitle, textAlign: 'center' },
  body: { ...typography.caption, lineHeight: 20, textAlign: 'center', maxWidth: 320 },
});

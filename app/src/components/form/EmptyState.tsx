import { StyleSheet, Text, View } from 'react-native';

import { useAppFonts } from '../../fonts';
import { colors, continuous, radius, spacing, typography } from '../../theme';
import { AppIcon, type AppIconName } from '../AppIcon';

type Props = {
  label: string;
  icon?: AppIconName;
};

/** Quiet inline placeholder for an empty list inside a card. */
export function EmptyState({ label, icon = 'leaf' }: Props) {
  const { fonts: active } = useAppFonts();
  return (
    <View style={styles.wrap}>
      <View style={styles.icon}>
        <AppIcon name={icon} size={18} color={colors.textMuted} />
      </View>
      <Text style={[styles.text, { fontFamily: active.sans }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    ...continuous,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    ...typography.body,
    fontSize: 15,
    color: colors.textMuted,
  },
});

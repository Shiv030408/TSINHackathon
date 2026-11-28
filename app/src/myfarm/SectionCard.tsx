import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '../components/Card';
import { useAppFonts } from '../fonts';
import { colors, spacing, typography } from '../theme';

type Props = {
  title: string;
  /** Right-aligned action (PillButton). */
  action?: ReactNode;
  children: ReactNode;
};

/** Card with a section title row — matches the Assets tab section cards. */
export function SectionCard({ title, action, children }: Props) {
  const { fonts: active } = useAppFonts();
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text style={[styles.title, { fontFamily: active.sansSemi }]} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      <View>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typography.subtitle,
    letterSpacing: -0.4,
    color: colors.text,
    flex: 1,
  },
});

import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LanguageToggle } from '../i18n/LanguageContext';
import { spacing } from '../theme';

type Props = {
  /** Optional left slot (mock badge, back link, etc.) */
  left?: ReactNode;
  /** Extra controls beside the language toggle */
  rightExtra?: ReactNode;
};

/**
 * Compact chrome for headerless screens — language toggle on the right,
 * optional left/extra slots. Keeps every tab/onboarding screen aligned.
 */
export function ScreenTopBar({ left, rightExtra }: Props) {
  return (
    <View style={styles.bar}>
      <View style={styles.left}>{left ?? <View />}</View>
      <View style={styles.right}>
        {rightExtra}
        <LanguageToggle />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});

import { StyleSheet, Text } from 'react-native';

import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, continuous, radius } from '../theme';
import type { RowSource } from '../types';

/** "Demo" for seeded rows, "Yours" for the farmer's own rows. */
export function SourceBadge({ source }: { source: RowSource }) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const mine = source === 'user';
  return (
    <Text
      style={[styles.badge, mine ? styles.mine : styles.demo, { fontFamily: active.sansSemi }]}>
      {mine ? t.myFarm.badgeYours : t.myFarm.badgeDemo}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.2,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    ...continuous,
    overflow: 'hidden',
  },
  demo: {
    color: colors.accentDeep,
    backgroundColor: colors.accentSoft,
  },
  mine: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
  },
});

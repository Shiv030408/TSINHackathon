import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '../i18n/LanguageContext';
import {
  colors,
  continuous,
  FAB_SIZE,
  fabBottomForInset,
  shadows,
  touchTarget,
} from '../theme';
import { AppIcon } from './AppIcon';
import { PressScale } from './motion';

/**
 * Floating mic that opens the voice modal.
 * Position lives on a wrapper View — not on the Link/Pressable — so expo-router
 * `asChild` Slot cannot drop `bottom` and park the FAB on the Assets tab.
 * Bottom offset = dock occupied height + FAB_TAB_GAP (36) so the FAB clears
 * the floating glass pill and Assets stays tappable.
 */
export function MicButton() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [pressed, setPressed] = useState(false);
  const bottom = fabBottomForInset(insets.bottom);

  return (
    <View pointerEvents="box-none" style={[styles.anchor, { bottom }]}>
      <Link href="/voice" asChild>
        <Pressable
          style={styles.fab}
          accessibilityLabel={t.voice.openMic}
          accessibilityRole="button"
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          hitSlop={8}>
          <PressScale pressed={pressed}>
            <AppIcon name="mic" size={26} color={colors.textOnPrimary} />
          </PressScale>
        </Pressable>
      </Link>
    </View>
  );
}

const fabSide = Math.max(FAB_SIZE, touchTarget + 12);

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    // Match dock floatInset so FAB sits in the side margin above the pill.
    right: 20,
    zIndex: 20,
    alignItems: 'flex-end',
  },
  fab: {
    width: fabSide,
    height: fabSide,
    borderRadius: 999,
    ...continuous,
    backgroundColor: colors.mic,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
    ...shadows.fab,
  },
});

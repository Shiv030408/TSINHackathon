import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { StyleSheet, Text, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import { colors, continuous, fonts, radius } from '../theme';

export type AppIconName =
  | 'home'
  | 'harvest'
  | 'fairprice'
  | 'assets'
  | 'mic'
  | 'land'
  | 'equipment'
  | 'livestock'
  | 'crop'
  | 'leaf'
  | 'plus'
  | 'chevronRight'
  | 'back'
  | 'trash'
  | 'reset'
  | 'calendar'
  | 'money'
  | 'person'
  | 'receipt'
  | 'check'
  | 'alert';

type SymbolNames = {
  ios: SFSymbol;
  android: AndroidSymbol;
  web: AndroidSymbol;
};

/** Cross-platform SF + Material pairs (expo-native-ui / expo-symbols). */
const ICONS: Record<AppIconName, SymbolNames> = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  harvest: { ios: 'leaf.fill', android: 'grass', web: 'grass' },
  fairprice: { ios: 'scalemass.fill', android: 'scale', web: 'scale' },
  assets: { ios: 'shippingbox.fill', android: 'inventory_2', web: 'inventory_2' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  land: { ios: 'map.fill', android: 'landscape', web: 'landscape' },
  equipment: { ios: 'wrench.and.screwdriver.fill', android: 'agriculture', web: 'agriculture' },
  livestock: { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
  crop: { ios: 'leaf.fill', android: 'eco', web: 'eco' },
  leaf: { ios: 'leaf.fill', android: 'nest_eco_leaf', web: 'nest_eco_leaf' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  back: { ios: 'chevron.left', android: 'arrow_back_ios_new', web: 'arrow_back_ios_new' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  reset: { ios: 'arrow.counterclockwise', android: 'restart_alt', web: 'restart_alt' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  money: { ios: 'banknote', android: 'payments', web: 'payments' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  receipt: { ios: 'doc.text', android: 'receipt_long', web: 'receipt_long' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  alert: { ios: 'exclamationmark.triangle.fill', android: 'error', web: 'error' },
};

const FALLBACK_GLYPH: Record<AppIconName, string> = {
  home: 'H',
  harvest: 'Y',
  fairprice: 'F',
  assets: 'A',
  mic: 'M',
  land: 'L',
  equipment: 'E',
  livestock: 'V',
  crop: 'C',
  leaf: 'Y',
  plus: '+',
  chevronRight: '›',
  back: '‹',
  trash: 'X',
  reset: 'R',
  calendar: 'D',
  money: '฿',
  person: 'P',
  receipt: 'B',
  check: '✓',
  alert: '!',
};

type Props = {
  name: AppIconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

/** Native symbols on iOS; Material Symbols on Android/web. Letter fallback if fonts fail. */
export function AppIcon({ name, size = 22, color = colors.primary, style }: Props) {
  const glyph = FALLBACK_GLYPH[name];
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      weight="medium"
      style={style}
      fallback={
        <View style={[styles.fallback, { width: size, height: size }]}>
          <Text style={[styles.fallbackText, { color, fontSize: Math.round(size * 0.55) }]}>
            {glyph}
          </Text>
        </View>
      }
    />
  );
}

type MonoProps = {
  label: string;
  color?: string;
  size?: number;
  textColor?: string;
};

/** Compact monogram badge — premium stand-in for emoji crop/item icons. */
export function Monogram({
  label,
  color = colors.primary,
  size = 40,
  textColor = colors.textOnPrimary,
}: MonoProps) {
  const letters = label.replace(/[^0-9A-Za-z\u0E00-\u0E7F]/g, '').slice(0, 2).toUpperCase() || '·';
  return (
    <View
      style={[
        styles.mono,
        {
          width: size,
          height: size,
          borderRadius: Math.max(radius.sm, size * 0.28),
          backgroundColor: color,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Text style={[styles.monoText, { color: textColor, fontSize: Math.round(size * 0.36) }]}>
        {letters}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    fontFamily: fonts.sansBold,
  },
  mono: {
    alignItems: 'center',
    justifyContent: 'center',
    ...continuous,
  },
  monoText: {
    fontFamily: fonts.sansBold,
    letterSpacing: 0.4,
  },
});

import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { MicButton } from '@/src/components/MicButton';
import { useLanguage } from '@/src/i18n/LanguageContext';
import {
  colors,
  continuous,
  fonts,
  radius,
  shadows,
  spacing,
  tabBarLayout,
  touchTarget,
} from '@/src/theme';

function tabColor(color: unknown) {
  return typeof color === 'string' ? color : colors.tabInactive;
}

function TabLabel({
  label,
  color,
  focused,
}: {
  label: string;
  color: unknown;
  focused: boolean;
}) {
  return (
    <Text
      numberOfLines={1}
      style={{
        color: tabColor(color),
        fontSize: 10,
        lineHeight: 12,
        fontFamily: focused ? fonts.sansSemi : fonts.sansMedium,
        marginTop: 2,
        letterSpacing: focused ? -0.2 : 0.05,
      }}>
      {label}
    </Text>
  );
}

/**
 * Filled SF Symbols (HIG tab-bars) + soft pill when selected so the active
 * tab reads clearly on the floating dock.
 */
function TabIcon({
  name,
  color,
  focused,
}: {
  name: AppIconName;
  color: unknown;
  focused: boolean;
}) {
  return (
    <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
      <AppIcon name={name} color={tabColor(color)} size={22} />
    </View>
  );
}

/**
 * Floating pill tab dock — inset horizontally, lifted above the home
 * indicator. Opaque/glass fill (no expo-blur). Mic FAB clearance tracks
 * `tabBarOccupiedHeight` via `fabBottomForInset`.
 */
function TabNavigator() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const bottomInset = Math.max(insets.bottom, tabBarLayout.minBottomInset);
  const dockBottom = bottomInset + tabBarLayout.floatMargin;
  // Explicit width beats left/right alone — RN tab bar defaults stretch to edges.
  const dockWidth = Math.max(
    0,
    windowWidth - tabBarLayout.floatInset * 2,
  );

  return (
    <View style={styles.root}>
      <Tabs
        // Dock sits above the home indicator; don't double-pad inside the pill.
        safeAreaInsets={{ bottom: 0 }}
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarLabelPosition: 'below-icon',
          tabBarHideOnKeyboard: true,
          // BrandHeader + ScreenTopBar live in each screen — nav header
          // double-pads with safe area and leaves an empty band under the title.
          headerShown: false,
          tabBarStyle: {
            position: 'absolute',
            // Width + left (not left/right alone) — tab bar defaults stretch edge-to-edge.
            left: tabBarLayout.floatInset,
            right: 'auto' as const,
            width: dockWidth,
            bottom: dockBottom,
            height: tabBarLayout.contentHeight,
            paddingTop: spacing.xs,
            paddingBottom: spacing.xs,
            borderRadius: radius.xl + 6,
            ...continuous,
            overflow: 'hidden',
            borderTopWidth: 0,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.glassBorder,
            backgroundColor:
              Platform.OS === 'ios' ? colors.glassFill : colors.bgElevated,
            ...shadows.dock,
          },
          tabBarItemStyle: {
            minHeight: touchTarget,
            paddingTop: 0,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: t.tabs.home,
            tabBarLabel: ({ color, focused }) => (
              <TabLabel label={t.tabs.home} color={color} focused={focused} />
            ),
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name="home" color={color} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="harvest"
          options={{
            title: t.tabs.harvest,
            tabBarLabel: ({ color, focused }) => (
              <TabLabel label={t.tabs.harvest} color={color} focused={focused} />
            ),
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name="harvest" color={color} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="fairprice"
          options={{
            title: t.tabs.fairprice,
            tabBarLabel: ({ color, focused }) => (
              <TabLabel
                label={t.tabs.fairprice}
                color={color}
                focused={focused}
              />
            ),
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name="fairprice" color={color} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="assets"
          options={{
            title: t.tabs.assets,
            tabBarLabel: ({ color, focused }) => (
              <TabLabel label={t.tabs.assets} color={color} focused={focused} />
            ),
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name="assets" color={color} focused={focused} />
            ),
          }}
        />
      </Tabs>
      <MicButton />
    </View>
  );
}

export default function TabLayout() {
  return <TabNavigator />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  iconWrap: {
    minWidth: 48,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
});

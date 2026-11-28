import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { MicButton } from '@/src/components/MicButton';
import { LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import {
  colors,
  fonts,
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
        marginTop: 3,
        letterSpacing: focused ? -0.2 : 0.05,
      }}>
      {label}
    </Text>
  );
}

/**
 * Filled SF Symbols (HIG tab-bars) + soft pill when selected so the active
 * tab reads clearly even next to a green FAB.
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
 * Tab bar — navigation only, filled symbols, single-word labels
 * (tab-bars.md › Best practices). Glass-ish fill on iOS; opaque elsewhere
 * (liquid-glass.md › React Native: prefer opaque on Android).
 * Height = content row + safe-area inset so home-indicator devices stay
 * in sync with MicButton FAB clearance.
 */
function TabNavigator() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, tabBarLayout.minBottomInset);
  const barHeight = tabBarLayout.contentHeight + bottomInset;

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarLabelPosition: 'below-icon',
          tabBarHideOnKeyboard: true,
          headerStyle: {
            backgroundColor: colors.atmosphereTop,
            shadowColor: 'transparent',
            elevation: 0,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.borderSoft,
          },
          headerTitleStyle: {
            color: colors.text,
            fontFamily: fonts.sansSemi,
            fontSize: 17,
            letterSpacing: -0.4,
          },
          headerTitleContainerStyle: {
            maxWidth: '58%',
          },
          headerRight: () => <LanguageToggle />,
          tabBarStyle: {
            backgroundColor:
              Platform.OS === 'ios' ? colors.glassFill : colors.bgElevated,
            borderTopColor: colors.borderSoft,
            borderTopWidth: StyleSheet.hairlineWidth,
            height: barHeight,
            paddingTop: spacing.xs,
            paddingBottom: bottomInset,
            ...Platform.select({
              ios: {
                // Soft lift only — avoid a heavy “dock” shadow.
                shadowColor: '#000',
                shadowOpacity: 0.04,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: -2 },
              },
              android: { elevation: 3 },
              default: {},
            }),
          },
          tabBarItemStyle: {
            minHeight: touchTarget,
            paddingTop: 2,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: t.tabs.home,
            // BrandHeader + lang chips live in the screen — drop nav header to kill top gap.
            headerShown: false,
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
    minWidth: 52,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
});

import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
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

/** True when native BlurView is usable (iOS / Expo Go); else translucent fill. */
const useNativeBlur = Platform.OS === 'ios';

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

function GlassDockBackground() {
  const radiusPx = radius.xl + 6;
  if (useNativeBlur) {
    return (
      <View style={[styles.glassClip, { borderRadius: radiusPx }]}>
        <BlurView intensity={48} tint="light" style={StyleSheet.absoluteFill} />
        <View
          pointerEvents="none"
          style={[styles.glassSheen, { borderRadius: radiusPx }]}
        />
      </View>
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[
        styles.glassFallback,
        {
          borderRadius: radiusPx,
          backgroundColor:
            Platform.OS === 'android'
              ? colors.glassFillAndroid
              : colors.glassFill,
        },
      ]}
    />
  );
}

/**
 * Floating pill tab dock — truly centered (layout width, not window alone),
 * liquid-glass fill (BlurView when available), side insets kept.
 * Mic FAB clearance tracks `tabBarOccupiedHeight` via `fabBottomForInset`.
 */
function TabNavigator() {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [shellWidth, setShellWidth] = useState(windowWidth);
  const bottomInset = Math.max(insets.bottom, tabBarLayout.minBottomInset);
  const dockBottom = bottomInset + tabBarLayout.floatMargin;
  // Measure the tab shell so the pill centers in the real container (web
  // max-width / nested views can diverge from windowWidth).
  const dockWidth = Math.max(0, shellWidth - tabBarLayout.floatInset * 2);
  const dockLeft = Math.max(
    0,
    Math.round((shellWidth - dockWidth) / 2),
  );

  const onShellLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setShellWidth(w);
  }, []);

  return (
    <View style={styles.root} onLayout={onShellLayout}>
      <Tabs
        // Zero all insets — we own float margin + horizontal centering.
        safeAreaInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarLabelPosition: 'below-icon',
          tabBarHideOnKeyboard: true,
          // BrandHeader + ScreenTopBar live in each screen — nav header
          // double-pads with safe area and leaves an empty band under the title.
          headerShown: false,
          tabBarBackground: () => <GlassDockBackground />,
          tabBarStyle: {
            position: 'absolute',
            // Center via left = (shell − width) / 2 — equal side insets.
            left: dockLeft,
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
            borderWidth: StyleSheet.hairlineWidth * 2,
            borderColor: colors.glassBorder,
            // Transparent so BlurView / glass fill shows through.
            backgroundColor: 'transparent',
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
  glassClip: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    backgroundColor: colors.glassFill,
  },
  glassSheen: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassHighlight,
    backgroundColor: 'transparent',
  },
  glassFallback: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassHighlight,
  },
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

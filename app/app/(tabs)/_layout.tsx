import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { MicButton } from '@/src/components/MicButton';
import { LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { colors, fonts, spacing, tabBarLayout, touchTarget } from '@/src/theme';

function tabColor(color: unknown) {
  return typeof color === 'string' ? color : colors.tabInactive;
}

function TabLabel({ label, color }: { label: string; color: unknown }) {
  return (
    <Text
      style={{
        color: tabColor(color),
        fontSize: 10,
        fontFamily: fonts.sansMedium,
        marginTop: 2,
        letterSpacing: 0.1,
      }}>
      {label}
    </Text>
  );
}

function TabIcon({ name, color }: { name: AppIconName; color: unknown }) {
  return <AppIcon name={name} color={tabColor(color)} size={22} />;
}

/**
 * Tab bar — navigation only, filled symbols, single-word labels
 * (tab-bars.md › Best practices). Glass-ish fill on iOS; opaque elsewhere
 * (liquid-glass.md › React Native: prefer opaque on Android).
 */
function TabNavigator() {
  const { t } = useLanguage();

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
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
            height:
              Platform.OS === 'ios'
                ? tabBarLayout.heightIos
                : tabBarLayout.heightAndroid,
            paddingTop: spacing.sm,
            paddingBottom: Platform.OS === 'ios' ? spacing.lg : spacing.sm,
            ...Platform.select({
              ios: {
                shadowColor: '#000',
                shadowOpacity: 0.06,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: -4 },
              },
              android: { elevation: 8 },
              default: {},
            }),
          },
          tabBarItemStyle: {
            minHeight: touchTarget,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: t.tabs.home,
            // BrandHeader + lang chips live in the screen — drop nav header to kill top gap.
            headerShown: false,
            tabBarLabel: ({ color }) => <TabLabel label={t.tabs.home} color={color} />,
            tabBarIcon: ({ color }) => <TabIcon name="home" color={color} />,
          }}
        />
        <Tabs.Screen
          name="harvest"
          options={{
            title: t.tabs.harvest,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.harvest} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon name="harvest" color={color} />,
          }}
        />
        <Tabs.Screen
          name="fairprice"
          options={{
            title: t.tabs.fairprice,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.fairprice} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon name="fairprice" color={color} />,
          }}
        />
        <Tabs.Screen
          name="assets"
          options={{
            title: t.tabs.assets,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.assets} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon name="assets" color={color} />,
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
});

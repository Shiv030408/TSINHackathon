import { Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { MicButton } from '@/src/components/MicButton';
import { LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { colors } from '@/src/theme';

function tabColor(color: unknown) {
  return typeof color === 'string' ? color : colors.tabInactive;
}

function TabLabel({ label, color }: { label: string; color: unknown }) {
  return (
    <Text style={{ color: tabColor(color), fontSize: 11, fontWeight: '600' }}>
      {label}
    </Text>
  );
}

function TabIcon({ emoji, color }: { emoji: string; color: unknown }) {
  return <Text style={{ color: tabColor(color), fontSize: 18 }}>{emoji}</Text>;
}

function TabNavigator() {
  // Safe even if a parent layout briefly mounts tabs outside LanguageProvider.
  const { t } = useLanguage();

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          headerRight: () => <LanguageToggle />,
          tabBarStyle: {
            backgroundColor: colors.bgElevated,
            borderTopColor: colors.border,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: t.tabs.home,
            tabBarLabel: ({ color }) => <TabLabel label={t.tabs.home} color={color} />,
            tabBarIcon: ({ color }) => <TabIcon emoji="🏠" color={color} />,
          }}
        />
        <Tabs.Screen
          name="harvest"
          options={{
            title: t.tabs.harvest,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.harvest} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="🌾" color={color} />,
          }}
        />
        <Tabs.Screen
          name="fairprice"
          options={{
            title: t.tabs.fairprice,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.fairprice} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="⚖️" color={color} />,
          }}
        />
        <Tabs.Screen
          name="assets"
          options={{
            title: t.tabs.assets,
            tabBarLabel: ({ color }) => (
              <TabLabel label={t.tabs.assets} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="📦" color={color} />,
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
  root: { flex: 1 },
});

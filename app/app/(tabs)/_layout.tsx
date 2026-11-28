import { Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { MicButton } from '@/src/components/MicButton';
import { th } from '@/src/i18n/th';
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

export default function TabLayout() {
  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.tabInactive,
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          tabBarStyle: {
            backgroundColor: colors.bgElevated,
            borderTopColor: colors.border,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: th.tabs.home,
            tabBarLabel: ({ color }) => <TabLabel label={th.tabs.home} color={color} />,
            tabBarIcon: ({ color }) => <TabIcon emoji="🏠" color={color} />,
          }}
        />
        <Tabs.Screen
          name="harvest"
          options={{
            title: th.tabs.harvest,
            tabBarLabel: ({ color }) => (
              <TabLabel label={th.tabs.harvest} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="🌾" color={color} />,
          }}
        />
        <Tabs.Screen
          name="fairprice"
          options={{
            title: th.tabs.fairprice,
            tabBarLabel: ({ color }) => (
              <TabLabel label={th.tabs.fairprice} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="⚖️" color={color} />,
          }}
        />
        <Tabs.Screen
          name="assets"
          options={{
            title: th.tabs.assets,
            tabBarLabel: ({ color }) => (
              <TabLabel label={th.tabs.assets} color={color} />
            ),
            tabBarIcon: ({ color }) => <TabIcon emoji="📦" color={color} />,
          }}
        />
      </Tabs>
      <MicButton />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

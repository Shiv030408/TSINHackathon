import { Stack } from 'expo-router';

import { colors } from '@/src/theme';

/** Root `_layout` owns the completed↔tabs redirect; this is just the 3-step stack. */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'slide_from_right',
      }}
    />
  );
}

import { Stack } from 'expo-router';

import { colors } from '@/src/theme';

/** Root `_layout` owns the completed↔tabs redirect; lang → photo → parcels → records → review → confirm. */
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

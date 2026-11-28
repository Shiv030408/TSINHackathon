import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { LanguageProvider, LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { t } = useLanguage();

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="voice"
        options={{
          presentation: 'modal',
          title: t.voice.title,
          headerRight: () => <LanguageToggle />,
        }}
      />
    </Stack>
  );
}

/**
 * LanguageProvider must wrap the entire navigator tree (Stack + tabs + modals).
 * Screens/components also tolerate a missing provider via useLanguage's EN fallback.
 */
export default function RootLayout() {
  return (
    <LanguageProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </LanguageProvider>
  );
}

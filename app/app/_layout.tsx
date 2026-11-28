import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import {
  Fraunces_600SemiBold,
  Fraunces_700Bold,
} from '@expo-google-fonts/fraunces';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { LanguageProvider, LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { colors } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { t } = useLanguage();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.atmosphereTop },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontFamily: 'DMSans_600SemiBold',
          color: colors.text,
        },
        contentStyle: { backgroundColor: colors.bg },
      }}>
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
  const [loaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loaded]);

  if (!loaded) return null;

  return (
    <LanguageProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </LanguageProvider>
  );
}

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
import { colors, fonts } from '@/src/theme';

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
          fontFamily: fonts.sansSemi,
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
 * Never block the tree on custom fonts — useFonts is fire-and-forget.
 * If fonts hang/fail on device, screens still mount (system font fallback).
 */
export default function RootLayout() {
  // Soft-fail: ignore loaded/error — do not gate render on fonts.
  useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
  });

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <LanguageProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </LanguageProvider>
  );
}

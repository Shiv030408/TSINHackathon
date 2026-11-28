import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';

import { AppFontsProvider, useAppFonts } from '@/src/fonts';
import { LanguageProvider, LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import { colors, fonts } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { t } = useLanguage();
  const { fonts: activeFonts } = useAppFonts();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.atmosphereTop },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontFamily: activeFonts.sansSemi || fonts.sansSemi,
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
      <Stack.Screen
        name="my-farm"
        options={{
          presentation: 'card',
          title: t.myFarm.title,
          headerBackTitle: t.tabs.home,
          headerRight: () => <LanguageToggle />,
        }}
      />
    </Stack>
  );
}

function SplashController({ children }: { children: ReactNode }) {
  const { settled } = useAppFonts();

  useEffect(() => {
    if (settled) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [settled]);

  // Failsafe: never leave splash up forever if font state stalls.
  useEffect(() => {
    const id = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 4000);
    return () => clearTimeout(id);
  }, []);

  return <>{children}</>;
}

/**
 * LanguageProvider must wrap the entire navigator tree (Stack + tabs + modals).
 * Fonts never gate the tree — system fallbacks keep iPhone text visible.
 * (#23 removed `if (!loaded) return null`; this PR also stops baking unloaded
 * PostScript font names into StyleSheets and soft-fails LinearGradient / reanimated.)
 */
export default function RootLayout() {
  return (
    <AppFontsProvider>
      <LanguageProvider>
        <SplashController>
          <StatusBar style="dark" />
          <RootNavigator />
        </SplashController>
      </LanguageProvider>
    </AppFontsProvider>
  );
}

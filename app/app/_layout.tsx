import { Redirect, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';

import { FarmerProvider } from '@/src/farmer/FarmerContext';
import { AppFontsProvider, useAppFonts } from '@/src/fonts';
import { LanguageProvider, LanguageToggle, useLanguage } from '@/src/i18n/LanguageContext';
import {
  OnboardingProvider,
  useOnboarding,
} from '@/src/onboarding/OnboardingContext';
import { colors, fonts } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { t } = useLanguage();
  const { fonts: activeFonts } = useAppFonts();
  const { ready, completed } = useOnboarding();
  const segments = useSegments();

  if (!ready) return null;

  const inOnboarding = segments[0] === '(onboarding)';

  // Gate once: send first-run users into onboarding, keep them there while
  // they step Welcome → Farm → Savings, then land on existing tabs.
  // Always mount Stack so in-group navigation (farm/savings) keeps working.
  return (
    <>
      {!completed && !inOnboarding ? <Redirect href="/(onboarding)" /> : null}
      {completed && inOnboarding ? <Redirect href="/(tabs)" /> : null}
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
        <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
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
    </>
  );
}

function SplashController({ children }: { children: ReactNode }) {
  const { settled } = useAppFonts();
  const { ready } = useOnboarding();

  useEffect(() => {
    if (settled && ready) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [settled, ready]);

  // Failsafe: never leave splash up forever if font/onboarding state stalls.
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
 * OnboardingProvider gates first-run Welcome → Farm → Savings, then existing tabs.
 * Fonts never gate the tree — system fallbacks keep iPhone text visible.
 */
export default function RootLayout() {
  return (
    <AppFontsProvider>
      <LanguageProvider>
        <OnboardingProvider>
          <FarmerProvider>
            <SplashController>
              <StatusBar style="dark" />
              <RootNavigator />
            </SplashController>
          </FarmerProvider>
        </OnboardingProvider>
      </LanguageProvider>
    </AppFontsProvider>
  );
}

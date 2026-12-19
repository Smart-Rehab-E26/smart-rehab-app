import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { Session } from '@supabase/supabase-js';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { UserContext } from '@/hooks/use-user';
import { supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthInitialized, setIsAuthInitialized] = useState(false);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsAuthInitialized(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <UserContext.Provider value={session?.user ?? null}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!isAuthInitialized}>
            <Stack.Screen name="loading" />
          </Stack.Protected>
          <Stack.Protected guard={isAuthInitialized && session !== null}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={isAuthInitialized && session === null}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      </UserContext.Provider>
    </ThemeProvider>
  );
}

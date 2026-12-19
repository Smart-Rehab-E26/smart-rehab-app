import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { Session } from '@supabase/supabase-js';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { DemoContext, UserContext } from '@/hooks/use-user';
import { supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthInitialized, setIsAuthInitialized] = useState(!supabase);

  const [demoActive, setDemoActive] = useState(false);
  const user = !supabase && demoActive ? { id: 'local-demo', email: 'demo@example.test' } : session?.user;

  useEffect(() => {
    if (!supabase) return;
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
      <DemoContext.Provider value={supabase ? null : setDemoActive}>
        <UserContext.Provider value={user ?? null}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={!isAuthInitialized}>
              <Stack.Screen name="loading" />
            </Stack.Protected>
            <Stack.Protected guard={isAuthInitialized && !!user}>
              <Stack.Screen name="(app)" />
            </Stack.Protected>
            <Stack.Protected guard={isAuthInitialized && !user}>
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Screen name="movements" />
          </Stack>
        </UserContext.Provider>
      </DemoContext.Provider>
    </ThemeProvider>
  );
}

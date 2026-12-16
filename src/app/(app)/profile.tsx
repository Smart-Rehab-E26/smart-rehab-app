import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  const [email, setEmail] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    let isMounted = true;

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setLoadError(error.message);
          return;
        }
        setEmail(data.session?.user.email ?? null);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load your account.');
      });

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSignOut() {
    setIsSigningOut(true);
    setSignOutError(null);

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setSignOutError(error.message);
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out. Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  }

  const avatarLetter = email?.trim().charAt(0).toUpperCase() || 'U';

  return (
    <Screen overline="Your account" title="Profile">
      <ThemedView type="backgroundElement" style={styles.profileCard}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarLetter}</Text>
          </View>
          <View style={styles.accountDetails}>
            <ThemedText type="smallBold">Email</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {email ?? (loadError ? 'Email unavailable' : 'Loading account…')}
            </ThemedText>
          </View>
        </View>
        {loadError && (
          <ThemedText accessibilityRole="alert" type="small" style={styles.errorText}>
            Could not load your account: {loadError}
          </ThemedText>
        )}
      </ThemedView>

      <ThemedText type="small" themeColor="textSecondary" style={styles.description}>
        Your account keeps your rehabilitation information associated with you.
      </ThemedText>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isSigningOut }}
        disabled={isSigningOut}
        onPress={() => void handleSignOut()}
        style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}>
        <SymbolView
          name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
          size={18}
          tintColor="#FFFFFF"
        />
        <Text style={styles.signOutButtonText}>{isSigningOut ? 'Signing out…' : 'Sign out'}</Text>
      </Pressable>
      {signOutError && (
        <ThemedText accessibilityRole="alert" type="small" style={styles.errorText}>
          Could not sign out: {signOutError}
        </ThemedText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    borderRadius: 14,
    gap: Spacing.three,
    padding: Spacing.three,
  },
  profileHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: Brand.primary,
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  accountDetails: {
    flex: 1,
    gap: Spacing.one,
  },
  description: {
    lineHeight: 21,
  },
  signOutButton: {
    alignItems: 'center',
    backgroundColor: Brand.danger,
    borderRadius: 12,
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: Spacing.three,
  },
  signOutButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  errorText: {
    color: Brand.danger,
  },
  pressed: {
    opacity: 0.75,
  },
});

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useContext, useState } from 'react';
import { Image } from 'expo-image';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DemoContext } from '@/hooks/use-user';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Colors, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type AuthMode = 'signIn' | 'signUp';
const IMAGE_BACKGROUND = '#F1F1F3';

export function AuthScreen() {
  const theme = useTheme();
  const setDemo = useContext(DemoContext);
  const screenBackground =
    theme.background === Colors.light.background ? IMAGE_BACKGROUND : theme.background;
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  async function handleSubmit() {
    if (!supabase) return;
    setErrorMessage(null);
    setInfoMessage(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setErrorMessage('Enter your email and password.');
      return;
    }

    if (mode === 'signUp' && password !== confirmPassword) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'signUp') {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
        });

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        if (!data.session) {
          setInfoMessage('Account created. Check your email to confirm it, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) {
          setErrorMessage(error.message);
        }
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Authentication failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage(null);
    setInfoMessage(null);
  }

  const isSignUp = mode === 'signUp';

  return (
    <ThemedView style={[styles.container, { backgroundColor: screenBackground }]}>
      <StatusBar style="auto" />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled">
            <View style={styles.hero}>
              <Image
                accessibilityLabel="Knee rehabilitation brace"
                contentFit="contain"
                source={require('@/assets/images/image.webp')}
                style={styles.heroImage}
              />
            </View>
            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              {setDemo ? (
                <>
                  <ThemedText type="subtitle">Smart Rehab</ThemedText>
                  <ThemedText>Local demo · Your sessions stay on this device.</ThemedText>
                  <Button title="Enter demo" onPress={() => setDemo(true)} />
                </>
              ) : (
                <>
                  <ThemedText type="subtitle" style={styles.title}>
                    {isSignUp ? 'Create account' : 'Welcome back'}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {isSignUp
                      ? 'Save your rehabilitation progress privately.'
                      : 'Sign in to continue to your rehabilitation summary.'}
                  </ThemedText>

                  <View style={styles.fields}>
                    <TextInput
                      accessibilityLabel="Email address"
                      autoCapitalize="none"
                      autoComplete="email"
                      autoCorrect={false}
                      keyboardType="email-address"
                      onChangeText={setEmail}
                      placeholder="Email address"
                      placeholderTextColor={theme.textSecondary}
                      returnKeyType="next"
                      style={[
                        styles.input,
                        {
                          backgroundColor: screenBackground,
                          borderColor: theme.backgroundSelected,
                          color: theme.text,
                        },
                      ]}
                      value={email}
                    />
                    <TextInput
                      accessibilityLabel="Password"
                      autoCapitalize="none"
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      onChangeText={setPassword}
                      onSubmitEditing={() => void handleSubmit()}
                      placeholder="Password"
                      placeholderTextColor={theme.textSecondary}
                      returnKeyType="done"
                      secureTextEntry
                      style={[
                        styles.input,
                        {
                          backgroundColor: screenBackground,
                          borderColor: theme.backgroundSelected,
                          color: theme.text,
                        },
                      ]}
                      value={password}
                    />
                    {isSignUp && (
                      <TextInput
                        accessibilityLabel="Confirm password"
                        autoCapitalize="none"
                        autoComplete="new-password"
                        onChangeText={setConfirmPassword}
                        onSubmitEditing={() => void handleSubmit()}
                        placeholder="Confirm password"
                        placeholderTextColor={theme.textSecondary}
                        returnKeyType="done"
                        secureTextEntry
                        style={[
                          styles.input,
                          {
                            backgroundColor: screenBackground,
                            borderColor: theme.backgroundSelected,
                            color: theme.text,
                          },
                        ]}
                        value={confirmPassword}
                      />
                    )}
                  </View>

                  {errorMessage && (
                    <ThemedText accessibilityRole="alert" style={styles.error}>
                      {errorMessage}
                    </ThemedText>
                  )}
                  {infoMessage && (
                    <ThemedText accessibilityRole="alert" style={styles.info}>
                      {infoMessage}
                    </ThemedText>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isSubmitting }}
                    disabled={isSubmitting}
                    onPress={() => void handleSubmit()}
                    style={({ pressed }) => [
                      styles.submitButton,
                      (pressed || isSubmitting) && styles.pressed,
                    ]}>
                    <Text style={styles.submitButtonText}>
                      {isSubmitting ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
                    </Text>
                  </Pressable>

                  <View style={styles.modeRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {isSignUp ? 'Already have an account?' : 'New to Smart Rehab?'}
                    </ThemedText>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isSubmitting}
                      onPress={() => changeMode(isSignUp ? 'signIn' : 'signUp')}>
                      <Text style={styles.modeLink}>{isSignUp ? 'Sign in' : 'Create account'}</Text>
                    </Pressable>
                  </View>
                </>
              )}
              <Button title="Preview exercises" variant="secondary" onPress={() => router.push('/movements')} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  hero: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: IMAGE_BACKGROUND,
    borderRadius: 24,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 480,
    flexGrow: 1,
    justifyContent: 'center',
    maxHeight: 420,
    minHeight: 150,
  },
  heroImage: {
    height: '100%',
    maxWidth: 480,
    width: '100%',
  },
  card: {
    alignSelf: 'center',
    borderRadius: 24,
    gap: Spacing.three,
    maxWidth: 480,
    padding: Spacing.four,
    width: '100%',
    marginTop: -Spacing.five,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
  },
  fields: {
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
  },
  error: {
    color: Brand.danger,
  },
  info: {
    color: Brand.success,
  },
  submitButton: {
    alignItems: 'center',
    backgroundColor: Brand.primary,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 52,
    marginTop: Spacing.one,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
  modeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    justifyContent: 'center',
  },
  modeLink: {
    color: Brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});

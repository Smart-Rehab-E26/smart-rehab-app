import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useBrace } from '@/ble/brace-context';
import { BraceCard } from '@/components/brace-status';
import { Button } from '@/components/button';
import { ProgressBar } from '@/components/charts';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { deleteUserData } from '@/db/repository';
import { useProfile } from '@/hooks/use-data';
import { DemoContext, useUser } from '@/hooks/use-user';
import { supabase } from '@/lib/supabase';
import { formatDate, treatmentProgress } from '@/stats/treatment';

export default function ProfileScreen() {
  const user = useUser();
  const setDemo = useContext(DemoContext);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    if (!supabase) return setDemo?.(false);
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

  const avatarLetter = user.email?.trim().charAt(0).toUpperCase() || 'U';

  return (
    <Screen overline="Your account" title="Profile">
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarLetter}</Text>
          </View>
          <View style={styles.accountDetails}>
            <ThemedText type="smallBold">Email</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {user.email ?? 'No email'}
            </ThemedText>
          </View>
        </View>
      </ThemedView>

      <PatientCard />

      <BraceCard />

      <DeleteDataButton />

      <Button
        title={isSigningOut ? 'Signing out…' : 'Sign out'}
        variant="danger"
        disabled={isSigningOut}
        onPress={() => void handleSignOut()}
      />
      {signOutError && (
        <ThemedText accessibilityRole="alert" type="small" style={styles.errorText}>
          Could not sign out: {signOutError}
        </ThemedText>
      )}
    </Screen>
  );
}

function PatientCard() {
  const { data: profile, loading } = useProfile();
  if (loading) return null;

  if (!profile) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">Set up your rehab profile</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Tell us what you are recovering from and when your treatment runs, so your progress can be tracked.
        </ThemedText>
        <Button title="Set up profile" onPress={() => router.push('/profile/edit')} />
      </ThemedView>
    );
  }

  const progress = treatmentProgress(profile);
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.cardTitle}>
        <SymbolView
          name={{ ios: 'cross.case.fill', android: 'medical_services', web: 'medical_services' }}
          size={20}
          tintColor={Brand.primary}
        />
        <ThemedText type="smallBold">Rehabilitation</ThemedText>
      </View>
      <ThemedText style={styles.condition}>{profile.condition}</ThemedText>
      <Row label="Operated knee" value={profile.operatedSide === 'left' ? 'Left' : 'Right'} />
      <Row label="Surgery" value={formatDate(profile.surgeryDate)} />
      <Row label="Treatment started" value={formatDate(profile.treatmentStart)} />
      <Row label="Treatment ends" value={formatDate(profile.treatmentEnd)} />
      <Row label="Target knee bend" value={`${profile.targetFlexion}°`} />
      {progress && (
        <View style={styles.progress}>
          <View style={styles.row}>
            <ThemedText type="smallBold">
              {progress.phase === 'upcoming'
                ? 'Starts soon'
                : progress.phase === 'finished'
                  ? 'Treatment complete'
                  : `Week ${progress.week} of ${progress.totalWeeks}`}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {progress.daysLeft} days left
            </ThemedText>
          </View>
          <ProgressBar value={progress.fraction} color={Brand.primary} />
        </View>
      )}
      <Button title="Edit" variant="secondary" onPress={() => router.push('/profile/edit')} />
    </ThemedView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

function DeleteDataButton() {
  const db = useSQLiteContext();
  const brace = useBrace();
  const userId = useUser().id;
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);

  async function handlePress() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    // Drain queued SD writes before deleting them, including on a reconnect.
    if (brace.brace?.kind === 'ble') await brace.disconnect();
    await deleteUserData(db, userId);
    setConfirming(false);
    setDone(true);
  }

  return (
    <View style={styles.gap}>
      <Button
        title={confirming ? 'Tap again to delete all data on this phone' : 'Delete my data'}
        variant="secondary"
        onPress={() => void handlePress()}
      />
      {done && (
        <ThemedText accessibilityRole="alert" type="small" themeColor="textSecondary">
          Your sessions and profile were deleted from this phone.
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    gap: Spacing.two,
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
  cardTitle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  condition: {
    fontSize: 20,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progress: {
    gap: Spacing.one,
    marginVertical: Spacing.one,
  },
  gap: {
    gap: Spacing.two,
  },
  errorText: {
    color: Brand.danger,
  },
});

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useBrace } from '@/ble/brace-context';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { LiveSession, type FinishedAttempt } from '@/components/live-session';
import { SessionResult } from '@/components/session-result';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { describeTarget, findExercise, type Exercise } from '@/data/exercises';
import { useProgress } from '@/hooks/use-progress';
import { isUnlocked } from '@/stats/gamification';

type Phase = { name: 'ready' } | { name: 'live'; pointsBefore: number } | { name: 'result'; pointsBefore: number; attempt: FinishedAttempt };

export default function ExerciseSessionScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const exercise = findExercise(exerciseId);
  const { points, loading } = useProgress();
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });

  let content;
  if (!exercise) {
    content = <Message text="This exercise does not exist." />;
  } else if (loading) {
    content = null;
  } else if (!isUnlocked(exercise, points) && phase.name === 'ready') {
    content = <Message text={`Unlocks at ${exercise.unlockPoints} points. You have ${points}.`} />;
  } else if (phase.name === 'ready') {
    content = <Ready exercise={exercise} onStart={() => setPhase({ name: 'live', pointsBefore: points })} />;
  } else if (phase.name === 'live') {
    content = (
      <LiveSession
        exercise={exercise}
        onFinished={(attempt) => setPhase({ name: 'result', pointsBefore: phase.pointsBefore, attempt })}
      />
    );
  } else {
    content = (
      <SessionResult
        attempt={phase.attempt}
        pointsBefore={phase.pointsBefore}
        onRetry={() => setPhase({ name: 'ready' })}
        onDone={() => router.back()}
      />
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: exercise?.name ?? 'Exercise', gestureEnabled: phase.name !== 'live' }} />
      <ScrollView contentContainerStyle={styles.content}>{content}</ScrollView>
    </ThemedView>
  );
}

function Ready({ exercise, onStart }: { exercise: Exercise; onStart: () => void }) {
  const brace = useBrace();
  const connected = brace.status === 'connected';
  return (
    <View style={styles.gap}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="subtitle">{exercise.name}</ThemedText>
        <ThemedText>{exercise.description}</ThemedText>
        <ThemedText type="smallBold">
          {exercise.sets} sets × {exercise.reps} reps · {describeTarget(exercise)}
        </ThemedText>
      </ThemedView>

      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">Smart brace</ThemedText>
        <BraceStatusDot />
        {!connected && (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Connect your brace so the app can count your reps.
            </ThemedText>
            <Button title="Connect brace" variant="secondary" onPress={() => router.push('/profile/brace')} />
          </>
        )}
      </ThemedView>

      <Button title="Start" disabled={!connected} onPress={onStart} />
    </View>
  );
}

function Message({ text }: { text: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText>{text}</ThemedText>
      <Button title="Back to exercises" variant="secondary" onPress={() => router.back()} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  gap: {
    gap: Spacing.three,
  },
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
});

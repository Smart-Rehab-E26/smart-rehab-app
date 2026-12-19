import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { useBrace } from '@/ble/brace-context';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { CompletionChime } from '@/components/completion-chime';
import { LiveSession, type FinishedAttempt } from '@/components/live-session';
import { MovementGuide } from '@/components/movement/guide';
import { SessionResult } from '@/components/session-result';
import { ThemedText } from '@/components/themed-text';
import { VoiceToggle } from '@/components/voice-toggle';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { describeTarget, findExercise, type Exercise } from '@/data/exercises';
import { useProgress } from '@/hooks/use-progress';

type Phase = { name: 'ready' } | { name: 'live'; pointsBefore: number } | { name: 'result'; pointsBefore: number; attempt: FinishedAttempt };

export default function ExerciseSessionScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const exercise = findExercise(exerciseId);
  const { points, loading, unlocked } = useProgress();
  const [chime, setChime] = useState(true);
  const [voice, setVoice] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });

  let content;
  if (!exercise) {
    content = <Message text="This exercise does not exist." />;
  } else if (loading) {
    content = null;
  } else if (!unlocked.includes(exercise) && phase.name === 'ready') {
    content = <Message text={`Unlocks at ${exercise.unlockPoints} points. You have ${points}.`} />;
  } else if (phase.name === 'ready') {
    content = <Ready exercise={exercise} voice={voice} onVoiceChange={setVoice} chime={chime} onChimeChange={setChime} onStart={() => setPhase({ name: 'live', pointsBefore: points })} />;
  } else if (phase.name === 'live') {
    content = (
      <LiveSession
        exercise={exercise}
        voice={voice}
        onVoiceChange={setVoice}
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
      {phase.name === 'result' && phase.attempt.result.success && chime && <CompletionChime afterCount={voice} />}
      <Stack.Screen options={{ title: exercise?.name ?? 'Exercise', gestureEnabled: phase.name !== 'live' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>{content}</ScrollView>
    </ThemedView>
  );
}

function Ready({ exercise, onStart, voice, onVoiceChange, chime, onChimeChange }: {
  chime: boolean;
  onChimeChange: (enabled: boolean) => void;
  exercise: Exercise;
  onStart: () => void;
  voice: boolean;
  onVoiceChange: (enabled: boolean) => void;
}) {
  const brace = useBrace();
  const connected = brace.status === 'connected';
  return (
    <View style={styles.gap}>
      <MovementGuide exercise={exercise} />
      <View style={styles.instruction}>
        <ThemedText style={styles.plan}>{exercise.sets} sets of {exercise.reps} reps</ThemedText>
        <ThemedText themeColor="textSecondary">{exercise.description}</ThemedText>
        <ThemedText type="smallBold">Goal · {describeTarget(exercise)}</ThemedText>
      </View>

      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.connection}>
          <ThemedText type="smallBold">{brace.brace?.name ?? 'Smart brace'}</ThemedText>
          <BraceStatusDot />
        </View>
        {connected && (
          <View style={styles.connection}>
            <VoiceToggle enabled={voice} onChange={onVoiceChange} />
            <View style={styles.sound}>
              <Switch accessibilityLabel="Finish sound" value={chime} onValueChange={onChimeChange}
                trackColor={{ true: Brand.primary }} thumbColor="#FFFFFF" />
              <ThemedText type="smallBold">Finish sound</ThemedText>
            </View>
          </View>
        )}
        {!connected && (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Connect your brace so the app can count your reps.
            </ThemedText>
            <Button title="Connect brace" onPress={() => router.push('/profile/brace')} />
            {!brace.brace && <Button title="Use simulated brace" variant="secondary" onPress={() => void brace.startSimulator('simulated')} />}
          </>
        )}
      </ThemedView>

      {connected && <Button title="Start exercise" onPress={onStart} />}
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
  sound: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  plan: { fontWeight: '700', fontSize: 21, lineHeight: 26 },
  instruction: { paddingHorizontal: 6, gap: 8 },
  connection: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  gap: {
    gap: Spacing.three,
  },
  card: {
    borderRadius: 20,
    gap: Spacing.two,
    padding: Spacing.three,
  },
});

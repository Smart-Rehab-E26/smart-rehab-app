import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { exercises } from '@/data/exercises';
import { setPainScore } from '@/db/repository';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';
import { newlyUnlocked } from '@/stats/gamification';
import { formPercent } from '@/stats/session-tracker';

import type { FinishedAttempt } from './live-session';

/** Happy or sad face, points, streak and newly unlocked exercises after an attempt. */
export function SessionResult({
  attempt,
  pointsBefore,
  onRetry,
  onDone,
}: {
  attempt: FinishedAttempt;
  pointsBefore: number;
  onRetry: () => void;
  onDone: () => void;
}) {
  const { result, stats } = attempt;
  const { streak } = useProgress();
  const unlocked = newlyUnlocked(exercises, pointsBefore, pointsBefore + result.points);

  return (
    <View style={styles.container}>
      <ThemedView type="backgroundElement" style={styles.hero}>
        <Animated.View entering={ZoomIn.springify()}>
          <Text
            style={styles.face}
            accessibilityLabel={result.success ? 'Exercise completed' : 'Exercise not completed'}>
            {result.success ? '😊' : '😢'}
          </Text>
        </Animated.View>
        <ThemedText type="subtitle" style={styles.center}>
          {result.success ? 'Great job!' : 'Not quite – try again'}
        </ThemedText>
        {result.success ? (
          <ThemedText style={[styles.points, { color: Brand.success }]}>+{result.points} points</ThemedText>
        ) : (
          result.reasons.map((reason) => (
            <ThemedText key={reason} type="smallBold" style={styles.reason}>
              {reason}
            </ThemedText>
          ))
        )}
        <ThemedText style={styles.streak} accessibilityLabel={`${streak.days} day streak`}>
          🔥 {streak.days} day streak
        </ThemedText>
      </ThemedView>

      {unlocked.map((exercise) => (
        <Animated.View key={exercise.id} entering={ZoomIn.delay(300).springify()}>
          <ThemedView type="backgroundElement" style={[styles.card, styles.unlock]}>
            <ThemedText type="smallBold">🔓 New exercise unlocked!</ThemedText>
            <ThemedText style={styles.unlockName}>{exercise.name}</ThemedText>
          </ThemedView>
        </Animated.View>
      ))}

      <ThemedView type="backgroundElement" style={styles.card}>
        <Row label="Reps" value={`${stats.reps}`} />
        <Row label="Clean reps" value={`${formPercent(stats)}%`} />
        <Row label="Best bend" value={`${Math.round(stats.maxFlexion)}°`} />
        {stats.valgusEvents > 0 && <Row label="Knee caved in" value={`${stats.valgusEvents}×`} />}
      </ThemedView>

      <PainInput sessionId={attempt.sessionId} />

      {!result.success && <Button title="Try again" onPress={onRetry} />}
      <Button title="Done" variant={result.success ? 'primary' : 'secondary'} onPress={onDone} />
    </View>
  );
}

function PainInput({ sessionId }: { sessionId: string }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [pain, setPain] = useState<number | null>(null);

  function choose(value: number) {
    setPain(value);
    void setPainScore(db, sessionId, value);
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">How much pain did you feel? (optional)</ThemedText>
      <View style={styles.painRow}>
        {Array.from({ length: 11 }, (_, value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: pain === value }}
            accessibilityLabel={`Pain ${value} of 10`}
            onPress={() => choose(value)}
            style={[styles.painOption, { backgroundColor: pain === value ? Brand.primary : theme.backgroundSelected }]}>
            <ThemedText type="smallBold" style={pain === value && styles.painSelected}>
              {value}
            </ThemedText>
          </Pressable>
        ))}
      </View>
      <View style={styles.spread}>
        <ThemedText type="small" themeColor="textSecondary">
          No pain
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Worst pain
        </ThemedText>
      </View>
    </ThemedView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.spread}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  hero: {
    alignItems: 'center',
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.four,
  },
  face: {
    fontSize: 96,
    lineHeight: 112,
  },
  center: {
    textAlign: 'center',
  },
  points: {
    fontSize: 24,
    fontWeight: '800',
  },
  reason: {
    color: Brand.danger,
    textAlign: 'center',
  },
  streak: {
    fontSize: 18,
    fontWeight: '700',
  },
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  unlock: {
    borderColor: Brand.warning,
    borderWidth: 2,
  },
  unlockName: {
    fontSize: 20,
    fontWeight: '800',
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  painRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  painOption: {
    alignItems: 'center',
    borderRadius: 8,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  painSelected: {
    color: '#FFFFFF',
  },
});

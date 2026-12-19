import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Medal } from '@/components/game-stats';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { exercises } from '@/data/exercises';
import { setPainScore } from '@/db/repository';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';
import { newlyUnlocked } from '@/stats/gamification';

import type { FinishedAttempt } from './live-session';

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
  const [details, setDetails] = useState(false);
  const { result, stats } = attempt;
  const { streak, plan } = useProgress();
  const unlocked = newlyUnlocked(exercises.filter((e) => !plan.includes(e)), pointsBefore, pointsBefore + result.points);

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        {result.success && <Medal earned size={60} />}
        <View style={styles.message}>
          <ThemedText style={styles.heading}>
            {stats.samples === 0 ? 'No data recorded' : result.success ? 'Exercise complete' : 'Session saved'}
          </ThemedText>
          <ThemedText style={styles.note}>
            {stats.samples === 0 ? 'Check your brace connection before starting.' :
              result.success ? result.points ? `+${result.points} points${streak.days ? ' · ' + streak.days + '-day streak' : ''}` : 'Points already earned today'
              : result.reasons[0] ?? 'Your session was recorded.'}
          </ThemedText>
          {unlocked.map((exercise) => (
            <ThemedText key={exercise.id} style={styles.note}>Unlocked {exercise.name.toLowerCase()}</ThemedText>
          ))}
        </View>
      </View>
      {stats.samples > 0 && <>
        <ThemedView type="backgroundElement" style={styles.card}>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <ThemedText style={styles.value}>{stats.reps}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Total reps</ThemedText>
            </View>
            <View style={styles.metric}>
              <ThemedText style={styles.value}>{Math.round(stats.maxFlexion)}°</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Peak bend</ThemedText>
            </View>
          </View>
          <Row label="Reps without alerts" value={`${stats.cleanReps} of ${stats.reps}`} />
          <Row label="Alignment alerts" value={String(stats.valgusEvents)} />
          <Row label="Angle alerts" value={String(stats.angleLimitEvents)} />
          <Pressable onPress={() => setDetails(!details)} accessibilityRole="button"
            accessibilityState={{ expanded: details }} style={styles.toggle}>
            <ThemedText type="smallBold" themeColor="textSecondary">{details ? 'Hide muscle readings' : 'Show muscle readings'}</ThemedText>
          </Pressable>
          {details && <>
            <Row label="Peak quad signal" value={String(stats.emgQuadPeak)} />
            <Row label="Peak hamstring signal" value={String(stats.emgHamPeak)} />
          </>}
        </ThemedView>
        <PainInput sessionId={attempt.sessionId} />
      </>}
      <Button title="Done" onPress={onDone} />
      {!result.success && <Button title="Try again" variant="secondary" onPress={onRetry} />}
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
    gap: 12,
  },
  hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#102547', padding: 20, borderRadius: 22, gap: 14 },
  heading: { color: '#FFFFFF', fontWeight: '700', fontSize: 23, lineHeight: 29 },
  note: { color: '#BFF2DD', fontSize: 15, lineHeight: 22 },
  message: { flex: 1, gap: 4 },
  metrics: { flexDirection: 'row', marginBottom: 8 },
  metric: { flex: 1, alignItems: 'center' },
  value: { fontSize: 32, fontWeight: '700', lineHeight: 40 },
  toggle: { justifyContent: 'center', minHeight: 44 },
  card: {
    borderRadius: 20,
    gap: Spacing.two,
    padding: Spacing.three,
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

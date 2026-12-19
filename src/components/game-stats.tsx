import { StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/components/charts';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { UNLOCK_STEP } from '@/data/exercises';
import { useProgress } from '@/hooks/use-progress';

/** Streak, points and progress to the next unlock. */
export function GameStats() {
  const { streak, points, next, loading } = useProgress();
  if (loading) return null;
  const toNext = next ? (UNLOCK_STEP - next.pointsNeeded) / UNLOCK_STEP : 1;
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.row}>
        <Stat
          emoji="🔥"
          value={`${streak.days}`}
          label="day streak"
          accessibilityLabel={`${streak.days} day streak`}
        />
        <Stat emoji="⭐" value={`${points}`} label="points" accessibilityLabel={`${points} points`} />
      </View>
      {!streak.doneToday && (
        <ThemedText type="small" style={styles.reminder}>
          {streak.days > 0 ? 'Complete 1 exercise today to keep your streak!' : 'Complete an exercise to start a streak!'}
        </ThemedText>
      )}
      {next ? (
        <View style={styles.next}>
          <View style={styles.spread}>
            <ThemedText type="small" themeColor="textSecondary">
              🔒 Next: {next.exercise.name}
            </ThemedText>
            <ThemedText type="smallBold">{next.pointsNeeded} pts to go</ThemedText>
          </View>
          <ProgressBar value={Math.max(toNext, 0)} color={Brand.warning} />
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          All exercises unlocked 🎉
        </ThemedText>
      )}
    </ThemedView>
  );
}

function Stat({
  emoji,
  value,
  label,
  accessibilityLabel,
}: {
  emoji: string;
  value: string;
  label: string;
  accessibilityLabel: string;
}) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={accessibilityLabel}>
      <ThemedText style={styles.emoji}>{emoji}</ThemedText>
      <View>
        <ThemedText style={styles.value}>{value}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  stat: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.two,
  },
  emoji: {
    fontSize: 32,
    lineHeight: 40,
  },
  value: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 28,
  },
  reminder: {
    color: Brand.warning,
    fontWeight: '700',
  },
  next: {
    gap: Spacing.one,
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

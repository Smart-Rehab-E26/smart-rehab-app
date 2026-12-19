import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ProgressBar } from '@/components/charts';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand } from '@/constants/theme';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { dayKey } from '@/stats/gamification';
import { currentWeek, weekdayLabels } from '@/stats/summary';

export function Medal({ earned, size = 48 }: { earned: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52">
      <Path fill={earned ? '#175DCE' : '#9BAFC5'} d="M12 24 L5 49 L15 45 L21 51 L27 30 L32 51 L39 45 L48 49 L39 23Z" />
      <Circle cx="26" cy="21" r="20" fill={earned ? '#F9AA3C' : '#BED0E3'} />
      <Circle cx="26" cy="21" r="16" stroke={earned ? '#FFF1B0' : '#E5F0FB'} strokeWidth="2" fill={earned ? '#FFD773' : '#DAE8F6'} />
      <Path d="M14 29 L23 14 L27 21 L31 16 L39 29Z" fill={earned ? '#854A21' : '#69829D'} />
      <Path d="M20 19 L23 14 L26 19 L23 18Z" fill="white" />
    </Svg>
  );
}

export function GameStats() {
  const { streak, points, next, loading, completedDays } = useProgress();
  const theme = useTheme();
  const today = useToday();
  if (loading) return null;
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.row}>
        <ThemedText style={styles.title}>{streak.days ? `${streak.days}-day streak` : 'This week'}</ThemedText>
        <ThemedText type="smallBold" themeColor="textSecondary">{points} points</ThemedText>
      </View>
      <View style={styles.row}>
        {currentWeek(today).map((date, index) => {
          const done = completedDays.has(dayKey(date));
          const current = dayKey(today) === dayKey(date);
          return (
            <View key={index} accessible accessibilityLabel={`${date.toDateString()}, ${done ? 'plan complete' : 'not completed'}`} style={styles.day}>
              <ThemedText type="small" themeColor="textSecondary">{weekdayLabels[index]}</ThemedText>
              <View style={[styles.dot, { backgroundColor: done ? '#15785F' : theme.background, borderColor: current ? Brand.primary : 'transparent' }]}>
                <ThemedText type="smallBold" style={done && styles.white}>{done ? '✓' : date.getDate()}</ThemedText>
              </View>
            </View>
          );
        })}
      </View>
      <ThemedText type="small">
        {streak.doneToday ? 'Plan complete. Your streak is up to date.' :
          streak.days ? 'Finish today’s plan to keep your streak.' : 'Complete today’s plan to start your streak.'}
      </ThemedText>
      {next && <>
        <ProgressBar value={points / next.exercise.unlockPoints} color={Brand.primary} />
        <ThemedText type="small" themeColor="textSecondary">{next.pointsNeeded} points until {next.exercise.name.toLowerCase()} unlocks</ThemedText>
      </>}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, borderRadius: 20, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  day: { gap: 5, alignItems: 'center', flex: 1 },
  dot: { padding: 2, minWidth: 30, minHeight: 30, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  white: { color: 'white' },
});

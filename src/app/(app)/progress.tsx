import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BarChart, LineChart } from '@/components/charts';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Metric, Widget } from '@/components/widget';
import { Brand, Spacing } from '@/constants/theme';
import { findExercise } from '@/data/exercises';
import { useProfile } from '@/hooks/use-data';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { cleanRepPercent, currentWeek, dailySeries, flexionTrend, lastDays, successCount, weekdayLabels } from '@/stats/summary';
import { DEFAULT_TARGET_FLEXION } from '@/stats/treatment';

const ranges = ['Week', 'Month', 'All'] as const;
const RANGE_DAYS: Record<(typeof ranges)[number], number | null> = { Week: 7, Month: 30, All: null };
const MAX_HISTORY = 15;

export default function ProgressScreen() {
  const theme = useTheme();
  const today = useToday();
  const [range, setRange] = useState<(typeof ranges)[number]>('Month');
  const { sessions, longestStreak, streak, unlocked, points } = useProgress();
  const { data: profile } = useProfile();
  const target = profile?.targetFlexion ?? DEFAULT_TARGET_FLEXION;

  const days = RANGE_DAYS[range];
  const since = days === null ? 0 : lastDays(days, today)[0].getTime();
  const shown = sessions.filter((s) => s.startedAt >= since);
  const trend = flexionTrend(shown, since);
  const bestEver = sessions.length ? Math.round(Math.max(...sessions.map((s) => s.maxFlexion))) : 0;
  const best = trend.length ? Math.max(...trend) : 0;
  const week = currentWeek(today);
  const adherence = dailySeries(sessions, week, successCount);

  const stats = [
    { label: 'Sessions', value: `${shown.length}` },
    { label: 'Best bend', value: `${best}°` },
    { label: 'Clean reps', value: `${cleanRepPercent(shown)}%` },
    { label: 'Longest streak', value: `${longestStreak}` },
  ];

  const milestones = [
    { title: 'First exercise', achieved: sessions.some((s) => s.success), detail: 'Complete any exercise' },
    { title: '90° knee bend', achieved: bestEver >= 90, detail: `Best so far ${bestEver}°` },
    { title: `${target}° knee bend`, achieved: bestEver >= target, detail: 'Your goal' },
    {
      title: '7-day streak',
      achieved: longestStreak >= 7,
      detail: `${Math.min(streak.days, 7)} of 7 days`,
    },
    { title: '100 points', achieved: points >= 100, detail: `${Math.min(points, 100)} of 100` },
  ];

  return (
    <Screen overline="Your recovery" title="Progress">
      <View style={[styles.segmented, { backgroundColor: theme.backgroundSelected }]}>
        {ranges.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="tab"
            accessibilityState={{ selected: r === range }}
            onPress={() => setRange(r)}
            style={[styles.segment, r === range && { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold" themeColor={r === range ? 'text' : 'textSecondary'}>
              {r}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={styles.grid}>
        {stats.map((stat) => (
          <ThemedView key={stat.label} type="backgroundElement" style={styles.stat}>
            <ThemedText style={styles.statValue}>{stat.value}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {stat.label}
            </ThemedText>
          </ThemedView>
        ))}
      </View>

      <Widget
        title="Knee Bend"
        icon={{ ios: 'angle', android: 'straighten', web: 'straighten' }}
        color={Brand.primary}
        meta="best per day">
        <Metric value={`${best}°`} unit={`goal ${target}°`} />
        {trend.length > 1 ? (
          <LineChart data={trend} target={target} color={Brand.primary} height={110} />
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Exercise on two different days to see your trend.
          </ThemedText>
        )}
      </Widget>

      <Widget
        title="Exercises This Week"
        icon={{ ios: 'calendar', android: 'event', web: 'event' }}
        color={Brand.sky}
        meta={`goal ${unlocked.length} / day`}>
        <Metric
          value={`${adherence.reduce((a, b) => a + b, 0)}`}
          unit={`of ${unlocked.length * 7} completed`}
        />
        <BarChart
          data={adherence}
          color={Brand.sky}
          height={60}
          labels={weekdayLabels}
          highlight={(today.getDay() + 6) % 7}
        />
      </Widget>

      <Widget title="Milestones" icon={{ ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }} color={Brand.warning}>
        {milestones.map((m) => (
          <View key={m.title} style={styles.listRow}>
            <View style={[styles.badge, { backgroundColor: m.achieved ? Brand.primary : theme.backgroundSelected }]}>
              <SymbolView
                name={
                  m.achieved
                    ? { ios: 'checkmark', android: 'check', web: 'check' }
                    : { ios: 'lock.fill', android: 'lock', web: 'lock' }
                }
                tintColor={m.achieved ? '#FFFFFF' : theme.textSecondary}
                size={14}
              />
            </View>
            <View style={styles.listText}>
              <ThemedText type="smallBold" themeColor={m.achieved ? 'text' : 'textSecondary'}>
                {m.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {m.detail}
              </ThemedText>
            </View>
          </View>
        ))}
      </Widget>

      <Widget title="Recent Sessions" icon={{ ios: 'clock.fill', android: 'history', web: 'history' }} color={Brand.primary}>
        {shown.length === 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            No sessions in this period yet.
          </ThemedText>
        )}
        {shown.slice(0, MAX_HISTORY).map((session) => (
          <View key={session.id} style={styles.listRow}>
            <ThemedText style={styles.face} accessibilityLabel={session.success ? 'Completed' : 'Not completed'}>
              {session.success ? '😊' : '😢'}
            </ThemedText>
            <View style={styles.listText}>
              <ThemedText type="smallBold">{findExercise(session.exerciseId)?.name ?? session.exerciseId}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {new Date(session.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                {session.reps} reps · max {Math.round(session.maxFlexion)}°
              </ThemedText>
            </View>
            <ThemedText
              type="smallBold"
              style={{ color: session.formPercent >= 85 ? Brand.success : Brand.warning }}>
              {session.formPercent}%
            </ThemedText>
          </View>
        ))}
      </Widget>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  stat: {
    flexGrow: 1,
    flexBasis: '40%',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: 14,
  },
  statValue: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: 800,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  listText: {
    flex: 1,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  face: {
    fontSize: 22,
    lineHeight: 28,
  },
});

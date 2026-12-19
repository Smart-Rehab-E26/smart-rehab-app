import { Medal } from '@/components/game-stats';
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
import { cleanRepPercent, currentWeek, dailySeries, flexionTrend, lastDays, weekdayLabels } from '@/stats/summary';
import { DEFAULT_TARGET_FLEXION } from '@/stats/treatment';

const ranges = ['Week', 'Month', 'All'] as const;
const RANGE_DAYS: Record<(typeof ranges)[number], number | null> = { Week: 7, Month: 30, All: null };
const MAX_HISTORY = 15;

export default function ProgressScreen() {
  const theme = useTheme();
  const today = useToday();
  const [range, setRange] = useState<(typeof ranges)[number]>('Month');
  const { sessions, longestStreak, completedDays, plan, points } = useProgress();
  const { data: profile } = useProfile();
  const target = profile?.targetFlexion ?? DEFAULT_TARGET_FLEXION;

  const days = RANGE_DAYS[range];
  const since = days === null ? 0 : lastDays(days, today)[0].getTime();
  const shown = sessions.filter((s) => s.startedAt >= since);
  const trend = flexionTrend(shown, since);
  const best = trend.length ? Math.max(...trend) : 0;
  const week = currentWeek(today);
  const adherence = dailySeries(sessions, week, (day) => plan.filter((item) => day.some((s) => s.exerciseId === item.id && s.success)).length);

  const stats = [
    { label: 'Sessions', value: `${shown.length}` },
    { label: 'Best bend', value: `${best}°` },
    { label: 'Reps without alerts', value: `${cleanRepPercent(shown)}%` },
    { label: 'Best streak · all time', value: `${longestStreak}` },
  ];

  const milestones = [
    { title: 'First exercise', achieved: sessions.some((s) => s.success), detail: 'Complete any exercise' },
    { title: 'First full day', achieved: completedDays.size >= 1, detail: 'Complete your daily plan' },
    { title: 'Three-day streak', achieved: longestStreak >= 3, detail: `${Math.min(longestStreak, 3)} of 3 days in a row` },
    { title: 'One full week', achieved: longestStreak >= 7, detail: `${Math.min(longestStreak, 7)} of 7 days in a row` },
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
        title="This week’s plan"
        icon={{ ios: 'calendar', android: 'event', web: 'event' }}
        color={theme.text}
        meta={`goal ${plan.length} / day`}>
        <Metric
          value={`${adherence.reduce((a, b) => a + b, 0)}`}
          unit={`of ${plan.length * 7} completed`}
        />
        <BarChart
          data={adherence}
          color={Brand.sky}
          height={60}
          labels={weekdayLabels}
          highlight={(today.getDay() + 6) % 7}
        />
      </Widget>

      <Widget title="Milestones" meta={`${milestones.filter((m) => m.achieved).length} of ${milestones.length} earned`} icon={{ ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }} color={theme.text}>
        {milestones.map((m) => (
          <View key={m.title} style={styles.listRow}>
            <Medal earned={m.achieved} size={42} />
            <View style={styles.listText}>
              <ThemedText type="smallBold" themeColor={m.achieved ? 'text' : 'textSecondary'}>
                {m.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {m.achieved ? 'Earned' : m.detail}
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
            <ThemedText accessibilityLabel={session.success ? 'Completed' : 'Saved'}>{session.success ? '✓' : '·'}</ThemedText>
            <View style={styles.listText}>
              <ThemedText type="smallBold">{findExercise(session.exerciseId)?.name ?? session.exerciseId}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {new Date(session.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                {session.reps} reps · max {Math.round(session.maxFlexion)}°
              </ThemedText>
            </View>
            <ThemedText type="smallBold">{session.points ? `+${session.points} pts` : 'Saved'}</ThemedText>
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
});

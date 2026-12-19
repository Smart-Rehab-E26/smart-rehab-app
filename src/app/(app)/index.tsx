import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { useBrace, useLatestRecord } from '@/ble/brace-context';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { BarChart, LineChart, ProgressBar, Rings } from '@/components/charts';
import { GameStats } from '@/components/game-stats';
import { GradientCard } from '@/components/gradient-card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Metric, Widget, WidgetRow } from '@/components/widget';
import { Brand, Spacing } from '@/constants/theme';
import type { SessionRow } from '@/db/repository';
import { useProfile } from '@/hooks/use-data';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { dayKey } from '@/stats/gamification';
import {
  cleanRepPercent,
  dailySeries,
  flexionChangeThisWeek,
  flexionTrend,
  lastDays,
  painScores,
  totalsFor,
  valgusCount,
  weekdayLabels,
} from '@/stats/summary';
import { DEFAULT_TARGET_FLEXION, formatDate, treatmentProgress } from '@/stats/treatment';

export default function SummaryScreen() {
  const today = useToday();
  const { sessions } = useProgress();
  const todays = sessions.filter((s) => dayKey(s.startedAt) === dayKey(today));
  const hasData = sessions.length > 0;

  return (
    <Screen
      overline={today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      title="Summary">
      <RecoveryHero />
      <GameStats />
      <TodayPlanWidget />
      <DailyGoalsWidget todays={todays} />
      {hasData ? <SensorWidgets sessions={sessions} today={today} /> : <EmptyState />}
      <BraceWidget />
    </Screen>
  );
}

function RecoveryHero() {
  const { data: profile, loading } = useProfile();
  if (loading) return null;
  if (!profile) {
    return (
      <GradientCard>
        <Text style={styles.heroTitle}>Welcome to Smart Rehab</Text>
        <Text style={styles.heroBody}>Set up your rehab profile to track your recovery week by week.</Text>
        <Button title="Set up profile" variant="secondary" onPress={() => router.push('/profile/edit')} />
      </GradientCard>
    );
  }
  const progress = treatmentProgress(profile);
  return (
    <GradientCard>
      <View style={styles.heroRow}>
        <View style={styles.heroText}>
          <Text style={styles.heroOverline}>{profile.condition.toUpperCase()}</Text>
          {progress && (
            <Text style={styles.heroTitle}>
              Week {progress.week}
              <Text style={styles.heroTitleSoft}> of {progress.totalWeeks}</Text>
            </Text>
          )}
          <Text style={styles.heroBody}>
            {progress?.phase === 'finished'
              ? 'Treatment complete. Well done!'
              : progress?.phase === 'upcoming'
                ? 'Your treatment has not started yet.'
                : `${progress?.daysLeft ?? 0} days to go.`}
          </Text>
        </View>
        {progress && (
          <View style={styles.heroRing}>
            <Rings rings={[{ progress: progress.fraction, color: '#FFFFFF' }]} size={92} />
            <View style={styles.heroRingLabel}>
              <Text style={styles.heroScore}>{Math.round(progress.fraction * 100)}%</Text>
              <Text style={styles.heroScoreUnit}>done</Text>
            </View>
          </View>
        )}
      </View>
      {progress && (
        <View style={styles.heroTrack}>
          <View style={[styles.heroFill, { width: `${progress.fraction * 100}%` }]} />
        </View>
      )}
      <View style={styles.heroFooter}>
        <SymbolView name={{ ios: 'calendar', android: 'event', web: 'event' }} tintColor="#FFFFFF" size={14} />
        <Text style={styles.heroBody}>
          {formatDate(profile.treatmentStart)} – {formatDate(profile.treatmentEnd)}
        </Text>
      </View>
    </GradientCard>
  );
}

function TodayPlanWidget() {
  const theme = useTheme();
  const { unlocked, doneToday } = useProgress();
  const done = unlocked.filter((e) => doneToday.has(e.id)).length;
  return (
    <Widget
      title="Today's Plan"
      icon={{ ios: 'list.bullet.clipboard.fill', android: 'assignment', web: 'assignment' }}
      color={Brand.primary}
      meta={`${done} of ${unlocked.length} done`}>
      {unlocked.map((exercise) => {
        const isDone = doneToday.has(exercise.id);
        return (
          <View key={exercise.id} style={styles.planRow}>
            <View
              style={[
                styles.check,
                isDone ? { backgroundColor: Brand.primary, borderColor: Brand.primary } : { borderColor: theme.backgroundSelected },
              ]}>
              {isDone && <Text style={styles.checkMark}>✓</Text>}
            </View>
            <ThemedText
              type="small"
              themeColor={isDone ? 'textSecondary' : 'text'}
              style={[styles.planName, isDone && styles.strike]}>
              {exercise.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {exercise.sets} × {exercise.reps}
            </ThemedText>
          </View>
        );
      })}
    </Widget>
  );
}

function DailyGoalsWidget({ todays }: { todays: SessionRow[] }) {
  const { unlocked } = useProgress();
  const totals = totalsFor(todays);
  const items = [
    {
      label: 'Exercises',
      value: totals.exercisesDone,
      goal: unlocked.length,
      unit: '',
      color: Brand.primary,
    },
    {
      label: 'Reps',
      value: totals.reps,
      goal: unlocked.reduce((sum, e) => sum + e.sets * e.reps, 0),
      unit: '',
      color: Brand.sky,
    },
    {
      label: 'Minutes',
      value: totals.minutes,
      goal: unlocked.reduce((sum, e) => sum + e.durationMin, 0),
      unit: 'min',
      color: Brand.ice,
    },
  ];
  return (
    <Widget title="Daily Goals" icon={{ ios: 'target', android: 'track_changes', web: 'track_changes' }} color={Brand.primary}>
      <View style={styles.activity}>
        <Rings rings={items.map((i) => ({ progress: i.goal ? i.value / i.goal : 0, color: i.color }))} />
        <View style={styles.legend}>
          {items.map((item) => (
            <View key={item.label}>
              <ThemedText type="small" themeColor="textSecondary">
                {item.label}
              </ThemedText>
              <ThemedText style={[styles.legendValue, { color: item.color }]}>
                {item.value}/{item.goal}
                <ThemedText style={[styles.legendUnit, { color: item.color }]}> {item.unit}</ThemedText>
              </ThemedText>
            </View>
          ))}
        </View>
      </View>
    </Widget>
  );
}

function SensorWidgets({ sessions, today }: { sessions: SessionRow[]; today: Date }) {
  const { data: profile } = useProfile();
  const target = profile?.targetFlexion ?? DEFAULT_TARGET_FLEXION;
  const week = lastDays(7, today);
  const weekLabels = week.map((d) => weekdayLabels[(d.getDay() + 6) % 7]);
  const since = lastDays(14, today)[0].getTime();
  const trend = flexionTrend(sessions, since);
  const best = trend.length ? Math.max(...trend) : 0;
  const change = flexionChangeThisWeek(sessions, today);
  const weekSessions = sessions.filter((s) => s.startedAt >= week[0].getTime());
  const form = dailySeries(sessions, week, cleanRepPercent);
  const valgus = dailySeries(sessions, week, valgusCount);
  const pain = painScores(sessions, 7);
  const last = sessions[0];
  const peakQuad = Math.max(...sessions.map((s) => s.emgQuadPeak), 1);
  const peakHam = Math.max(...sessions.map((s) => s.emgHamPeak), 1);

  return (
    <>
      <Widget
        title="Range of Motion"
        icon={{ ios: 'angle', android: 'straighten', web: 'straighten' }}
        color={Brand.primary}
        meta="14 days">
        <View style={styles.spread}>
          <Metric value={`${best}°`} unit={`/ ${target}° bend`} />
          {change !== null && (
            <ThemedText type="smallBold" style={{ color: change >= 0 ? Brand.success : Brand.warning }}>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change)}° this week
            </ThemedText>
          )}
        </View>
        {trend.length > 1 && <LineChart data={trend} target={target} color={Brand.primary} height={90} />}
        <ThemedText type="small" themeColor="textSecondary">
          Best knee bend per day · dashed line is your goal
        </ThemedText>
      </Widget>

      <WidgetRow>
        <Widget title="Form" icon={{ ios: 'checkmark.seal.fill', android: 'verified', web: 'verified' }} color={Brand.sky}>
          <Metric value={`${cleanRepPercent(weekSessions)}%`} unit="clean" />
          <BarChart data={form} color={Brand.sky} height={44} labels={weekLabels} />
        </Widget>
        <Widget
          title="Alignment"
          icon={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
          color={Brand.warning}>
          <Metric value={`${valgus[valgus.length - 1]}`} unit="valgus today" />
          <BarChart data={valgus} color={Brand.warning} height={44} labels={weekLabels} />
        </Widget>
      </WidgetRow>

      <WidgetRow>
        <Widget
          title="Muscle Activation"
          icon={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }}
          color={Brand.primary}
          meta="last session">
          <MuscleRow label="Quadriceps" value={last.emgQuadPeak / peakQuad} color={Brand.primary} />
          <MuscleRow label="Hamstrings" value={last.emgHamPeak / peakHam} color={Brand.sky} />
        </Widget>
        {pain.length > 0 && (
          <Widget title="Pain" icon={{ ios: 'bandage.fill', android: 'healing', web: 'healing' }} color={Brand.deep}>
            <Metric value={`${pain[pain.length - 1]}`} unit="/ 10" />
            {pain.length > 1 && <LineChart data={pain} color={Brand.deep} height={44} />}
          </Widget>
        )}
      </WidgetRow>
    </>
  );
}

function EmptyState() {
  return (
    <Widget title="Your data" icon={{ ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' }} color={Brand.primary}>
      <ThemedText type="small" themeColor="textSecondary">
        Knee bend, form, alignment and muscle activation appear here after your first exercise with the brace.
      </ThemedText>
      <Button title="Go to exercises" onPress={() => router.push('/exercises')} />
    </Widget>
  );
}

function MuscleRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.gapSmall}>
      <View style={styles.spread}>
        <ThemedText type="small">{label}</ThemedText>
        <ThemedText type="smallBold">{Math.round(value * 100)}%</ThemedText>
      </View>
      <ProgressBar value={value} color={color} />
      <ThemedText type="small" themeColor="textSecondary">
        of your best
      </ThemedText>
    </View>
  );
}

function BraceWidget() {
  const brace = useBrace();
  const connected = brace.status === 'connected';
  const reading = useLatestRecord(100);
  return (
    <Widget
      title="Smart Brace"
      icon={{ ios: 'dot.radiowaves.left.and.right', android: 'sensors', web: 'sensors' }}
      color={Brand.primary}
      meta={brace.brace?.name ?? 'Not connected'}>
      <View style={styles.spread}>
        {connected && reading ? (
          <Metric value={`${Math.round(reading.potAngle)}°`} unit="knee angle" />
        ) : (
          <BraceStatusDot />
        )}
        {connected && (reading?.flags.pressure1Alert || reading?.flags.pressure2Alert) && (
          <ThemedText type="smallBold" style={{ color: Brand.warning }}>
            ⚠ Knee caving in
          </ThemedText>
        )}
      </View>
      {!connected && <Button title="Connect brace" onPress={() => router.push('/profile/brace')} />}
    </Widget>
  );
}

const styles = StyleSheet.create({
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  heroText: {
    flex: 1,
    gap: Spacing.one,
  },
  heroOverline: {
    color: '#FFFFFFB3',
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 0.5,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 26,
    lineHeight: 32,
    fontWeight: 800,
  },
  heroTitleSoft: {
    color: '#FFFFFFB3',
    fontWeight: 600,
  },
  heroBody: {
    color: '#FFFFFFE6',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  heroRing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRingLabel: {
    position: 'absolute',
    alignItems: 'center',
  },
  heroScore: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 800,
  },
  heroScoreUnit: {
    color: '#FFFFFFB3',
    fontSize: 11,
    fontWeight: 600,
  },
  heroTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF40',
    overflow: 'hidden',
  },
  heroFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    paddingVertical: 2,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 800,
  },
  planName: {
    flex: 1,
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  activity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  legend: {
    gap: Spacing.one,
  },
  legendValue: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: 700,
  },
  legendUnit: {
    fontSize: 14,
    fontWeight: 600,
  },
  gapSmall: {
    gap: Spacing.one,
  },
});

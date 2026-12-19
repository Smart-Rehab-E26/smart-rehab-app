import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBrace, useLatestRecord } from '@/ble/brace-context';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { BarChart, LineChart, ProgressBar } from '@/components/charts';
import { GameStats, Medal } from '@/components/game-stats';
import { MovementGuide } from '@/components/movement/guide';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Metric, Widget } from '@/components/widget';
import { Brand } from '@/constants/theme';
import type { SessionRow } from '@/db/repository';
import { useProfile } from '@/hooks/use-data';
import { useProgress } from '@/hooks/use-progress';
import { useToday } from '@/hooks/use-today';
import { dayKey } from '@/stats/gamification';
import {
  dailySeries, flexionChangeThisWeek, flexionTrend, lastDays, painScores, totalsFor, valgusCount, weekdayLabels,
} from '@/stats/summary';
import { DEFAULT_TARGET_FLEXION, treatmentProgress } from '@/stats/treatment';

export default function SummaryScreen() {
  const today = useToday();
  const { sessions, plan, doneToday, demo, loading } = useProgress();
  const { data: profile } = useProfile();
  const recovery = profile && treatmentProgress(profile, today);
  const next = plan.find((item) => !doneToday.has(item.id));
  const finished = plan.filter((item) => doneToday.has(item.id)).length;
  const totals = totalsFor(sessions.filter((s) => dayKey(s.startedAt) === dayKey(today)));
  const date = today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <Screen title="Today" overline={[date, demo && 'Demo', recovery && `Week ${recovery.week} of ${recovery.totalWeeks}`].filter(Boolean).join(' · ')}>
      {!loading && next && (
        <MovementGuide key={next.id} exercise={next} title={'Next · ' + next.name} />
      )}
      {!loading && !next && (
        <View style={styles.achievement}>
          <Medal earned size={76} />
          <View style={styles.flex}>
            <ThemedText style={styles.celebrate}>Daily plan complete</ThemedText>
            <Pressable hitSlop={8} accessibilityRole="button" onPress={() => router.push('/movements')}>
              <ThemedText type="smallBold" style={styles.link}>Preview movements</ThemedText>
            </Pressable>
          </View>
        </View>
      )}
      <ThemedView type="backgroundElement" style={styles.plan}>
        <View style={styles.spread}>
          <ThemedText style={styles.title}>Today’s plan</ThemedText>
          <ThemedText type="smallBold" themeColor="textSecondary">{finished} of {plan.length} done</ThemedText>
        </View>
        {plan.map((item) => (
          <Pressable accessibilityRole="button" key={item.id} style={styles.row}
            onPress={() => router.push({ pathname: '/exercises/[exerciseId]', params: { exerciseId: item.id } })}>
            <View style={[styles.check, doneToday.has(item.id) && styles.done]}>
              {doneToday.has(item.id) && <ThemedText type="smallBold" style={styles.white}>✓</ThemedText>}
            </View>
            <ThemedText type="smallBold" style={styles.flex}>{item.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{item.sets} × {item.reps} reps</ThemedText>
          </Pressable>
        ))}
        {next ? <Button title={`Open ${next.name.toLowerCase()}`} onPress={() => router.push({ pathname: '/exercises/[exerciseId]', params: { exerciseId: next.id } })} />
          : <Button title="View progress" onPress={() => router.push('/progress')} />}
      </ThemedView>
      <GameStats />
      {!profile && <Button title="Set up rehab profile" variant="secondary" onPress={() => router.push('/profile/edit')} />}
      {sessions.length > 0 && <>
        <ThemedText style={styles.title}>Session data</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{totals.reps} reps · {totals.minutes} minutes today</ThemedText>
        <SensorWidgets sessions={sessions} today={today} />
      </>}
      <BraceWidget />
    </Screen>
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
          {trend.length > 1 ? 'Daily best bend · dashed line shows your goal' : 'Best recorded knee bend'}
        </ThemedText>
      </Widget>

      <Widget
          title="Alignment"
          icon={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
          color={Brand.warning}>
          <Metric value={`${valgus[valgus.length - 1]}`} unit="sideways knee alerts today" />
          <BarChart data={valgus} color={Brand.warning} height={44} labels={weekLabels} />
        </Widget>

      <>
        <Widget
          title="Muscle activity"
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
      </>
    </>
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
            Alignment alert
          </ThemedText>
        )}
      </View>
      {!connected && <Button title="Connect brace" onPress={() => router.push('/profile/brace')} />}
    </Widget>
  );
}

const styles = StyleSheet.create({
  achievement: { backgroundColor: '#102547', padding: 22, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 18 },
  celebrate: { color: '#FFF', fontSize: 24, fontWeight: '700', lineHeight: 30 },
  link: { color: '#AEF0D8', paddingTop: 10, paddingBottom: 4 },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  plan: { borderRadius: 20, padding: 18, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#93A7C2', alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: '#15785F', borderColor: '#15785F' },
  white: { color: 'white', lineHeight: 16 },
  flex: { flex: 1 },
  gapSmall: { gap: 4 },
});

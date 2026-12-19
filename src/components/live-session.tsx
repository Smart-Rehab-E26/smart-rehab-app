import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBrace } from '@/ble/brace-context';
import type { DataRecord } from '@/ble/protocol';
import { AngleReadout } from '@/components/angle-readout';
import { RepFeedback } from '@/components/rep-feedback';
import { VoiceToggle } from '@/components/voice-toggle';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { LineChart, ProgressBar } from '@/components/charts';
import { MovementGuide } from '@/components/movement/guide';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import type { Exercise } from '@/data/exercises';
import { SessionRecorder } from '@/db/recorder';
import { useUser } from '@/hooks/use-user';
import type { AttemptResult } from '@/stats/gamification';
import { setProgress, spokenCount } from '@/stats/rep-feedback';
import { emptyStats, type RepSummary, type SessionStats } from '@/stats/session-tracker';

const UI_INTERVAL_MS = 1000 / 40;
const HISTORY_LENGTH = 90;
const ALERT_VISIBLE_MS = 2500;
const RAW_MAX = 4095;

type Alert = { kind: 'valgus' | 'angle'; until: number };

export type FinishedAttempt = { sessionId: string; stats: SessionStats; result: AttemptResult };

/** Records one attempt while showing live knee data. Saves automatically if the screen is left. */
export function LiveSession({ exercise, onFinished, voice, onVoiceChange }: {
  exercise: Exercise;
  onFinished: (a: FinishedAttempt) => void;
  voice: boolean;
  onVoiceChange: (enabled: boolean) => void;
}) {
  const [details, setDetails] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const db = useSQLiteContext();
  const userId = useUser().id;
  const { subscribe, status, brace } = useBrace();
  const recorder = useRef<SessionRecorder | null>(null);
  const finishing = useRef(false);
  const [view, setView] = useState({
    stats: emptyStats(),
    lastRep: null as RepSummary | null,
    returning: false,
    record: null as DataRecord | null,
    history: [] as number[],
    alert: null as Alert | null,
  });

  useEffect(() => {
    const rec = new SessionRecorder(db, Crypto.randomUUID(), userId, exercise);
    recorder.current = rec;
    let latest: DataRecord | null = null;
    let history: number[] = [];
    let alert: Alert | null = null;
    let seen = { valgus: 0, angle: 0 };
    let dirty = false;
    let chartHistory: number[] = [];
    let lastChartUpdate = 0;

    void rec.start().catch((error) => console.warn('Could not start recording', error));
    const unsubscribe = subscribe((records) => {
      if (finishing.current || rec.stats.reps >= exercise.sets * exercise.reps) return;
      rec.push(records);
      latest = records[records.length - 1];
      history = [...history, ...records.map((r) => r.potAngle)].slice(-HISTORY_LENGTH);
      dirty = true;
    }, exercise);

    const timer = setInterval(() => {
      if (!dirty && !(alert && alert.until < Date.now())) return;
      dirty = false;
      const stats = rec.stats;
      if (stats.valgusEvents > seen.valgus || stats.angleLimitEvents > seen.angle) {
        alert = { kind: stats.valgusEvents > seen.valgus ? 'valgus' : 'angle', until: Date.now() + ALERT_VISIBLE_MS };
        seen = { valgus: stats.valgusEvents, angle: stats.angleLimitEvents };
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      }
      if (alert && alert.until < Date.now()) alert = null;
      // Keep the full signal for storage. Redraw the secondary chart at most 5 times per second.
      const now = Date.now();
      if (now - lastChartUpdate >= 200) {
        chartHistory = history;
        lastChartUpdate = now;
      }
      setView({
        stats, record: latest, history: chartHistory, alert,
        lastRep: rec.tracker.lastRep, returning: rec.tracker.returning,
      });
    }, UI_INTERVAL_MS);

    return () => {
      unsubscribe();
      clearInterval(timer);
      // Leaving the screen mid-exercise still saves what was done.
      if (!finishing.current) void rec.finish().catch((e) => console.warn('Could not save session', e));
    };
  }, [db, userId, exercise, subscribe]);

  const stop = useCallback(async () => {
    const rec = recorder.current;
    if (!rec || finishing.current) return;
    finishing.current = true;
    try {
      const { stats, result } = await rec.finish();
      Haptics.notificationAsync(
        result.success ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      ).catch(() => undefined);
      onFinished({ sessionId: rec.id, stats, result });
    } catch (e) {
      finishing.current = false;
      console.warn('Could not save session', e);
    }
  }, [onFinished]);

  const { stats, record, history, alert } = view;
  const targetReps = exercise.sets * exercise.reps;
  const lastCount = useRef(0);

  useEffect(() => {
    if (stats.reps <= lastCount.current) return;
    lastCount.current = stats.reps;
    if (!alert && stats.reps < targetReps) void Haptics.selectionAsync().catch(() => undefined);
    if (voice) {
      Speech.speak(spokenCount(exercise, stats.reps), {
        language: 'en-US',
        onError: () => { setVoiceError(true); onVoiceChange(false); },
      });
    }
  }, [stats.reps, exercise, voice, alert, targetReps, onVoiceChange]);

  useEffect(() => () => {
    if (voice && lastCount.current < targetReps) void Speech.stop().catch(() => undefined);
  }, [voice, targetReps]);
  useEffect(() => {
    if (stats.reps >= targetReps) void stop();
  }, [stats.reps, targetReps, stop]);

  const connected = status === 'connected';
  const angle = connected && record && Number.isFinite(record.potAngle) ? record.potAngle : null;
  const { set, count } = setProgress(exercise, stats.reps);
  const bending = exercise.goal === 'flexion';
  const source = brace?.name ?? 'Smart brace';

  return (
    <View style={styles.container}>
      {connected ? (
        <MovementGuide
          exercise={exercise}
          reading={angle ?? undefined}
          returning={view.returning}
          source={bending ? `${source} · Target ${exercise.targetAngle}°` : `Movement guide · ${source}`}
          warning={alert ? (alert.kind === 'valgus' ? 'Knee moving inward' : 'Angle limit reached') : undefined}
        />
      ) : (
        <ThemedView type="backgroundElement" style={styles.card}>
          <BraceStatusDot />
          <ThemedText>Recording resumes when the brace reconnects.</ThemedText>
        </ThemedView>
      )}
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.metrics}>
          <View style={styles.column}>
            <ThemedText type="small" themeColor="textSecondary">Knee angle</ThemedText>
            {angle === null ? <ThemedText style={styles.angle}>–</ThemedText> : <AngleReadout degrees={angle} />}
          </View>
          <View style={styles.divider} />
          <View style={styles.column}>
            <ThemedText type="small" themeColor="textSecondary">Total reps</ThemedText>
            <ThemedText style={styles.angle} accessibilityLabel={`${stats.reps} of ${targetReps} reps`}>
              {stats.reps}<ThemedText themeColor="textSecondary" style={styles.repsTarget}> / {targetReps}</ThemedText>
            </ThemedText>
          </View>
        </View>
        <View style={styles.spread}>
          <ThemedText type="smallBold">Set {set} of {exercise.sets}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{count} of {exercise.reps} reps</ThemedText>
        </View>
        <View style={styles.segments} accessible accessibilityLabel={`${count} reps in set ${set}`}>
          {Array.from({ length: exercise.reps }, (_, i) => (
            <ThemedView key={i} type="backgroundSelected" style={[styles.tick, i < count && styles.filled]} />
          ))}
        </View>
        <RepFeedback exercise={exercise} rep={view.lastRep} alerting={!!alert} />
      </ThemedView>
      <View style={styles.controls}>
        <VoiceToggle enabled={voice} onChange={(enabled) => { setVoiceError(false); onVoiceChange(enabled); }} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: details }}
          style={styles.toggle} onPress={() => setDetails(!details)}>
          <ThemedText type="smallBold" themeColor="textSecondary">{details ? 'Hide details' : 'Sensor details'}</ThemedText>
        </Pressable>
      </View>
      {voiceError && <ThemedText type="small">Voice unavailable on this device.</ThemedText>}
      <Button title="Finish exercise" onPress={() => void stop()} />
      {details && <>
        <ThemedView type="backgroundElement" style={styles.card}>
          {history.length > 1 && (
            <LineChart
              data={history}
              target={exercise.goal === 'flexion' ? exercise.targetAngle : undefined}
              color={Brand.primary}
              height={110}
            />
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {exercise.goal === 'flexion'
              ? `Best bend ${Math.round(stats.maxFlexion)}° · goal ${exercise.targetAngle}° (dashed line)`
              : `Keep the knee straight · most bend ${Math.round(stats.maxFlexion)}°`}
          </ThemedText>
        </ThemedView>

        {record && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <Bar label="Quadriceps" value={record.emgQuad / RAW_MAX} color={Brand.primary} />
            <Bar label="Hamstrings" value={record.emgHam / RAW_MAX} color={Brand.sky} />
            <Bar
              label="Inner knee pressure"
              value={record.pressure1 / RAW_MAX}
              color={record.flags.pressure1Alert ? Brand.warning : Brand.ice}
            />
            <Bar
              label="Outer knee pressure"
              value={record.pressure2 / RAW_MAX}
              color={record.flags.pressure2Alert ? Brand.warning : Brand.ice}
            />
          </ThemedView>
        )}
      </>}
    </View>
  );
}

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.bar}>
      <View style={styles.spread}>
        <ThemedText type="small">{label}</ThemedText>
        <ThemedText type="smallBold">{Math.round(value * 100)}%</ThemedText>
      </View>
      <ProgressBar value={value} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  card: { borderRadius: 22, gap: 10, padding: 16 },
  metrics: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  column: { flex: 1, alignItems: 'center' },
  divider: { width: StyleSheet.hairlineWidth, height: 54, backgroundColor: '#93A7C2' },
  spread: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', paddingHorizontal: 6 },
  toggle: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 5 },
  angle: { fontSize: 44, fontVariant: ['tabular-nums'], fontWeight: '800', lineHeight: 56 },
  repsTarget: { fontSize: 20, fontWeight: '600' },
  segments: { flexDirection: 'row', gap: 4, marginBottom: 3 },
  tick: { flex: 1, borderRadius: 4, height: 7 },
  filled: { backgroundColor: '#18AB80' },
  bar: { gap: Spacing.one },
});

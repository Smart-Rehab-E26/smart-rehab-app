import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrace } from '@/ble/brace-context';
import type { DataRecord } from '@/ble/protocol';
import { BraceStatusDot } from '@/components/brace-status';
import { Button } from '@/components/button';
import { LineChart, ProgressBar } from '@/components/charts';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import type { Exercise } from '@/data/exercises';
import { SessionRecorder } from '@/db/recorder';
import { useUser } from '@/hooks/use-user';
import type { AttemptResult } from '@/stats/gamification';
import { emptyStats, type SessionStats } from '@/stats/session-tracker';

const UI_INTERVAL_MS = 40;
const HISTORY_LENGTH = 90;
const ALERT_VISIBLE_MS = 2500;
const RAW_MAX = 4095;

type Alert = { kind: 'valgus' | 'angle'; until: number };

export type FinishedAttempt = { sessionId: string; stats: SessionStats; result: AttemptResult };

/** Records one attempt while showing live knee data. Saves automatically if the screen is left. */
export function LiveSession({ exercise, onFinished }: { exercise: Exercise; onFinished: (a: FinishedAttempt) => void }) {
  const db = useSQLiteContext();
  const userId = useUser().id;
  const { subscribe, status } = useBrace();
  const recorder = useRef<SessionRecorder | null>(null);
  const finishing = useRef(false);
  const [view, setView] = useState({
    stats: emptyStats(),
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

    void rec.start();
    const unsubscribe = subscribe((records) => {
      rec.push(records);
      latest = records[records.length - 1];
      history = [...history, ...records.map((r) => r.potAngle)].slice(-HISTORY_LENGTH);
      dirty = true;
    });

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
      setView({ stats, record: latest, history, alert });
    }, UI_INTERVAL_MS);

    return () => {
      unsubscribe();
      clearInterval(timer);
      // Leaving the screen mid-exercise still saves what was done.
      if (!finishing.current) void rec.finish().catch((e) => console.warn('Could not save session', e));
    };
  }, [db, userId, exercise, subscribe]);

  async function stop() {
    const rec = recorder.current;
    if (!rec || finishing.current) return;
    finishing.current = true;
    try {
      const { stats, result } = await rec.finish();
      Haptics.notificationAsync(
        result.success ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
      ).catch(() => undefined);
      onFinished({ sessionId: rec.id, stats, result });
    } catch (e) {
      finishing.current = false;
      console.warn('Could not save session', e);
    }
  }

  const { stats, record, history, alert } = view;
  const targetReps = exercise.sets * exercise.reps;
  const angle = record ? Math.round(record.potAngle) : null;
  const connected = status === 'connected';

  return (
    <View style={styles.container}>
      {!connected && (
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">Brace not connected</ThemedText>
          <BraceStatusDot />
          <ThemedText type="small" themeColor="textSecondary">
            Your progress so far is saved. Recording continues when the brace reconnects.
          </ThemedText>
        </ThemedView>
      )}

      {alert && (
        <View accessibilityRole="alert" style={[styles.alert, { backgroundColor: Brand.warning }]}>
          <ThemedText style={styles.alertText}>
            {alert.kind === 'valgus' ? '⚠ Knee caving in – keep it over your toes' : '⚠ Too far – ease off the knee'}
          </ThemedText>
        </View>
      )}

      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.spread}>
          <View>
            <ThemedText type="small" themeColor="textSecondary">
              Knee angle
            </ThemedText>
            <ThemedText
              style={styles.angle}
              accessibilityLabel={angle === null ? 'Waiting for brace data' : `Knee angle ${angle} degrees`}>
              {angle === null ? '–' : `${angle}°`}
            </ThemedText>
          </View>
          <View style={styles.reps}>
            <ThemedText type="small" themeColor="textSecondary">
              Reps
            </ThemedText>
            <ThemedText style={styles.angle} accessibilityLabel={`${stats.reps} of ${targetReps} reps`}>
              {stats.reps}
              <ThemedText style={styles.repsTarget}>/{targetReps}</ThemedText>
            </ThemedText>
          </View>
        </View>
        <ProgressBar value={Math.min(stats.reps / targetReps, 1)} color={Brand.success} />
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

      <Button title="Finish exercise" onPress={() => void stop()} />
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
  container: {
    gap: Spacing.three,
  },
  card: {
    borderRadius: 14,
    gap: Spacing.two,
    padding: Spacing.three,
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  angle: {
    fontSize: 48,
    fontWeight: '800',
    lineHeight: 56,
  },
  reps: {
    alignItems: 'flex-end',
  },
  repsTarget: {
    fontSize: 22,
    fontWeight: '600',
  },
  bar: {
    gap: Spacing.one,
  },
  alert: {
    borderRadius: 14,
    padding: Spacing.three,
  },
  alertText: {
    color: '#000000',
    fontSize: 18,
    fontWeight: '800',
  },
});

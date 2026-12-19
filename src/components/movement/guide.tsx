import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useId, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Brand } from '@/constants/theme';
import type { Exercise } from '@/data/exercises';

import { Athlete } from './athlete';
import { Landscape } from './landscape';
import { repProgress } from './pose';

const cues: Record<string, [string, string]> = {
  'heel-slides': ['Slide heel in', 'Slide heel out'],
  'quad-sets': ['Tighten thigh', 'Relax thigh'],
  'straight-leg-raise': ['Lift leg', 'Lower leg'],
  'seated-knee-bends': ['Slide foot back', 'Slide foot forward'],
  'mini-squats': ['Bend knees', 'Stand tall'],
  'single-leg-stand': ['Lift foot', 'Lower foot'],
};

type Props = { exercise: Exercise; reading?: number; source?: string; title?: string; warning?: string; returning?: boolean };

export function PoseThumbnail({ exercise }: { exercise: Exercise }) {
  const horizontal = ['heel-slides', 'quad-sets', 'straight-leg-raise'].includes(exercise.id);
  return (
    <View style={styles.thumb}>
      <Svg width={66} height={44} viewBox={horizontal ? '0 57 360 172' : '36 0 288 206'}>
        <Athlete exercise={exercise} progress={0.96} />
      </Svg>
    </View>
  );
}

export function MovementGuide({ exercise, reading, source, title, warning, returning }: Props) {
  const glass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  const id = 'sky' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const [paused, setPaused] = useState(true);
  const [phase, setPhase] = useState(0.35);
  const measured = reading !== undefined && Number.isFinite(reading) && exercise.goal === 'flexion';
  const playing = !paused && !measured;

  useEffect(() => {
    let active = true;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setPaused);
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setPaused(value);
    });
    return () => { active = false; sub.remove(); };
  }, []);

  useFocusEffect(useCallback(() => {
    if (!playing) return;
    let frame: number;
    let last = 0;
    function advance(now: number) {
      if (last && now > last) {
        const elapsed = Math.min(100, now - last);
        setPhase((previous) => (previous + elapsed / 5400) % 1);
      }
      last = now;
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [playing]));

  const progress = repProgress(phase);
  const secondHalf = measured ? returning : phase >= 0.5;
  const cue = cues[exercise.id]?.[secondHalf ? 1 : 0] ?? exercise.name;
  return (
    <View style={styles.frame}>
      <View style={styles.scene} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <>
            <Svg width={width} height={width * 210 / 360} viewBox="0 0 360 210">
              <Landscape id={id} />
            </Svg>
            <Svg width={width} height={width * 210 / 360} viewBox="0 0 360 210" style={StyleSheet.absoluteFill}>
              <Athlete exercise={exercise} progress={progress} reading={measured ? reading : undefined} />
            </Svg>
          </>
        )}
      </View>
      <View style={[styles.controls, !!warning && styles.warning]}>
        <View style={styles.labels}>
          <Text style={[styles.label, !!warning && styles.dark]}>{source ?? title ?? 'Movement guide'}</Text>
          <Text accessibilityLiveRegion={warning ? 'polite' : 'none'} style={[styles.cue, !!warning && styles.dark]}>
            {warning ?? cue}
          </Text>
        </View>
        {!measured && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? 'Play movement' : 'Pause movement'}
            onPress={() => setPaused(!paused)}
            style={[styles.control, glass && styles.glass]}>
            {glass && (
              <GlassView isInteractive glassEffectStyle="regular" tintColor="#BAF6DC"
                colorScheme="light" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glass]} />
            )}
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d={paused ? 'M6 3 L21 12 L6 21Z' : 'M5 4 H10 V20 H5Z M14 4 H19 V20 H14Z'} fill="#102547" />
            </Svg>
          </Pressable>
        )}
      </View>
      {!measured && <View style={[styles.timeline, { width: `${phase * 100}%` }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#102547' },
  scene: { width: '100%', aspectRatio: 360 / 210, backgroundColor: '#AAD3FF' },
  controls: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 12, gap: 12 },
  labels: { flex: 1, gap: 2 },
  thumb: { backgroundColor: '#D6EBFC', borderRadius: 10, overflow: 'hidden' },
  warning: { backgroundColor: '#FFD794' },
  dark: { color: '#362008' },
  label: { fontSize: 14, fontWeight: '600', color: Brand.ice },
  cue: { fontSize: 19, fontWeight: '700', color: '#FFF' },
  glass: { backgroundColor: 'transparent', borderRadius: 22 },
  control: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#BAF6DC' },
  timeline: { backgroundColor: '#5BF6CE', height: 3 },
});

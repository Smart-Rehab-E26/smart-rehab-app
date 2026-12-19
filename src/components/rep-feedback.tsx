import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import type { Exercise } from '@/data/exercises';
import { repFeedback } from '@/stats/rep-feedback';
import type { RepSummary } from '@/stats/session-tracker';

export function RepFeedback({ exercise, rep, alerting }: { exercise: Exercise; rep: RepSummary | null; alerting: boolean }) {
  const feedback = rep && repFeedback(exercise, rep);
  const caution = alerting || feedback?.caution;
  const boundary = rep && rep.number % exercise.reps === 0;
  const label = alerting ? 'Brace alert · Check your movement' : !rep ? 'Complete a rep to see feedback' :
    (boundary ? `Set ${rep.number / exercise.reps} done` : `Rep ${rep.number}`) + ' · ' + feedback?.text;
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={label}
      style={[styles.strip, caution ? styles.caution : !rep ? styles.waiting : styles.clean]}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d={!rep && !alerting ? 'M2 12H7L10 5L14 19L17 12H22' : caution ? 'M12 3L22 20H2Z M12 9V13 M12 16V16.3' : 'M4 12L9 17L20 6'}
          fill="none" stroke={caution ? '#86450B' : !rep ? '#21528D' : '#126146'} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <ThemedText type="smallBold" style={[styles.text, { color: caution ? '#753A08' : !rep ? '#214978' : '#10503E' }]}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, minHeight: 46, paddingVertical: 8, borderRadius: 13 },
  text: { flex: 1 },
  clean: { backgroundColor: '#D5F6E9' },
  waiting: { backgroundColor: '#E4EFFD' },
  caution: { backgroundColor: '#FFEDD3' },
});

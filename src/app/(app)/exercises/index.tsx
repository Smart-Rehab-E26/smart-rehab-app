import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PoseThumbnail } from '@/components/movement/guide';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand } from '@/constants/theme';
import { exerciseCategories, exercises, type Exercise } from '@/data/exercises';
import { useProgress } from '@/hooks/use-progress';
import { useTheme } from '@/hooks/use-theme';

export default function ExercisesScreen() {
  const theme = useTheme();
  const [category, setCategory] = useState<(typeof exerciseCategories)[number]>('All');
  const { points, doneToday, plan, unlocked } = useProgress();
  const library = exercises.filter((e) => !plan.includes(e));
  const matches = (item: Exercise) => category === 'All' || item.category === category;
  const groups = [
    { title: 'Today’s plan', items: plan.filter(matches) },
    { title: 'More exercises', items: library.filter(matches) },
  ];
  return (
    <Screen title="Exercises">
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary">{points} points</ThemedText>
        <Pressable hitSlop={8} accessibilityRole="button" onPress={() => router.push('/movements')}>
          <ThemedText type="smallBold" style={{ color: theme.background === '#060B14' ? Brand.ice : Brand.primary }}>Preview movements</ThemedText>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {exerciseCategories.map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityState={{ selected: c === category }}
            onPress={() => setCategory(c)} style={[styles.chip, { backgroundColor: c === category ? Brand.primary : theme.backgroundElement }]}>
            <ThemedText type="smallBold" style={c === category && styles.white}>{c}</ThemedText>
          </Pressable>
        ))}
      </ScrollView>
      {groups.map(({ title, items }) => items.length > 0 && (
        <View key={title} style={styles.group}>
          <ThemedText style={styles.heading}>{title}</ThemedText>
          <ThemedView type="backgroundElement" style={styles.list}>
            {items.map((item) => {
              const available = unlocked.includes(item);
              const done = doneToday.has(item.id);
              return (
                <Pressable key={item.id} accessibilityRole="button"
                  accessibilityLabel={available ? item.name : `Preview ${item.name}, unlocks at ${item.unlockPoints} points`}
                  onPress={() => available
                    ? router.push({ pathname: '/exercises/[exerciseId]', params: { exerciseId: item.id } })
                    : router.push({ pathname: '/movements', params: { id: item.id } })}
                  style={({ pressed }) => [styles.exercise, pressed && { backgroundColor: theme.backgroundSelected }]}>
                  <PoseThumbnail exercise={item} />
                  <View style={styles.details}>
                    <ThemedText style={styles.name}>{item.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {available ? `${item.sets} × ${item.reps} reps · ${item.durationMin} min` : `Unlocks at ${item.unlockPoints} points`}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" themeColor="textSecondary">{done ? 'Done' : available ? 'Open' : 'View'}</ThemedText>
                </Pressable>
              );
            })}
          </ThemedView>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
  chips: { gap: 6 },
  chip: { paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 16 },
  white: { color: 'white' },
  group: { gap: 12, marginTop: 6 },
  heading: { fontSize: 20, fontWeight: '700' },
  list: { paddingVertical: 4, borderRadius: 18, overflow: 'hidden' },
  exercise: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  details: { flex: 1, gap: 2 },
  name: { fontWeight: '700', lineHeight: 21 },
});

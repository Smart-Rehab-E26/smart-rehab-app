import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MovementGuide, PoseThumbnail } from '@/components/movement/guide';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Colors } from '@/constants/theme';
import { exercises } from '@/data/exercises';
import { useTheme } from '@/hooks/use-theme';

export default function Movements() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [current, select] = useState(() => Math.max(0, exercises.findIndex((e) => e.id === id)));
  const exercise = exercises[current];
  const theme = useTheme();
  return (
    <ThemedView style={styles.fill}>
      <StatusBar style="auto" />
      <SafeAreaView style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.nav}>
            <ThemedText type="smallBold" style={styles.heading}>Exercise previews</ThemedText>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
              <Text style={[styles.done, theme.background === Colors.dark.background && { color: Brand.ice }]}>Done</Text>
            </Pressable>
          </View>
          <ThemedText type="subtitle" style={styles.title}>{exercise.name}</ThemedText>
          <MovementGuide key={exercise.id} exercise={exercise} />
          <ThemedText style={styles.description}>{exercise.description}</ThemedText>
          <View style={styles.list}>
            {exercises.map((item, index) => (
              <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: index === current }}
                onPress={() => select(index)}
                style={[styles.row, { backgroundColor: current === index ? Brand.primary : theme.backgroundElement }]}>
                <PoseThumbnail exercise={item} />
                <ThemedText type="smallBold" style={[styles.name, current === index && styles.white]}>{item.name}</ThemedText>
                <ThemedText type="small" style={current === index && styles.white}>{item.category}</ThemedText>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 20, gap: 14, maxWidth: 600, width: '100%', alignSelf: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  heading: { fontSize: 16 },
  done: { color: Brand.primary, fontWeight: '700', fontSize: 16 },
  title: { fontWeight: '700', lineHeight: 38 },
  description: { minHeight: 48 },
  list: { gap: 6 },
  row: { flexDirection: 'row', gap: 12, paddingLeft: 6, paddingRight: 14, paddingVertical: 5, borderRadius: 14, alignItems: 'center' },
  name: { flex: 1 },
  white: { color: 'white' },
});

import { Stack } from 'expo-router';

export default function ExercisesLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[exerciseId]" options={{ title: 'Exercise', headerBackTitle: 'Exercises' }} />
    </Stack>
  );
}

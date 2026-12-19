import { Stack } from 'expo-router';

export default function ProfileLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="edit" options={{ title: 'Rehab profile', headerBackTitle: 'Profile' }} />
      <Stack.Screen name="brace" options={{ title: 'Smart brace', headerBackTitle: 'Profile' }} />
    </Stack>
  );
}

import { Stack } from 'expo-router';

export default function DriverRootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}

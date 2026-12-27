import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/authStore';

export default function StudentLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  if (isHydrated) {
    if (!token || !user) {
      return <Redirect href="/(auth)/login" />;
    }
    if (user.role !== 'STUDENT') {
      return (
        <Redirect
          href={user.role === 'TEACHER' ? '/(teacher)/(tabs)/home' : '/(auth)/login'}
        />
      );
    }
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: 200,
        contentStyle: { backgroundColor: '#F8FAFC' },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="attendance" />
      <Stack.Screen name="calendar" />
      <Stack.Screen name="bus" />
      <Stack.Screen name="grievances" />
      <Stack.Screen name="notices" />
      <Stack.Screen name="fees" />
      <Stack.Screen name="leave" />
    </Stack>
  );
}

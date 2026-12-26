import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/authStore';

export default function TeacherLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  if (isHydrated) {
    if (!token || !user) {
      return <Redirect href="/(auth)/login" />;
    }
    if (user.role !== 'TEACHER') {
      return (
        <Redirect
          href={user.role === 'STUDENT' ? '/(student)/(tabs)/home' : '/(auth)/login'}
        />
      );
    }
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade_from_bottom',
        animationDuration: 220,
        contentStyle: { backgroundColor: '#F8FAFC' },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="assigned-classes" />
      <Stack.Screen name="home-class" />
      <Stack.Screen name="timetable" />
      <Stack.Screen name="assignments" />
      <Stack.Screen name="assignment-report" />
      <Stack.Screen name="materials" />
      <Stack.Screen name="students" />
      <Stack.Screen name="leave" />
      <Stack.Screen name="salary" />
      <Stack.Screen name="enter-marks" />
      <Stack.Screen name="calendar" />
      <Stack.Screen name="grievances" />
      <Stack.Screen name="notices" />
    </Stack>
  );
}

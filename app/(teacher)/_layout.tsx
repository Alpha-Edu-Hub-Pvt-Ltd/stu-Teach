import React from 'react';
import { Stack } from 'expo-router';

export default function TeacherLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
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
      <Stack.Screen name="notices" />
    </Stack>
  );
}

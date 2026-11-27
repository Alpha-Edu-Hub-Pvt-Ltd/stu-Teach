import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';

export default function TeacherLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar activeColor="#059669" {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="academic"
        options={{
          title: 'Academic',
        }}
      />
      <Tabs.Screen
        name="evaluation"
        options={{
          title: 'Evaluation',
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
        }}
      />

      {/* Dedicated Functional Screens (Hidden from Floating Tab Bar) */}
      <Tabs.Screen name="assigned-classes" options={{ href: null }} />
      <Tabs.Screen name="home-class" options={{ href: null }} />
      <Tabs.Screen name="timetable" options={{ href: null }} />
      <Tabs.Screen name="assignments" options={{ href: null }} />
      <Tabs.Screen name="materials" options={{ href: null }} />
      <Tabs.Screen name="students" options={{ href: null }} />
      <Tabs.Screen name="leave" options={{ href: null }} />
      <Tabs.Screen name="salary" options={{ href: null }} />
      <Tabs.Screen name="enter-marks" options={{ href: null }} />
    </Tabs>
  );
}

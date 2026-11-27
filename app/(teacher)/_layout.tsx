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
        name="classes"
        options={{
          title: 'Classes',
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
    </Tabs>
  );
}

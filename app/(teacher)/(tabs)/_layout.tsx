import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';

export default function TeacherTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar activeColor="#059669" {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: '#F8FAFC' },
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
    </Tabs>
  );
}

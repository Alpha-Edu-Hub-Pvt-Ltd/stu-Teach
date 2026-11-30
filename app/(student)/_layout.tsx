import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';

export default function StudentLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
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
        name="examination"
        options={{
          title: 'Examination',
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: 'Attendance',
          href: null,
        }}
      />
      <Tabs.Screen
        name="notices"
        options={{
          title: 'Notices',
          href: null,
        }}
      />
      <Tabs.Screen
        name="fees"
        options={{
          title: 'Fees',
          href: null,
        }}
      />
      <Tabs.Screen
        name="leave"
        options={{
          title: 'Leave',
          href: null,
        }}
      />
    </Tabs>
  );
}

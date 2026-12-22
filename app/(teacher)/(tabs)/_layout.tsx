import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { useBrandTheme } from '@/components/ui/BrandTheme';

export default function TeacherTabsLayout() {
  const theme = useBrandTheme();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar activeColor={theme.teacherPrimary} {...props} />}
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

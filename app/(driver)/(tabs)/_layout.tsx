import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { useBrandTheme } from '@/components/ui/BrandTheme';

export default function DriverTabsLayout() {
  const theme = useBrandTheme();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar activeColor={theme.driverPrimary} {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: '#FFFBEB' },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="buses"
        options={{
          title: 'Buses',
        }}
      />
    </Tabs>
  );
}

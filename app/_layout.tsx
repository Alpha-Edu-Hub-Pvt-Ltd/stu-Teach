import '../global.css';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setUnauthorizedHandler } from '@/services/api';
import { syncPushTokenAndPreferences } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60 * 2,
    },
  },
});

export default function RootLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const user = useAuthStore((s) => s.user);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const clearSession = useAuthStore((s) => s.clearSession);

  useEffect(() => {
    void hydrateSession();

    setUnauthorizedHandler(() => {
      void clearSession().then(() => {
        queryClient.clear();
        router.replace('/(auth)/login');
      });
    });
  }, [clearSession, hydrateSession]);

  useEffect(() => {
    if (!isHydrated || !user?.userId) return;
    void syncPushTokenAndPreferences({
      userId: user.userId,
      institutionId: user.tenantId ?? null,
      userRole: user.role,
    });
  }, [isHydrated, user?.role, user?.tenantId, user?.userId]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const targetRoute = response.notification.request.content.data?.route;
      if (typeof targetRoute === 'string' && targetRoute.startsWith('/')) {
        router.push(targetRoute as never);
      }
    });
    return () => sub.remove();
  }, []);

  if (!isHydrated) {
    return (
      <SafeAreaProvider>
        <View className="flex-1 items-center justify-center bg-white">
          <ActivityIndicator size="large" color="#0066FF" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade_from_bottom',
            animationDuration: 220,
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(student)" />
          <Stack.Screen name="(teacher)" />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

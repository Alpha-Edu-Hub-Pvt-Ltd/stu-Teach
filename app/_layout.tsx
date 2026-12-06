import '../global.css';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from '@/components/ui/AppErrorBoundary';
import { SuccessToast } from '@/components/ui/Toast';
import { reportMobileCrash, setUnauthorizedHandler } from '@/services/api';
import { authService } from '@/services/auth';
import { syncPushTokenAndPreferences } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 60 * 12,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

export default function RootLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const supabaseClaimToken = useAuthStore((s) => s.supabaseClaimToken);
  const user = useAuthStore((s) => s.user);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const clearSession = useAuthStore((s) => s.clearSession);
  const setSupabaseClaimToken = useAuthStore((s) => s.setSupabaseClaimToken);
  const toastVisible = useToastStore((s) => s.visible);
  const toastMessage = useToastStore((s) => s.message);

  useEffect(() => {
    void hydrateSession();

    const g = globalThis as { ErrorUtils?: { getGlobalHandler?: () => (e: unknown, isFatal?: boolean) => void; setGlobalHandler?: (fn: (e: unknown, isFatal?: boolean) => void) => void } };
    if (g.ErrorUtils?.setGlobalHandler) {
      const prevHandler = g.ErrorUtils.getGlobalHandler?.();
      g.ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        const currentUser = useAuthStore.getState().user;
        const errObj = error instanceof Error ? error : new Error(String(error));
        void reportMobileCrash({
          message: `${isFatal ? '[FATAL] ' : ''}${errObj.message}`,
          stack: errObj.stack,
          screen: 'GlobalErrorHandler',
          userId: currentUser?.userId,
          institutionId: currentUser?.tenantId,
        });
        prevHandler?.(error, isFatal);
      });
    }

    setUnauthorizedHandler(() => {
      void clearSession().then(() => {
        queryClient.clear();
        router.replace('/(auth)/login');
      });
    });
  }, [clearSession, hydrateSession]);

  useEffect(() => {
    if (!isHydrated || !token || supabaseClaimToken) return;
    void authService.refreshMobileSupabaseClaim().then((freshClaim) => {
      if (freshClaim) {
        void setSupabaseClaimToken(freshClaim);
      }
    });
  }, [isHydrated, setSupabaseClaimToken, supabaseClaimToken, token]);

  useEffect(() => {
    if (!isHydrated || !user?.userId || !supabaseClaimToken) return;
    void syncPushTokenAndPreferences({
      userId: user.userId,
      institutionId: user.tenantId ?? null,
      userRole: user.role,
    });
  }, [isHydrated, supabaseClaimToken, user?.role, user?.tenantId, user?.userId]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const rawRoute = response.notification.request.content.data?.route;
      if (typeof rawRoute === 'string' && rawRoute.startsWith('/')) {
        const currentRole = useAuthStore.getState().user?.role;
        const resolvedRoute =
          rawRoute === '/notices'
            ? currentRole === 'TEACHER'
              ? '/(teacher)/notices'
              : '/(student)/notices'
            : rawRoute;
        router.push(resolvedRoute as never);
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
      <AppErrorBoundary>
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
          <SuccessToast visible={toastVisible} message={toastMessage} />
        </QueryClientProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

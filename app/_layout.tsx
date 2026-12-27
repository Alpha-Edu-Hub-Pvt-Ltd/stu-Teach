import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { Fingerprint } from 'lucide-react-native';
import type { NotificationResponse } from 'expo-notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppDialog } from '@/components/ui/AppDialog';
import { AppErrorBoundary } from '@/components/ui/AppErrorBoundary';
import { BrandThemeProvider, useBrandControls, useBrandTheme } from '@/components/ui/BrandTheme';
import { SuccessToast } from '@/components/ui/Toast';
import { setUnauthorizedHandler } from '@/services/api';
import { authService } from '@/services/auth';
import { setSupabaseClaimRefresher } from '@/services/supabase';
import {
  clearAppNotificationBadge,
  getLastNotificationResponseSafe,
  subscribeNotificationReceivedSafe,
  subscribeNotificationResponseSafe,
  syncPushTokenAndPreferences,
} from '@/services/notifications';
import { registerSessionCleanup, useAuthStore } from '@/store/authStore';
import { assignmentRepo, registerAssignmentScopeUserGetter } from '@/features/assignments';
import { showSuccessToast, useToastStore } from '@/store/toastStore';
import {
  authenticateWithBiometrics,
  getBiometricLockEnabled,
} from '@/utils/biometricLock';
import { flushOfflineQueue } from '@/utils/offlineQueue';
import { captureAppError, initTelemetry, wrapWithTelemetry } from '@/utils/telemetry';

initTelemetry();
registerAssignmentScopeUserGetter(() => useAuthStore.getState().user);
registerSessionCleanup(() => assignmentRepo.clearCache());
void SplashScreen.preventAutoHideAsync().catch(() => {});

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

function RootLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const supabaseClaimToken = useAuthStore((s) => s.supabaseClaimToken);
  const user = useAuthStore((s) => s.user);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const clearSession = useAuthStore((s) => s.clearSession);
  const setSupabaseClaimToken = useAuthStore((s) => s.setSupabaseClaimToken);
  const toastVisible = useToastStore((s) => s.visible);
  const toastMessage = useToastStore((s) => s.message);
  const [isBiometricLocked, setIsBiometricLocked] = useState(false);
  const isBiometricLockedRef = useRef(false);
  const isBiometricPromptOpenRef = useRef(false);
  const lastBiometricUnlockAtRef = useRef(0);
  const pendingNotificationRouteRef = useRef<string | null>(null);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');
  const initialLockCheckedRef = useRef(false);
  const handledNotificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    isBiometricLockedRef.current = isBiometricLocked;
  }, [isBiometricLocked]);

  const isRouteAllowedForRole = useCallback(
    (route: string, role?: 'STUDENT' | 'TEACHER' | 'DRIVER') => {
      if (!role) return false;
      if (route.startsWith('/(driver)')) return role === 'DRIVER';
      if (route.startsWith('/(teacher)')) return role === 'TEACHER';
      if (route.startsWith('/(student)')) return role === 'STUDENT';
      return false;
    },
    []
  );

  const navigateFromNotificationResponse = useCallback(
    (response: NotificationResponse | null | undefined) => {
      if (!response) return;
      const { token: activeToken, user: activeUser } = useAuthStore.getState();
      if (!activeToken || !activeUser) return;

      const notifId = response.notification.request.identifier;
      if (notifId && handledNotificationIdRef.current === notifId) return;
      const payloadData = response.notification.request.content.data as
        | { route?: unknown; category?: unknown }
        | undefined;
      const rawRoute = typeof payloadData?.route === 'string' ? payloadData.route.trim() : '';
      const rawCategory =
        typeof payloadData?.category === 'string' ? payloadData.category.trim().toLowerCase() : '';

      const isTeacher = activeUser.role === 'TEACHER';
      const genericRouteMap: Record<string, string> = {
        '/notices': isTeacher ? '/(teacher)/notices' : '/(student)/notices',
        '/calendar': isTeacher ? '/(teacher)/calendar' : '/(student)/calendar',
        '/bus': isTeacher ? '/(teacher)/(tabs)/home' : '/(student)/bus',
        '/grievances': isTeacher ? '/(teacher)/grievances' : '/(student)/grievances',
        '/leave': isTeacher ? '/(teacher)/leave' : '/(student)/leave',
        '/academic': isTeacher ? '/(teacher)/(tabs)/academic' : '/(student)/(tabs)/academic',
        '/examination': isTeacher ? '/(teacher)/(tabs)/evaluation' : '/(student)/(tabs)/examination',
        '/assignments': isTeacher ? '/(teacher)/assignments' : '/(student)/(tabs)/academic?tab=assignments',
        '/materials': isTeacher ? '/(teacher)/materials' : '/(student)/(tabs)/academic?tab=materials',
        '/timetable': isTeacher ? '/(teacher)/timetable' : '/(student)/(tabs)/academic',
        '/fees': isTeacher ? '/(teacher)/(tabs)/home' : '/(student)/fees',
        '/attendance': isTeacher ? '/(teacher)/home-class' : '/(student)/attendance',
        '/salary': isTeacher ? '/(teacher)/salary' : '/(student)/(tabs)/home',
        '/payroll': isTeacher ? '/(teacher)/salary' : '/(student)/(tabs)/home',
      };

      const qIdx = rawRoute.indexOf('?');
      const rawPath = qIdx >= 0 ? rawRoute.slice(0, qIdx) : rawRoute;
      const rawQuery = qIdx >= 0 ? rawRoute.slice(qIdx) : '';

      let resolvedRoute = '';
      if (rawPath === '/(teacher)/payroll') {
        resolvedRoute = `/(teacher)/salary${rawQuery}`;
      } else if (rawRoute.startsWith('/(teacher)') || rawRoute.startsWith('/(student)')) {
        resolvedRoute = rawRoute;
      } else if (rawPath && genericRouteMap[rawPath]) {
        resolvedRoute = `${genericRouteMap[rawPath]}${genericRouteMap[rawPath].includes('?') && rawQuery ? `&${rawQuery.slice(1)}` : rawQuery}`;
      } else if (rawCategory === 'exam') {
        resolvedRoute = isTeacher ? '/(teacher)/(tabs)/evaluation' : '/(student)/(tabs)/examination';
      } else if (rawCategory === 'homework') {
        resolvedRoute = isTeacher ? '/(teacher)/assignments' : '/(student)/(tabs)/academic?tab=assignments';
      } else if (rawCategory === 'circular') {
        resolvedRoute = isTeacher ? '/(teacher)/notices' : '/(student)/notices';
      }

      if (!resolvedRoute || !isRouteAllowedForRole(resolvedRoute, activeUser.role)) return;

      if (notifId) handledNotificationIdRef.current = notifId;
      if (isBiometricLockedRef.current) {
        pendingNotificationRouteRef.current = resolvedRoute;
        return;
      }
      router.push(resolvedRoute as never);
    },
    [isRouteAllowedForRole]
  );

  const triggerBiometricUnlock = useCallback(async () => {
    if (isBiometricPromptOpenRef.current) return;
    isBiometricPromptOpenRef.current = true;
    try {
      const ok = await authenticateWithBiometrics('Unlock Alphyn');
      if (ok) {
        lastBiometricUnlockAtRef.current = Date.now();
        isBiometricLockedRef.current = false;
        setIsBiometricLocked(false);
        const pendingRoute = pendingNotificationRouteRef.current;
        pendingNotificationRouteRef.current = null;
        const currentUser = useAuthStore.getState().user;
        if (pendingRoute && isRouteAllowedForRole(pendingRoute, currentUser?.role)) {
          router.push(pendingRoute as never);
        }
      }
    } finally {
      isBiometricPromptOpenRef.current = false;
    }
  }, [isRouteAllowedForRole]);

  useEffect(() => {
    if (!token) {
      initialLockCheckedRef.current = false;
      isBiometricLockedRef.current = false;
      pendingNotificationRouteRef.current = null;
      return;
    }
    if (!isHydrated || !user?.userId || initialLockCheckedRef.current) return;
    initialLockCheckedRef.current = true;
    void getBiometricLockEnabled(user.userId).then((enabled) => {
      if (enabled) {
        isBiometricLockedRef.current = true;
        setIsBiometricLocked(true);
        void triggerBiometricUnlock();
      } else {
        isBiometricLockedRef.current = false;
        setIsBiometricLocked(false);
      }
    });
  }, [isHydrated, token, triggerBiometricUnlock, user?.userId]);

  const runOfflineFlush = useCallback(() => {
    void flushOfflineQueue().then((res) => {
      if (res.syncedCount > 0) {
        showSuccessToast(
          `Synced ${res.syncedCount} offline update${res.syncedCount === 1 ? '' : 's'}`
        );
        void queryClient.invalidateQueries({ queryKey: ['student-attendance'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
        void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
        void queryClient.invalidateQueries({ queryKey: ['class-exam-marks'] });
        void queryClient.invalidateQueries({ queryKey: ['student-exam-reports'] });
        void queryClient.invalidateQueries({ queryKey: ['student-leaves'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-sb-leaves'] });
      }
    });
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev === 'background' && nextState === 'active') {
        const current = useAuthStore.getState();
        if (current.token && current.user?.userId) {
          void getBiometricLockEnabled(current.user.userId).then((enabled) => {
            const recentlyUnlocked = Date.now() - lastBiometricUnlockAtRef.current < 3000;
            if (
              enabled &&
              !isBiometricLockedRef.current &&
              !isBiometricPromptOpenRef.current &&
              !recentlyUnlocked
            ) {
              isBiometricLockedRef.current = true;
              setIsBiometricLocked(true);
              void triggerBiometricUnlock();
            }
          });
          runOfflineFlush();
        }
      }
    });
    return () => sub.remove();
  }, [runOfflineFlush, triggerBiometricUnlock]);

  useEffect(() => {
    void hydrateSession();

    const g = globalThis as { ErrorUtils?: { getGlobalHandler?: () => (e: unknown, isFatal?: boolean) => void; setGlobalHandler?: (fn: (e: unknown, isFatal?: boolean) => void) => void } };
    if (g.ErrorUtils?.setGlobalHandler) {
      const prevHandler = g.ErrorUtils.getGlobalHandler?.();
      g.ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        const currentUser = useAuthStore.getState().user;
        captureAppError(error, {
          screen: 'GlobalErrorHandler',
          userId: currentUser?.userId,
          institutionId: currentUser?.tenantId,
          isFatal,
        });
        prevHandler?.(error, isFatal);
      });
    }

    let isHandlingUnauthorized = false;
    setUnauthorizedHandler(() => {
      if (isHandlingUnauthorized) return;
      isHandlingUnauthorized = true;
      pendingNotificationRouteRef.current = null;
      isBiometricLockedRef.current = false;
      setIsBiometricLocked(false);
      void clearSession()
        .then(() => {
          queryClient.clear();
          router.replace('/(auth)/login');
        })
        .finally(() => {
          isHandlingUnauthorized = false;
        });
    });
  }, [clearSession, hydrateSession]);

  useEffect(() => {
    setSupabaseClaimRefresher(async () => {
      if (!useAuthStore.getState().token) return null;
      const freshClaim = await authService.refreshMobileSupabaseClaim();
      if (freshClaim) {
        await setSupabaseClaimToken(freshClaim);
      }
      return freshClaim;
    });
    return () => setSupabaseClaimRefresher(null);
  }, [setSupabaseClaimToken]);

  useEffect(() => {
    if (!isHydrated || !token || supabaseClaimToken) return;
    void authService.refreshMobileSupabaseClaim().then((freshClaim) => {
      if (freshClaim) {
        void setSupabaseClaimToken(freshClaim);
      }
    });
  }, [isHydrated, setSupabaseClaimToken, supabaseClaimToken, token]);

  useEffect(() => {
    if (!isHydrated || !user?.userId || !token) return;
    void syncPushTokenAndPreferences({
      userId: user.userId,
      institutionId: user.tenantId ?? null,
      userRole: user.role,
    });
    runOfflineFlush();
  }, [isHydrated, runOfflineFlush, token, user?.role, user?.tenantId, user?.userId]);

  useEffect(() => {
    if (!isHydrated || !token) return;
    let isMounted = true;
    const activeTimers = new Set<ReturnType<typeof setTimeout>>();

    const invalidateNotificationCaches = () => {
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['campus-notices'] });
      void queryClient.invalidateQueries({ queryKey: ['student-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-sb-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['student-exam-reports'] });
    };

    void clearAppNotificationBadge();
    void getLastNotificationResponseSafe().then((response) => {
      if (!isMounted || !response) return;
      invalidateNotificationCaches();
      // Allow app/index.tsx Redirect to settle on the home stack before pushing deep link
      const coldStartTimer = setTimeout(() => {
        activeTimers.delete(coldStartTimer);
        if (isMounted) navigateFromNotificationResponse(response);
      }, 250);
      activeTimers.add(coldStartTimer);
    });
    const unsubscribeResponse = subscribeNotificationResponseSafe((response) => {
      void clearAppNotificationBadge();
      invalidateNotificationCaches();
      navigateFromNotificationResponse(response);
    });
    const unsubscribeReceived = subscribeNotificationReceivedSafe(() => {
      // Spread foreground broadcast invalidations across 0-5s to avoid thundering-herd spikes
      const jitterMs = Math.floor(Math.random() * 5000);
      const jitterTimer = setTimeout(() => {
        activeTimers.delete(jitterTimer);
        if (isMounted) invalidateNotificationCaches();
      }, jitterMs);
      activeTimers.add(jitterTimer);
    });
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void clearAppNotificationBadge();
      }
    });
    return () => {
      isMounted = false;
      activeTimers.forEach((t) => clearTimeout(t));
      activeTimers.clear();
      unsubscribeResponse();
      unsubscribeReceived();
      appStateSub.remove();
    };
  }, [isHydrated, navigateFromNotificationResponse, token]);

  useEffect(() => {
    if (isHydrated) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  if (!isHydrated) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <BrandThemeProvider>
            <RootBrandSync token={token} />
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'fade_from_bottom',
                animationDuration: 180,
                contentStyle: { backgroundColor: '#F8FAFC' },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(student)" />
              <Stack.Screen name="(teacher)" />
              <Stack.Screen name="(driver)" />
            </Stack>
            <SuccessToast visible={toastVisible} message={toastMessage} />
            <AppDialog />
            {isBiometricLocked && Boolean(token) && (
              <BiometricLockOverlay
                onUnlock={() => void triggerBiometricUnlock()}
                onSignInPassword={() => {
                  isBiometricLockedRef.current = false;
                  setIsBiometricLocked(false);
                  void clearSession().then(() => {
                    queryClient.clear();
                    router.replace('/(auth)/login');
                  });
                }}
              />
            )}
          </BrandThemeProvider>
        </QueryClientProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

function RootBrandSync({ token }: { token: string | null }) {
  const { resetBrandConfig } = useBrandControls();
  useEffect(() => {
    if (!token) {
      resetBrandConfig();
    }
  }, [resetBrandConfig, token]);
  return null;
}

function BiometricLockOverlay({
  onUnlock,
  onSignInPassword,
}: {
  onUnlock: () => void;
  onSignInPassword: () => void;
}) {
  const theme = useBrandTheme();
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        zIndex: 9998,
      }}
    >
      <StatusBar style="dark" />
      <View
        style={{
          width: 68,
          height: 68,
          borderRadius: 22,
          backgroundColor: theme.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}
      >
        <Fingerprint size={34} color={theme.primary} strokeWidth={2} />
      </View>
      <Text style={{ fontSize: 20, fontWeight: '800', color: '#0F172A' }}>
        {theme.appName} Locked
      </Text>
      <Text
        style={{
          fontSize: 13.5,
          color: '#64748B',
          textAlign: 'center',
          marginTop: 6,
          marginBottom: 22,
        }}
      >
        Verify your identity to resume your active session.
      </Text>
      <Pressable
        onPress={onUnlock}
        style={{
          backgroundColor: theme.primary,
          borderRadius: 14,
          paddingHorizontal: 24,
          paddingVertical: 13,
          width: '100%',
          maxWidth: 280,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
          Unlock with Biometrics
        </Text>
      </Pressable>
      <Pressable
        onPress={onSignInPassword}
        style={{ marginTop: 14, paddingVertical: 8 }}
      >
        <Text style={{ color: '#64748B', fontSize: 13, fontWeight: '600' }}>
          Sign in with Password instead
        </Text>
      </Pressable>
    </View>
  );
}

export default wrapWithTelemetry(RootLayout);

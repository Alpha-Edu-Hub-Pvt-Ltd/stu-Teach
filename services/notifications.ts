import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { apiClient } from '@/services/api';
import { supabaseDataService } from '@/services/supabase';

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Ignore notification handler setup errors in unsupported environments
}

export interface NotificationPreferenceFlags {
  exam_alerts: boolean;
  homework_alerts: boolean;
  circular_alerts: boolean;
}

/**
 * Requests push notification permissions and returns the device push token
 * (FCM on Android / APNs on iOS, or Expo push token when EAS projectId is configured).
 * Safely no-ops in Expo Go or when native notification APIs are unavailable.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  // Expo Go on Android (SDK 53+) does not support full remote notification channels/tokens
  if (Constants.appOwnership === 'expo') {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Alphyn',
        importance: Notifications.AndroidImportance.MAX,
        showBadge: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0066FF',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    if (projectId) {
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
      return tokenData.data;
    }

    const deviceToken = await Notifications.getDevicePushTokenAsync();
    return String(deviceToken.data);
  } catch {
    return null;
  }
}

/**
 * Registers the device push token (if permitted) and syncs user notification preferences to Supabase.
 */
export async function syncPushTokenAndPreferences(params: {
  userId: string;
  institutionId?: string | null;
  userRole: string;
  preferences?: Partial<NotificationPreferenceFlags>;
}): Promise<string | null> {
  if (!params.userId) return null;
  try {
    const token = await registerForPushNotificationsAsync();
    if (!token) {
      return null;
    }
    await supabaseDataService.upsertUserPushToken({
      user_id: params.userId,
      institution_id: params.institutionId ?? null,
      user_role: params.userRole,
      expo_push_token: token,
      platform: Platform.OS,
      ...(params.preferences ?? {}),
    });
    return token;
  } catch (err) {
    console.warn('Unable to sync push notification token/preferences:', err);
    return null;
  }
}

export async function clearAppNotificationBadge(): Promise<void> {
  if (Platform.OS === 'web' || Constants.appOwnership === 'expo') {
    return;
  }
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // Ignore badge reset errors on unsupported launchers
  }
}

export interface PushDispatchResult {
  success: boolean;
  queued?: boolean;
  messageId?: string;
  sent: number;
  skipped: number;
}

/**
 * Triggers a backend Expo Push notification dispatch for institutional updates
 * (new homework, study materials, or notices) without blocking the UI thread.
 * Supports synchronous 1-on-1 DM delivery (`sent`) and QStash broadcasts (`queued: true`).
 */
export async function dispatchPushNotification(params: {
  institutionId?: string | null;
  title: string;
  body: string;
  category: 'exam' | 'homework' | 'circular';
  targetRoles?: Array<'STUDENT' | 'TEACHER' | 'PARENT'>;
  targetUserIds?: string[];
  route?: string;
  data?: Record<string, unknown>;
}): Promise<PushDispatchResult> {
  if (!params.title.trim() || !params.body.trim()) {
    return { success: false, sent: 0, skipped: 0 };
  }
  try {
    const res = await apiClient.post<{
      success?: boolean;
      queued?: boolean;
      messageId?: string;
      sent?: number;
      skipped?: number;
    }>(
      '/api/notifications/dispatch',
      {
        institutionId: params.institutionId || undefined,
        title: params.title.trim(),
        body: params.body.trim(),
        category: params.category,
        targetRoles: params.targetRoles ?? ['STUDENT'],
        targetUserIds: params.targetUserIds,
        route: params.route,
        data: params.data,
      },
      { timeout: 8000 }
    );
    return {
      success: res.data?.success !== false,
      queued: Boolean(res.data?.queued),
      messageId: res.data?.messageId,
      sent: Number(res.data?.sent ?? 0),
      skipped: Number(res.data?.skipped ?? 0),
    };
  } catch {
    // Push dispatch is best-effort and must never fail primary mutations
    return { success: false, sent: 0, skipped: 0 };
  }
}

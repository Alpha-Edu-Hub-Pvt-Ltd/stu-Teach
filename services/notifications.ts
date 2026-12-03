import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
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
        name: 'Alpha Edu Hub',
        importance: Notifications.AndroidImportance.MAX,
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
    const effectiveToken = token || `device-${Platform.OS}-unregistered`;
    await supabaseDataService.upsertUserPushToken({
      user_id: params.userId,
      institution_id: params.institutionId ?? null,
      user_role: params.userRole,
      expo_push_token: effectiveToken,
      platform: Platform.OS,
      ...(params.preferences ?? {}),
    });
    return token;
  } catch (err) {
    console.warn('Unable to sync push notification token/preferences:', err);
    return null;
  }
}

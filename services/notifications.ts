import Constants from 'expo-constants';
import type * as NotificationsType from 'expo-notifications';
import { Platform } from 'react-native';
import { apiClient } from '@/services/api';
import { supabaseDataService } from '@/services/supabase';

let cachedNotificationsModule: typeof NotificationsType | null | undefined;
let notificationHandlerConfigured = false;

function isExpoGoClient(): boolean {
  return (
    Constants.appOwnership === 'expo' ||
    (Constants.executionEnvironment as string | undefined) === 'storeClient' ||
    Boolean((Constants as { expoGoConfig?: unknown }).expoGoConfig)
  );
}

function getNotificationsModule(): typeof NotificationsType | null {
  if (Platform.OS === 'web' || isExpoGoClient()) {
    return null;
  }
  if (cachedNotificationsModule !== undefined) {
    return cachedNotificationsModule;
  }
  try {
    // Lazy-load native module so missing ExpoApplication in Expo Go never crashes app startup
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as typeof NotificationsType;
    cachedNotificationsModule = mod;
    if (!notificationHandlerConfigured) {
      notificationHandlerConfigured = true;
      try {
        mod.setNotificationHandler({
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
    }
    return mod;
  } catch {
    cachedNotificationsModule = null;
    return null;
  }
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
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      const channelConfigs = [
        { id: 'default', name: 'Alphyn' },
        { id: 'circular', name: 'Notices & Circulars' },
        { id: 'homework', name: 'Assignments & Materials' },
        { id: 'exam', name: 'Exams & Results' },
      ];
      await Promise.all(
        channelConfigs.map((ch) =>
          Notifications.setNotificationChannelAsync(ch.id, {
            name: ch.name,
            importance: Notifications.AndroidImportance.MAX,
            showBadge: true,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#0066FF',
          })
        )
      );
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
    try {
      await apiClient.post('/api/notifications/register', {
        expo_push_token: token,
        platform: Platform.OS,
        ...(params.preferences ?? {}),
      });
    } catch {
      await supabaseDataService.upsertUserPushToken({
        user_id: params.userId,
        institution_id: params.institutionId ?? null,
        user_role: params.userRole,
        expo_push_token: token,
        platform: Platform.OS,
        ...(params.preferences ?? {}),
      });
    }
    return token;
  } catch (err) {
    console.warn('Unable to sync push notification token/preferences:', err);
    return null;
  }
}

export async function clearAppNotificationBadge(): Promise<void> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return;
  }
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // Ignore badge reset errors on unsupported launchers
  }
}

export async function getLastNotificationResponseSafe(): Promise<NotificationsType.NotificationResponse | null> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return null;
  try {
    return await Notifications.getLastNotificationResponseAsync();
  } catch {
    return null;
  }
}

export function subscribeNotificationResponseSafe(
  listener: (response: NotificationsType.NotificationResponse) => void
): () => void {
  const Notifications = getNotificationsModule();
  if (!Notifications) return () => {};
  try {
    const sub = Notifications.addNotificationResponseReceivedListener(listener);
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

export function subscribeNotificationReceivedSafe(
  listener: () => void
): () => void {
  const Notifications = getNotificationsModule();
  if (!Notifications) return () => {};
  try {
    const sub = Notifications.addNotificationReceivedListener(() => {
      listener();
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

export interface PushDispatchResult {
  success: boolean;
  queued?: boolean;
  messageId?: string;
  sent: number;
  skipped: number;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Strips HTML/Markdown/whitespace noise and truncates cleanly at a word boundary.
 */
export function cleanNotificationText(raw: unknown, maxLen = 140): string {
  const str = String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (str.length <= maxLen) return str;
  const sliced = str.slice(0, Math.max(1, maxLen - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.55 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[.,:;!?-]+$/, '')}…`;
}

/**
 * Formats a Date or YYYY-MM-DD string into a compact human date (e.g. "23 Dec").
 */
export function formatNotificationDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getDate()} ${MONTHS_SHORT[value.getMonth()]}`;
  }
  const str = String(value).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${MONTHS_SHORT[monthIdx]}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getDate()} ${MONTHS_SHORT[parsed.getMonth()]}`;
  }
  return str;
}

/**
 * Normalizes enum-style labels ("SICK", "CASUAL_LEAVE") into title case ("Sick").
 */
export function formatNotificationLabel(value: unknown, fallback = 'Leave'): string {
  const str = String(value ?? '').trim();
  if (!str) return fallback;
  return str
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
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
  const cleanTitle = cleanNotificationText(params.title, 65);
  const cleanBody = cleanNotificationText(params.body, 140);
  if (!cleanTitle || !cleanBody) {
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
        title: cleanTitle,
        body: cleanBody,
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

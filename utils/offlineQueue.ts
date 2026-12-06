import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseDataService } from '@/services/supabase';

const QUEUE_KEY = 'alpha_eduhub_offline_write_queue_v1';

export type OfflineMutation =
  | {
      id: string;
      type: 'SAVE_HOMEROOM_ATTENDANCE';
      payload: Parameters<typeof supabaseDataService.saveHomeroomAttendance>[0];
      createdAt: number;
    }
  | {
      id: string;
      type: 'CREATE_LESSON_LOG';
      payload: Parameters<typeof supabaseDataService.createLessonLog>[0];
      createdAt: number;
    };

export function isLikelyNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { response?: unknown; message?: string; code?: string };
  if (anyErr.response) return false;
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    anyErr.code === 'ERR_NETWORK' ||
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline') ||
    msg.includes('abort')
  );
}

export async function readOfflineQueue(): Promise<OfflineMutation[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineMutation[]) : [];
  } catch {
    return [];
  }
}

async function writeOfflineQueue(items: OfflineMutation[]): Promise<void> {
  try {
    if (items.length === 0) {
      await AsyncStorage.removeItem(QUEUE_KEY);
    } else {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function clearOfflineQueue(): Promise<void> {
  await writeOfflineQueue([]);
}

export async function getOfflineQueueCount(): Promise<number> {
  const items = await readOfflineQueue();
  return items.length;
}

export async function enqueueOfflineMutation(
  mutation:
    | {
        type: 'SAVE_HOMEROOM_ATTENDANCE';
        payload: Parameters<typeof supabaseDataService.saveHomeroomAttendance>[0];
      }
    | {
        type: 'CREATE_LESSON_LOG';
        payload: Parameters<typeof supabaseDataService.createLessonLog>[0];
      }
): Promise<number> {
  const current = await readOfflineQueue();
  const next: OfflineMutation[] = [
    ...current,
    {
      ...mutation,
      id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
    } as OfflineMutation,
  ];
  await writeOfflineQueue(next);
  return next.length;
}

let isFlushing = false;

export async function flushOfflineQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
}> {
  if (isFlushing) {
    const items = await readOfflineQueue();
    return { syncedCount: 0, remainingCount: items.length };
  }
  isFlushing = true;
  try {
    const queue = await readOfflineQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }

    const remaining: OfflineMutation[] = [];
    let syncedCount = 0;

    for (const item of queue) {
      try {
        if (item.type === 'SAVE_HOMEROOM_ATTENDANCE') {
          await supabaseDataService.saveHomeroomAttendance(item.payload);
        } else if (item.type === 'CREATE_LESSON_LOG') {
          await supabaseDataService.createLessonLog(item.payload);
        }
        syncedCount += 1;
      } catch {
        remaining.push(item);
      }
    }

    await writeOfflineQueue(remaining);
    return { syncedCount, remainingCount: remaining.length };
  } finally {
    isFlushing = false;
  }
}

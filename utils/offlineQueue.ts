import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseDataService } from '@/services/supabase';

const QUEUE_KEY = 'alpha_eduhub_offline_write_queue_v1';
const MAX_RETRY_COUNT = 5;
const MAX_QUEUE_SIZE = 100;
let queueGeneration = 0;

export type OfflineMutation =
  | {
      id: string;
      type: 'SAVE_HOMEROOM_ATTENDANCE';
      payload: Parameters<typeof supabaseDataService.saveHomeroomAttendance>[0];
      createdAt: number;
      retryCount?: number;
    }
  | {
      id: string;
      type: 'CREATE_LESSON_LOG';
      payload: Parameters<typeof supabaseDataService.createLessonLog>[0];
      createdAt: number;
      retryCount?: number;
    }
  | {
      id: string;
      type: 'UPSERT_EXAM_MARKS';
      payload: Parameters<typeof supabaseDataService.upsertExamMarks>[0];
      createdAt: number;
      retryCount?: number;
    }
  | {
      id: string;
      type: 'APPLY_STUDENT_LEAVE';
      payload: Parameters<typeof supabaseDataService.applyStudentLeave>[0];
      createdAt: number;
      retryCount?: number;
    }
  | {
      id: string;
      type: 'APPLY_TEACHER_LEAVE';
      payload: Parameters<typeof supabaseDataService.applyTeacherLeave>[0];
      createdAt: number;
      retryCount?: number;
    };

let queueLock: Promise<void> = Promise.resolve();

function withQueueLock<T>(task: () => Promise<T>): Promise<T> {
  const run = queueLock.then(task, task);
  queueLock = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { response?: unknown; message?: string; code?: string };
  if (anyErr.response) return false;
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    anyErr.code === 'ERR_NETWORK' ||
    anyErr.code === 'ECONNABORTED' ||
    anyErr.code === 'ETIMEDOUT' ||
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('offline') ||
    msg.includes('abort') ||
    /\b50[0234]\b/.test(msg)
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
  queueGeneration += 1;
  await withQueueLock(() => writeOfflineQueue([]));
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
    | {
        type: 'UPSERT_EXAM_MARKS';
        payload: Parameters<typeof supabaseDataService.upsertExamMarks>[0];
      }
    | {
        type: 'APPLY_STUDENT_LEAVE';
        payload: Parameters<typeof supabaseDataService.applyStudentLeave>[0];
      }
    | {
        type: 'APPLY_TEACHER_LEAVE';
        payload: Parameters<typeof supabaseDataService.applyTeacherLeave>[0];
      }
): Promise<number> {
  return withQueueLock(async () => {
    const current = await readOfflineQueue();
    const trimmed =
      current.length >= MAX_QUEUE_SIZE
        ? current.slice(current.length - MAX_QUEUE_SIZE + 1)
        : current;
    const next: OfflineMutation[] = [
      ...trimmed,
      {
        ...mutation,
        id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
        retryCount: 0,
      } as OfflineMutation,
    ];
    await writeOfflineQueue(next);
    return next.length;
  });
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
  const startGen = queueGeneration;
  try {
    const queue = await withQueueLock(() => readOfflineQueue());
    if (queue.length === 0 || startGen !== queueGeneration) {
      return { syncedCount: 0, remainingCount: 0 };
    }

    const succeededIds = new Set<string>();
    const droppedIds = new Set<string>();
    const retryCountUpdates = new Map<string, number>();

    for (const item of queue) {
      if (startGen !== queueGeneration) {
        return { syncedCount: succeededIds.size, remainingCount: 0 };
      }
      try {
        if (item.type === 'SAVE_HOMEROOM_ATTENDANCE') {
          await supabaseDataService.saveHomeroomAttendance(item.payload);
        } else if (item.type === 'CREATE_LESSON_LOG') {
          await supabaseDataService.createLessonLog(item.payload);
        } else if (item.type === 'UPSERT_EXAM_MARKS') {
          await supabaseDataService.upsertExamMarks(item.payload);
        } else if (item.type === 'APPLY_STUDENT_LEAVE') {
          await supabaseDataService.applyStudentLeave(item.payload);
        } else if (item.type === 'APPLY_TEACHER_LEAVE') {
          await supabaseDataService.applyTeacherLeave(item.payload);
        }
        succeededIds.add(item.id);
      } catch (err) {
        const nextRetries = (item.retryCount ?? 0) + 1;
        // Drop permanent non-network/4xx errors or items that exceed MAX_RETRY_COUNT
        if (!isLikelyNetworkError(err) || nextRetries >= MAX_RETRY_COUNT) {
          droppedIds.add(item.id);
        } else {
          retryCountUpdates.set(item.id, nextRetries);
        }
      }
    }

    if (startGen !== queueGeneration) {
      return { syncedCount: succeededIds.size, remainingCount: 0 };
    }
    const remainingCount = await withQueueLock(async () => {
      const latestQueue = await readOfflineQueue();
      const nextQueue = latestQueue
        .filter((item) => !succeededIds.has(item.id) && !droppedIds.has(item.id))
        .map((item) =>
          retryCountUpdates.has(item.id)
            ? { ...item, retryCount: retryCountUpdates.get(item.id) }
            : item
        );
      await writeOfflineQueue(nextQueue);
      return nextQueue.length;
    });

    return { syncedCount: succeededIds.size, remainingCount };
  } finally {
    isFlushing = false;
  }
}

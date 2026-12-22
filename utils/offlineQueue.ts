import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseDataService } from '@/services/supabase';
import { decryptWithKeyStore, encryptWithKeyStore } from '@/utils/localCache';

const LEGACY_QUEUE_KEY = 'alpha_eduhub_offline_write_queue_v1';
const QUEUE_KEY_PREFIX = 'alpha_eduhub_offline_write_queue_v2:';
const QUEUE_KEY_STORE_PREFIX = 'alpha_queue_key_v1_';
const MAX_RETRY_COUNT = 5;
const MAX_QUEUE_ITEMS = 100;

export class OfflineQueueFullError extends Error {
  constructor(maxItems = MAX_QUEUE_ITEMS) {
    super(`Offline queue is full (${maxItems} pending items). Please connect to sync before adding more.`);
    this.name = 'OfflineQueueFullError';
  }
}

let activeQueueScope: { tenantId: string | null; userId: string | null } = {
  tenantId: null,
  userId: null,
};

export function setOfflineQueueScope(tenantId: string | null, userId: string | null): void {
  activeQueueScope = {
    tenantId: tenantId ? tenantId.trim() : null,
    userId: userId ? userId.trim() : null,
  };
}

function getScopedQueueKey(): string | null {
  if (!activeQueueScope.tenantId || !activeQueueScope.userId) {
    return null;
  }
  return `${QUEUE_KEY_PREFIX}${activeQueueScope.tenantId}:${activeQueueScope.userId}`;
}

function getScopedCryptoKeyName(): string | null {
  if (!activeQueueScope.tenantId || !activeQueueScope.userId) {
    return null;
  }
  const safeTenant = activeQueueScope.tenantId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeUser = activeQueueScope.userId.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${QUEUE_KEY_STORE_PREFIX}${safeTenant}_${safeUser}`;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function computeMutationSignature(type: string, payload: unknown): string {
  return `${type}:${stableStringify(payload)}`;
}

function generateMutationId(): string {
  const bytes = new Uint8Array(8);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } })
    .crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }
  cryptoObj.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `mut-${Date.now()}-${hex}`;
}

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
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline') ||
    msg.includes('abort')
  );
}

export async function readOfflineQueue(): Promise<OfflineMutation[]> {
  try {
    const key = getScopedQueueKey();
    const cryptoKeyName = getScopedCryptoKeyName();
    if (!key || !cryptoKeyName) return [];
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const decrypted = await decryptWithKeyStore(raw, cryptoKeyName);
      if (!decrypted) return [];
      const parsed = JSON.parse(decrypted);
      return Array.isArray(parsed) ? (parsed as OfflineMutation[]) : [];
    }

    // One-time safe migration of legacy plaintext v1 queue items belonging to current institution
    const legacyRaw = await AsyncStorage.getItem(LEGACY_QUEUE_KEY);
    if (!legacyRaw) return [];
    const legacyParsed = JSON.parse(legacyRaw);
    if (!Array.isArray(legacyParsed) || legacyParsed.length === 0) {
      await AsyncStorage.removeItem(LEGACY_QUEUE_KEY);
      return [];
    }
    const migrated: OfflineMutation[] = [];
    const remaining: OfflineMutation[] = [];
    for (const item of legacyParsed as OfflineMutation[]) {
      const inst = String((item?.payload as any)?.institution_id || '');
      if (!inst || inst === activeQueueScope.tenantId) {
        migrated.push(item);
      } else {
        remaining.push(item);
      }
    }
    if (remaining.length > 0) {
      await AsyncStorage.setItem(LEGACY_QUEUE_KEY, JSON.stringify(remaining));
    } else {
      await AsyncStorage.removeItem(LEGACY_QUEUE_KEY);
    }
    if (migrated.length > 0) {
      await writeOfflineQueue(migrated);
    }
    return migrated;
  } catch {
    return [];
  }
}

async function writeOfflineQueue(items: OfflineMutation[]): Promise<void> {
  const key = getScopedQueueKey();
  const cryptoKeyName = getScopedCryptoKeyName();
  if (!key || !cryptoKeyName) return;
  if (items.length === 0) {
    await AsyncStorage.removeItem(key);
  } else {
    const encrypted = await encryptWithKeyStore(JSON.stringify(items), cryptoKeyName);
    await AsyncStorage.setItem(key, encrypted);
  }
}

export async function clearOfflineQueue(): Promise<void> {
  await withQueueLock(async () => {
    try {
      const scopedKey = getScopedQueueKey();
      if (scopedKey) {
        await AsyncStorage.removeItem(scopedKey);
      }
    } catch {
      // Ignore cleanup errors
    }
  });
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
    if (!getScopedQueueKey()) return 0;
    const current = await readOfflineQueue();
    const signature = computeMutationSignature(mutation.type, mutation.payload);
    if (current.some((item) => computeMutationSignature(item.type, item.payload) === signature)) {
      return current.length;
    }
    if (current.length >= MAX_QUEUE_ITEMS) {
      throw new OfflineQueueFullError(MAX_QUEUE_ITEMS);
    }
    const next: OfflineMutation[] = [
      ...current,
      {
        ...mutation,
        id: generateMutationId(),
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
  try {
    const queue = await withQueueLock(() => readOfflineQueue());
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }

    const succeededIds = new Set<string>();
    const droppedIds = new Set<string>();
    const retryCountUpdates = new Map<string, number>();

    for (const item of queue) {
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

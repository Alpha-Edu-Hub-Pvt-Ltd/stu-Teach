import AsyncStorage from '@react-native-async-storage/async-storage';
import { secureStorage } from '@/utils/storage';

const LAST_SEEN_KEY_PREFIX = 'alpha_edu_last_seen_notice_at_';
const memoryNoticeReadCache = new Map<string, number>();

function getStorageKey(userId?: string): string {
  const safeId = (userId || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${LAST_SEEN_KEY_PREFIX}${safeId}`;
}

export function clearNoticeReadMemoryCache(): void {
  memoryNoticeReadCache.clear();
}

export function parseNoticeTimestampMs(notice: {
  createdAt?: string;
  created_at?: string;
  date?: string;
}): number {
  const raw = notice.createdAt || notice.created_at || notice.date;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseTimestampValue(raw: string | null): number | null {
  if (!raw) return null;
  const asNumber = Number(raw);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function getLastSeenNoticeAt(userId?: string): Promise<number | null> {
  const key = getStorageKey(userId);
  const memHit = memoryNoticeReadCache.get(key);
  if (memHit !== undefined) {
    return memHit;
  }

  try {
    const asyncRaw = await AsyncStorage.getItem(key);
    const asyncParsed = parseTimestampValue(asyncRaw);
    if (asyncParsed !== null) {
      memoryNoticeReadCache.set(key, asyncParsed);
      return asyncParsed;
    }

    // Legacy migration from SecureStore if present
    const legacyRaw = await secureStorage.getItem(key);
    const legacyParsed = parseTimestampValue(legacyRaw);
    if (legacyParsed !== null) {
      memoryNoticeReadCache.set(key, legacyParsed);
      await AsyncStorage.setItem(key, String(legacyParsed));
      return legacyParsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function markNoticesSeen(
  userId?: string,
  notices?: Array<{ createdAt?: string; created_at?: string; date?: string }>
): Promise<number> {
  const key = getStorageKey(userId);
  const latestNoticeMs = (notices ?? []).reduce(
    (max, item) => Math.max(max, parseNoticeTimestampMs(item)),
    0
  );
  const seenAt = Math.max(Date.now(), latestNoticeMs);
  memoryNoticeReadCache.set(key, seenAt);
  try {
    await AsyncStorage.setItem(key, String(seenAt));
  } catch {
    // Ignore storage errors
  }
  return seenAt;
}

export function countUnreadNotices(
  notices: Array<{ createdAt?: string; created_at?: string; date?: string }>,
  lastSeenAtMs: number | null
): number {
  if (!notices.length) return 0;
  if (lastSeenAtMs === null) return notices.length;
  return notices.filter((n) => parseNoticeTimestampMs(n) > lastSeenAtMs).length;
}

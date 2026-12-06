import { secureStorage } from '@/utils/storage';

const LAST_SEEN_KEY_PREFIX = 'alpha_edu_last_seen_notice_at_';

function getStorageKey(userId?: string): string {
  const safeId = (userId || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${LAST_SEEN_KEY_PREFIX}${safeId}`;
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

export async function getLastSeenNoticeAt(userId?: string): Promise<number | null> {
  try {
    const raw = await secureStorage.getItem(getStorageKey(userId));
    if (!raw) return null;
    const asNumber = Number(raw);
    if (Number.isFinite(asNumber) && asNumber > 0) {
      return asNumber;
    }
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function markNoticesSeen(
  userId?: string,
  notices?: Array<{ createdAt?: string; created_at?: string; date?: string }>
): Promise<number> {
  const latestNoticeMs = (notices ?? []).reduce(
    (max, item) => Math.max(max, parseNoticeTimestampMs(item)),
    0
  );
  const seenAt = Math.max(Date.now(), latestNoticeMs);
  try {
    await secureStorage.setItem(getStorageKey(userId), String(seenAt));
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

/// <reference types="jest" />
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearNoticeReadMemoryCache,
  countUnreadNotices,
  getLastSeenNoticeAt,
  markNoticesSeen,
} from '@/utils/noticeReadState';
import { secureStorage } from '@/utils/storage';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

describe('noticeReadState', () => {
  beforeEach(async () => {
    clearNoticeReadMemoryCache();
    await AsyncStorage.removeItem('alpha_edu_last_seen_notice_at_user-1');
    await secureStorage.removeItem('alpha_edu_last_seen_notice_at_user-1');
  });

  it('treats all notices as unread before the user opens Notices', async () => {
    const notices = [
      { id: '1', createdAt: '2026-12-06T10:00:00.000Z' },
      { id: '2', createdAt: '2026-12-06T11:00:00.000Z' },
    ];
    const lastSeen = await getLastSeenNoticeAt('user-1');
    expect(lastSeen).toBeNull();
    expect(countUnreadNotices(notices, lastSeen)).toBe(2);
  });

  it('marks existing notices as seen and only counts newer arrivals as unread', async () => {
    const initial = [
      { id: '1', createdAt: '2026-12-06T10:00:00.000Z' },
      { id: '2', createdAt: '2026-12-06T11:00:00.000Z' },
    ];
    const seenAt = await markNoticesSeen('user-1', initial);
    const persisted = await getLastSeenNoticeAt('user-1');
    expect(persisted).toBe(seenAt);
    expect(countUnreadNotices(initial, persisted)).toBe(0);

    const withNewer = [
      ...initial,
      { id: '3', createdAt: new Date(seenAt + 60_000).toISOString() },
    ];
    expect(countUnreadNotices(withNewer, persisted)).toBe(1);
  });
});

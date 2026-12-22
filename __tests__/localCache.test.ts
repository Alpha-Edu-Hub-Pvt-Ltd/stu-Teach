/// <reference types="jest" />
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearAllLocalCache,
  fetchWithLocalFallback,
  readLocalCache,
  writeLocalCache,
} from '@/utils/localCache';

jest.mock('expo-secure-store', () => {
  const secureMap = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => secureMap.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, val: string) => {
      secureMap.set(key, val);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      secureMap.delete(key);
    }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((k) => store.delete(k));
    }),
    getAllKeys: jest.fn(async () => Array.from(store.keys())),
  };
});

describe('localCache utility', () => {
  beforeEach(async () => {
    await clearAllLocalCache();
    jest.clearAllMocks();
  });

  it('persists fresh results and falls back to cached snapshot when offline', async () => {
    const freshTimetable = [{ day: 'Monday', subject: 'Physics' }];

    const liveResult = await fetchWithLocalFallback('timetable:u1', async () => freshTimetable);
    expect(liveResult).toEqual(freshTimetable);

    const cached = await readLocalCache<typeof freshTimetable>('timetable:u1');
    expect(cached?.data).toEqual(freshTimetable);

    const rawStored = await AsyncStorage.getItem('alpha_eduhub_cache_v4:timetable:u1');
    expect(rawStored).toMatch(/^v4:[0-9a-f]{48}:[0-9a-f]+$/);
    expect(rawStored).not.toContain('Physics');

    const offlineResult = await fetchWithLocalFallback('timetable:u1', async () => {
      throw new Error('Network unreachable');
    });
    expect(offlineResult).toEqual(freshTimetable);
  });

  it('re-throws when network fails and no prior cache exists', async () => {
    await expect(
      fetchWithLocalFallback('uncached-key', async () => {
        throw new Error('Request failed');
      })
    ).rejects.toThrow('Request failed');
  });

  it('clears only cache-prefixed keys on logout', async () => {
    await AsyncStorage.setItem('unrelated_key', 'keep-me');
    await writeLocalCache('student-bundle:u1', { ok: true });

    await clearAllLocalCache();

    expect(await readLocalCache('student-bundle:u1')).toBeNull();
    expect(await AsyncStorage.getItem('unrelated_key')).toBe('keep-me');
  });
});

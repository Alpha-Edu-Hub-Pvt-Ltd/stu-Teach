import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = 'alpha_eduhub_cache_v1:';
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_CACHE_ENTRY_BYTES = 256 * 1024; // 256 KB per entry cap

interface CachedEntry<T> {
  data: T;
  updatedAt: number;
}

/**
 * Reads a JSON payload from AsyncStorage, returning null if absent or corrupted.
 */
export async function readLocalCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (parsed && typeof parsed === 'object' && 'data' in parsed) {
      if (
        typeof parsed.updatedAt === 'number' &&
        Date.now() - parsed.updatedAt > MAX_CACHE_AGE_MS
      ) {
        return null;
      }
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Writes a JSON payload to AsyncStorage, swallowing quota/serialization errors.
 */
export async function writeLocalCache<T>(key: string, data: T): Promise<void> {
  try {
    const payload: CachedEntry<T> = { data, updatedAt: Date.now() };
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_CACHE_ENTRY_BYTES) {
      return;
    }
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, serialized);
  } catch {
    // Ignore storage write errors (e.g. private browsing / quota)
  }
}

/**
 * Clears all locally cached query payloads (e.g. on logout or account switch).
 */
export async function clearAllLocalCache(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith(CACHE_PREFIX));
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Executes `fetcher()`. On success, persists the result locally.
 * On failure, falls back to the last persisted local snapshot if available;
 * otherwise re-throws so React Query enters `isError` state.
 */
export async function fetchWithLocalFallback<T>(
  cacheKey: string,
  fetcher: () => Promise<T>
): Promise<T> {
  try {
    const fresh = await fetcher();
    void writeLocalCache(cacheKey, fresh);
    return fresh;
  } catch (error) {
    const cached = await readLocalCache<T>(cacheKey);
    if (cached && cached.data !== undefined && cached.data !== null) {
      return cached.data;
    }
    throw error;
  }
}

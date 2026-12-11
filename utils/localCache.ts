import AsyncStorage from '@react-native-async-storage/async-storage';
import { secureStorage } from '@/utils/storage';

const CACHE_PREFIX = 'alpha_eduhub_cache_v2:';
const LEGACY_CACHE_PREFIX = 'alpha_eduhub_cache_v1:';
const CACHE_KEY_STORE = 'alpha_local_cache_key_v1';
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_CACHE_ENTRY_BYTES = 256 * 1024; // 256 KB per entry cap

let inMemoryCacheKey: Uint8Array | null = null;

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } })
    .crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function rotl32(v: number, c: number): number {
  return ((v << c) | (v >>> (32 - c))) >>> 0;
}

function quarterRound(s: Uint32Array, a: number, b: number, c: number, d: number): void {
  s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 16);
  s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 12);
  s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 8);
  s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 7);
}

function readLe32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function chacha20Block(key: Uint8Array, counter: number, nonce: Uint8Array): Uint8Array {
  const state = new Uint32Array(16);
  state[0] = 0x61707865;
  state[1] = 0x3320646e;
  state[2] = 0x79622d32;
  state[3] = 0x6b206574;
  for (let i = 0; i < 8; i++) state[4 + i] = readLe32(key, i * 4);
  state[12] = counter >>> 0;
  for (let i = 0; i < 3; i++) state[13 + i] = readLe32(nonce, i * 4);

  const working = new Uint32Array(state);
  for (let i = 0; i < 10; i++) {
    quarterRound(working, 0, 4, 8, 12);
    quarterRound(working, 1, 5, 9, 13);
    quarterRound(working, 2, 6, 10, 14);
    quarterRound(working, 3, 7, 11, 15);
    quarterRound(working, 0, 5, 10, 15);
    quarterRound(working, 1, 6, 11, 12);
    quarterRound(working, 2, 7, 8, 13);
    quarterRound(working, 3, 4, 9, 14);
  }

  const block = new Uint8Array(64);
  for (let i = 0; i < 16; i++) {
    const word = (working[i] + state[i]) >>> 0;
    block[i * 4] = word & 0xff;
    block[i * 4 + 1] = (word >>> 8) & 0xff;
    block[i * 4 + 2] = (word >>> 16) & 0xff;
    block[i * 4 + 3] = (word >>> 24) & 0xff;
  }
  return block;
}

function chacha20Xor(key: Uint8Array, nonce: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint8Array(input.length);
  for (let offset = 0, counter = 1; offset < input.length; offset += 64, counter++) {
    const keystream = chacha20Block(key, counter, nonce);
    const end = Math.min(64, input.length - offset);
    for (let i = 0; i < end; i++) {
      out[offset + i] = input[offset + i] ^ keystream[i];
    }
  }
  return out;
}

async function getOrCreateCacheKey(): Promise<Uint8Array> {
  if (inMemoryCacheKey && inMemoryCacheKey.length === 32) {
    return inMemoryCacheKey;
  }
  try {
    const existingHex = await secureStorage.getItem(CACHE_KEY_STORE);
    const parsed = existingHex ? hexToBytes(existingHex) : null;
    if (parsed && parsed.length === 32) {
      inMemoryCacheKey = parsed;
      return parsed;
    }
  } catch {
    // Fall through to generate a fresh key
  }
  const fresh = randomBytes(32);
  inMemoryCacheKey = fresh;
  try {
    await secureStorage.setItem(CACHE_KEY_STORE, bytesToHex(fresh));
  } catch {
    // Keep in-memory key for current session if SecureStore is unavailable
  }
  return fresh;
}

async function getExistingCacheKey(): Promise<Uint8Array | null> {
  if (inMemoryCacheKey && inMemoryCacheKey.length === 32) {
    return inMemoryCacheKey;
  }
  try {
    const existingHex = await secureStorage.getItem(CACHE_KEY_STORE);
    const parsed = existingHex ? hexToBytes(existingHex) : null;
    if (parsed && parsed.length === 32) {
      inMemoryCacheKey = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

interface CachedEntry<T> {
  data: T;
  updatedAt: number;
}

/**
 * Reads an encrypted JSON payload from AsyncStorage, returning null if absent, expired, or unreadable.
 */
export async function readLocalCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw || !raw.startsWith('v2:')) return null;
    const parts = raw.split(':');
    if (parts.length !== 3) return null;
    const nonce = hexToBytes(parts[1]);
    const cipherBytes = hexToBytes(parts[2]);
    if (!nonce || nonce.length !== 12 || !cipherBytes) return null;

    const cacheKey = await getExistingCacheKey();
    if (!cacheKey) return null;

    const plainBytes = chacha20Xor(cacheKey, nonce, cipherBytes);
    const decoded = new TextDecoder().decode(plainBytes);
    const parsed = JSON.parse(decoded) as CachedEntry<T>;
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
 * Encrypts and writes a JSON payload to AsyncStorage using a SecureStore-backed key.
 */
export async function writeLocalCache<T>(key: string, data: T): Promise<void> {
  try {
    const payload: CachedEntry<T> = { data, updatedAt: Date.now() };
    const serialized = JSON.stringify(payload);
    const plainBytes = new TextEncoder().encode(serialized);
    if (plainBytes.length > MAX_CACHE_ENTRY_BYTES) {
      return;
    }
    const cacheKey = await getOrCreateCacheKey();
    const nonce = randomBytes(12);
    const cipherBytes = chacha20Xor(cacheKey, nonce, plainBytes);
    await AsyncStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      `v2:${bytesToHex(nonce)}:${bytesToHex(cipherBytes)}`
    );
  } catch {
    // Ignore storage write errors (e.g. private browsing / quota)
  }
}

/**
 * Clears all locally cached query payloads and wipes the cache encryption key on logout.
 */
export async function clearAllLocalCache(): Promise<void> {
  inMemoryCacheKey = null;
  try {
    await secureStorage.removeItem(CACHE_KEY_STORE);
  } catch {
    // Ignore cleanup errors
  }
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter(
      (k) => k.startsWith(CACHE_PREFIX) || k.startsWith(LEGACY_CACHE_PREFIX)
    );
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Executes `fetcher()`. On success, persists the encrypted result locally.
 * On failure, falls back to the last persisted local snapshot if available;
 * otherwise re-throws so React Query enters `isError` state.
 */
export async function fetchWithLocalFallback<T>(
  cacheKey: string,
  fetcher: () => Promise<T>
): Promise<T> {
  try {
    const fresh = await fetcher();
    await writeLocalCache(cacheKey, fresh);
    return fresh;
  } catch (error) {
    const cached = await readLocalCache<T>(cacheKey);
    if (cached && cached.data !== undefined && cached.data !== null) {
      return cached.data;
    }
    throw error;
  }
}

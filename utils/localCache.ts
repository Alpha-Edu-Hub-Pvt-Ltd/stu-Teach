import AsyncStorage from '@react-native-async-storage/async-storage';
import { secureStorage } from '@/utils/storage';

const CACHE_PREFIX = 'alpha_eduhub_cache_v3:';
const LEGACY_CACHE_V2_PREFIX = 'alpha_eduhub_cache_v2:';
const LEGACY_CACHE_V1_PREFIX = 'alpha_eduhub_cache_v1:';
const CACHE_KEY_STORE = 'alpha_local_cache_key_v1';
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_CACHE_ENTRY_BYTES = 512 * 1024; // 512 KB per entry cap

let inMemoryCacheKey: Uint8Array | null = null;
let cacheGeneration = 0;

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Uint8Array(128).fill(255);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } })
    .crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(out);
    return out;
  }
  throw new Error('Secure CSPRNG (crypto.getRandomValues) is unavailable.');
}

function bytesToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  const chunks: string[] = [];
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < len;
    const hasB2 = i + 2 < len;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    chunks.push(
      B64_ALPHABET[(triplet >>> 18) & 63] +
        B64_ALPHABET[(triplet >>> 12) & 63] +
        (hasB1 ? B64_ALPHABET[(triplet >>> 6) & 63] : '=') +
        (hasB2 ? B64_ALPHABET[triplet & 63] : '=')
    );
  }
  return chunks.join('');
}

function base64ToBytes(b64: string): Uint8Array | null {
  const clean = b64.trim();
  const len = clean.length;
  if (!len || len % 4 !== 0) return null;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outLen = (len / 4) * 3 - pad;
  const out = new Uint8Array(outLen);
  let outIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);
    if (c0 > 127 || c1 > 127 || c2 > 127 || c3 > 127) return null;
    const v0 = B64_LOOKUP[c0];
    const v1 = B64_LOOKUP[c1];
    const v2 = c2 === 61 ? 0 : B64_LOOKUP[c2];
    const v3 = c3 === 61 ? 0 : B64_LOOKUP[c3];
    if (v0 === 255 || v1 === 255 || v2 === 255 || v3 === 255) return null;
    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < outLen) out[outIdx++] = (triplet >>> 16) & 255;
    if (outIdx < outLen) out[outIdx++] = (triplet >>> 8) & 255;
    if (outIdx < outLen) out[outIdx++] = triplet & 255;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  const hexChars = new Array<string>(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    hexChars[i] = bytes[i].toString(16).padStart(2, '0');
  }
  return hexChars.join('');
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

async function getOrCreateCacheKey(expectedGen: number): Promise<Uint8Array | null> {
  if (expectedGen !== cacheGeneration) return null;
  if (inMemoryCacheKey && inMemoryCacheKey.length === 32) {
    return inMemoryCacheKey;
  }
  try {
    const existingHex = await secureStorage.getItem(CACHE_KEY_STORE);
    if (expectedGen !== cacheGeneration) return null;
    const parsed = existingHex ? hexToBytes(existingHex) : null;
    if (parsed && parsed.length === 32) {
      inMemoryCacheKey = parsed;
      return parsed;
    }
  } catch {
    // Fall through to generate a fresh key
  }
  if (expectedGen !== cacheGeneration) return null;
  const fresh = randomBytes(32);
  inMemoryCacheKey = fresh;
  try {
    await secureStorage.setItem(CACHE_KEY_STORE, bytesToHex(fresh));
  } catch {
    // Keep in-memory key for current session if SecureStore is unavailable
  }
  return expectedGen === cacheGeneration ? fresh : null;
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

function isAuthOrPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { response?: { status?: number } }).response?.status;
  return status === 401 || status === 403;
}

interface CachedEntry<T> {
  data: T;
  updatedAt: number;
}

/**
 * Reads an encrypted JSON payload from AsyncStorage, returning null if absent, expired, or unreadable.
 * Automatically evicts expired entries and supports reading legacy v2 hex entries.
 */
export async function readLocalCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const v3Key = `${CACHE_PREFIX}${key}`;
    let storageKey = v3Key;
    let raw = await AsyncStorage.getItem(v3Key);
    if (!raw) {
      const v2Key = `${LEGACY_CACHE_V2_PREFIX}${key}`;
      raw = await AsyncStorage.getItem(v2Key);
      storageKey = v2Key;
    }
    if (!raw) return null;

    const parts = raw.split(':');
    if (parts.length !== 3) return null;

    let nonce: Uint8Array | null = null;
    let cipherBytes: Uint8Array | null = null;
    if (parts[0] === 'v3') {
      nonce = base64ToBytes(parts[1]);
      cipherBytes = base64ToBytes(parts[2]);
    } else if (parts[0] === 'v2') {
      nonce = hexToBytes(parts[1]);
      cipherBytes = hexToBytes(parts[2]);
    }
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
        void AsyncStorage.removeItem(storageKey).catch(() => {});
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
 * Encrypts and writes a JSON payload to AsyncStorage using a SecureStore-backed key
 * and compact Base64 encoding (33% smaller than hex). Aborts if session was cleared mid-write.
 */
export async function writeLocalCache<T>(key: string, data: T): Promise<void> {
  const startGen = cacheGeneration;
  try {
    const payload: CachedEntry<T> = { data, updatedAt: Date.now() };
    const serialized = JSON.stringify(payload);
    const plainBytes = new TextEncoder().encode(serialized);
    if (plainBytes.length > MAX_CACHE_ENTRY_BYTES) {
      return;
    }
    const cacheKey = await getOrCreateCacheKey(startGen);
    if (!cacheKey || startGen !== cacheGeneration) return;

    const nonce = randomBytes(12);
    const cipherBytes = chacha20Xor(cacheKey, nonce, plainBytes);
    if (startGen !== cacheGeneration) return;

    await AsyncStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      `v3:${bytesToBase64(nonce)}:${bytesToBase64(cipherBytes)}`
    );
  } catch {
    // Ignore storage write errors (e.g. private browsing / quota)
  }
}

/**
 * Clears all locally cached query payloads and wipes the cache encryption key on logout.
 */
export async function clearAllLocalCache(): Promise<void> {
  cacheGeneration += 1;
  inMemoryCacheKey = null;
  try {
    await secureStorage.removeItem(CACHE_KEY_STORE);
  } catch {
    // Ignore cleanup errors
  }
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter(
      (k) =>
        k.startsWith(CACHE_PREFIX) ||
        k.startsWith(LEGACY_CACHE_V2_PREFIX) ||
        k.startsWith(LEGACY_CACHE_V1_PREFIX)
    );
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Executes `fetcher()`. On success, persists the encrypted result in the background
 * without blocking UI return. On non-auth failure, falls back to the last persisted
 * local snapshot if available; never masks 401/403 auth errors.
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
    if (isAuthOrPermissionError(error)) {
      throw error;
    }
    const cached = await readLocalCache<T>(cacheKey);
    if (cached && cached.data !== undefined && cached.data !== null) {
      return cached.data;
    }
    throw error;
  }
}

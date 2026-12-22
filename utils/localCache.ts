import AsyncStorage from '@react-native-async-storage/async-storage';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { bytesToHex, bytesToUtf8, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { secureStorage } from '@/utils/storage';

const CACHE_PREFIX = 'alpha_eduhub_cache_v4:';
const LEGACY_CACHE_PREFIXES = ['alpha_eduhub_cache_v2:', 'alpha_eduhub_cache_v1:'] as const;
const CACHE_KEY_STORE = 'alpha_local_cache_key_v1';
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_CACHE_ENTRY_BYTES = 512 * 1024; // 512 KB per entry cap
const XCHACHA_NONCE_BYTES = 24;

const inMemoryKeys = new Map<string, Uint8Array>();

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } })
    .crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }
  cryptoObj.getRandomValues(out);
  return out;
}

function safeHexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  try {
    return hexToBytes(hex);
  } catch {
    return null;
  }
}

async function getOrCreateKey(storeKey: string): Promise<Uint8Array> {
  const cached = inMemoryKeys.get(storeKey);
  if (cached && cached.length === 32) {
    return cached;
  }
  try {
    const existingHex = await secureStorage.getItem(storeKey);
    const parsed = existingHex ? safeHexToBytes(existingHex) : null;
    if (parsed && parsed.length === 32) {
      inMemoryKeys.set(storeKey, parsed);
      return parsed;
    }
  } catch {
    // Fall through to generate a fresh key
  }
  const fresh = randomBytes(32);
  inMemoryKeys.set(storeKey, fresh);
  try {
    await secureStorage.setItem(storeKey, bytesToHex(fresh));
  } catch {
    // Keep caller-scoped key in memory if SecureStore is temporarily unavailable
  }
  return fresh;
}

async function getExistingKey(storeKey: string): Promise<Uint8Array | null> {
  const cached = inMemoryKeys.get(storeKey);
  if (cached && cached.length === 32) {
    return cached;
  }
  try {
    const existingHex = await secureStorage.getItem(storeKey);
    const parsed = existingHex ? safeHexToBytes(existingHex) : null;
    if (parsed && parsed.length === 32) {
      inMemoryKeys.set(storeKey, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

async function getOrCreateCacheKey(): Promise<Uint8Array> {
  return getOrCreateKey(CACHE_KEY_STORE);
}

async function getExistingCacheKey(): Promise<Uint8Array | null> {
  return getExistingKey(CACHE_KEY_STORE);
}

/**
 * Encrypts a UTF-8 string using audited XChaCha20-Poly1305 AEAD (@noble/ciphers).
 * Output format: `v4:<48-hex-nonce>:<hex(ciphertext || 16-byte Poly1305 tag)>`
 */
export async function encryptWithKeyStore(plaintext: string, storeKey: string): Promise<string> {
  const key = storeKey === CACHE_KEY_STORE
    ? await getOrCreateCacheKey()
    : await getOrCreateKey(storeKey);
  const nonce = randomBytes(XCHACHA_NONCE_BYTES);
  const sealed = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(plaintext));
  return `v4:${bytesToHex(nonce)}:${bytesToHex(sealed)}`;
}

/**
 * Decrypts and authenticates a `v4:` XChaCha20-Poly1305 AEAD payload.
 * Returns null if the key is missing, format is invalid, or Poly1305 tag verification fails.
 */
export async function decryptWithKeyStore(raw: string, storeKey: string): Promise<string | null> {
  try {
    if (!raw || !raw.startsWith('v4:')) return null;
    const parts = raw.split(':');
    if (parts.length !== 3) return null;
    const nonce = safeHexToBytes(parts[1]);
    const sealed = safeHexToBytes(parts[2]);
    if (!nonce || nonce.length !== XCHACHA_NONCE_BYTES || !sealed || sealed.length < 16) {
      return null;
    }
    const key = storeKey === CACHE_KEY_STORE
      ? await getExistingCacheKey()
      : await getExistingKey(storeKey);
    if (!key) return null;
    const plainBytes = xchacha20poly1305(key, nonce).decrypt(sealed);
    return bytesToUtf8(plainBytes);
  } catch {
    return null;
  }
}

export async function encryptLocalPayload(plaintext: string): Promise<string> {
  return encryptWithKeyStore(plaintext, CACHE_KEY_STORE);
}

export async function decryptLocalPayload(raw: string): Promise<string | null> {
  return decryptWithKeyStore(raw, CACHE_KEY_STORE);
}

interface CachedEntry<T> {
  data: T;
  updatedAt: number;
}

/**
 * Reads an AEAD-encrypted JSON payload from AsyncStorage, returning null if absent, expired, tampered, or unreadable.
 */
export async function readLocalCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const decoded = await decryptLocalPayload(raw);
    if (!decoded) return null;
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
 * Encrypts with XChaCha20-Poly1305 AEAD and writes a JSON payload to AsyncStorage using a SecureStore-backed key.
 */
export async function writeLocalCache<T>(key: string, data: T): Promise<void> {
  try {
    const payload: CachedEntry<T> = { data, updatedAt: Date.now() };
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_CACHE_ENTRY_BYTES) {
      return;
    }
    const encrypted = await encryptLocalPayload(serialized);
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, encrypted);
  } catch {
    // Ignore storage write errors (e.g. private browsing / quota)
  }
}

/**
 * Clears all locally cached query payloads (including legacy v1/v2 prefixes) and wipes the query cache key on logout.
 * Does NOT wipe user-scoped pending offline mutation queue keys, which use separate per-user SecureStore keys.
 */
export async function clearAllLocalCache(): Promise<void> {
  inMemoryKeys.delete(CACHE_KEY_STORE);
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
        LEGACY_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))
    );
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Executes `fetcher()`. On success, persists the AEAD-encrypted result locally.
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

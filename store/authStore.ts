import { create } from 'zustand';
import { setApiCredentials } from '@/services/api';
import { setSupabaseClaimToken as setClientSupabaseClaimToken } from '@/services/supabase';
import { UserSession } from '@/types/api';
import { clearAllLocalCache } from '@/utils/localCache';
import { clearOfflineQueue } from '@/utils/offlineQueue';
import { clearNoticeReadMemoryCache } from '@/utils/noticeReadState';
import { secureStorage } from '@/utils/storage';

const sessionCleanupHandlers = new Set<() => Promise<void> | void>();

export function registerSessionCleanup(handler: () => Promise<void> | void): void {
  sessionCleanupHandlers.add(handler);
}

const STORAGE_KEYS = {
  TOKEN: 'alpha_edu_token',
  TENANT_ID: 'alpha_edu_tenant_id',
  USER: 'alpha_edu_user',
  SUPABASE_CLAIM: 'alpha_edu_supabase_claim',
} as const;

function decodeBase64(input: string): string {
  if (typeof globalThis.atob === 'function') {
    return globalThis.atob(input);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  let i = 0;
  while (i < input.length) {
    const enc1 = chars.indexOf(input.charAt(i++));
    const enc2 = chars.indexOf(input.charAt(i++));
    const enc3 = chars.indexOf(input.charAt(i++));
    const enc4 = chars.indexOf(input.charAt(i++));
    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;
    output += String.fromCharCode(chr1);
    if (enc3 !== 64 && enc3 !== -1) output += String.fromCharCode(chr2);
    if (enc4 !== 64 && enc4 !== -1) output += String.fromCharCode(chr3);
  }
  return output;
}

function isTokenExpired(token: string, expectedParts: 2 | 3): boolean {
  const parts = token.split('.');
  if (parts.length !== expectedParts) return false;
  const payloadPart = expectedParts === 3 ? parts[1] : parts[0];
  try {
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = decodeBase64(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return Date.now() >= payload.exp * 1000;
    }
  } catch {
    return false;
  }
  return false;
}

function isJwtExpired(token: string): boolean {
  return isTokenExpired(token, 3);
}

function isClaimExpired(token: string): boolean {
  return isTokenExpired(token, 2) || isTokenExpired(token, 3);
}

interface AuthState {
  token: string | null;
  supabaseClaimToken: string | null;
  user: UserSession | null;
  isHydrated: boolean;
  persistSession: boolean;
  setSession: (
    token: string,
    user: UserSession,
    supabaseClaimToken?: string | null,
    persistSession?: boolean
  ) => Promise<void>;
  setSupabaseClaimToken: (claimToken: string | null) => Promise<void>;
  hydrateSession: () => Promise<void>;
  clearSession: () => Promise<void>;
  markPasswordChanged: (newToken?: string) => Promise<void>;
  hasDismissedPasswordReminder: boolean;
  dismissPasswordReminder: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  supabaseClaimToken: null,
  user: null,
  isHydrated: false,
  persistSession: true,
  hasDismissedPasswordReminder: false,

  dismissPasswordReminder: () => set({ hasDismissedPasswordReminder: true }),

  setSession: async (token, user, supabaseClaimToken = null, persistSession = true) => {
    setApiCredentials(token, user.tenantId);
    setClientSupabaseClaimToken(supabaseClaimToken ?? null);
    set({
      token,
      user,
      persistSession,
      supabaseClaimToken: supabaseClaimToken ?? null,
      hasDismissedPasswordReminder: false,
    });
    if (!persistSession) {
      await Promise.all([
        secureStorage.removeItem(STORAGE_KEYS.TOKEN),
        secureStorage.removeItem(STORAGE_KEYS.TENANT_ID),
        secureStorage.removeItem(STORAGE_KEYS.USER),
        secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM),
      ]);
      return;
    }
    const writes: Promise<void>[] = [
      secureStorage.setItem(STORAGE_KEYS.TOKEN, token),
      secureStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user)),
    ];
    if (supabaseClaimToken) {
      writes.push(secureStorage.setItem(STORAGE_KEYS.SUPABASE_CLAIM, supabaseClaimToken));
    } else {
      writes.push(secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM));
    }
    await Promise.all(writes);
  },

  setSupabaseClaimToken: async (claimToken) => {
    setClientSupabaseClaimToken(claimToken);
    set({ supabaseClaimToken: claimToken });
    if (!get().persistSession) return;
    if (claimToken) {
      await secureStorage.setItem(STORAGE_KEYS.SUPABASE_CLAIM, claimToken);
    } else {
      await secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM);
    }
  },

  hydrateSession: async () => {
    try {
      const [token, userJson, claimToken] = await Promise.all([
        secureStorage.getItem(STORAGE_KEYS.TOKEN),
        secureStorage.getItem(STORAGE_KEYS.USER),
        secureStorage.getItem(STORAGE_KEYS.SUPABASE_CLAIM),
      ]);

      if (token && userJson) {
        const user = JSON.parse(userJson) as UserSession;
        const normalizedRole = String(user?.role || '').toUpperCase();
        const hasValidSession =
          !isJwtExpired(token) &&
          Boolean(user?.userId) &&
          Boolean(user?.tenantId) &&
          (normalizedRole === 'STUDENT' ||
            normalizedRole === 'TEACHER' ||
            normalizedRole === 'FACULTY' ||
            normalizedRole === 'DRIVER');

        if (!hasValidSession) {
          await get().clearSession();
          set({ isHydrated: true });
          return;
        }

        const validClaimToken =
          claimToken && !isClaimExpired(claimToken) ? claimToken : null;
        if (claimToken && !validClaimToken) {
          void secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM);
        }

        setApiCredentials(token, user.tenantId);
        setClientSupabaseClaimToken(validClaimToken);
        set({
          token,
          user,
          persistSession: true,
          supabaseClaimToken: validClaimToken,
          isHydrated: true,
        });
        return;
      }
    } catch {
      // Fall through to clean unauthenticated state on corrupt storage
    }

    setApiCredentials(null, null);
    setClientSupabaseClaimToken(null);
    set({ token: null, supabaseClaimToken: null, user: null, isHydrated: true });
  },

  clearSession: async () => {
    setApiCredentials(null, null);
    setClientSupabaseClaimToken(null);
    clearNoticeReadMemoryCache();
    set({
      token: null,
      supabaseClaimToken: null,
      user: null,
      persistSession: true,
      hasDismissedPasswordReminder: false,
    });
    await Promise.all([
      secureStorage.removeItem(STORAGE_KEYS.TOKEN),
      secureStorage.removeItem(STORAGE_KEYS.TENANT_ID),
      secureStorage.removeItem(STORAGE_KEYS.USER),
      secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM),
      clearAllLocalCache(),
      clearOfflineQueue(),
      ...Array.from(sessionCleanupHandlers).map((fn) => Promise.resolve(fn())),
    ]);
  },

  markPasswordChanged: async (newToken?: string) => {
    const currentUser = get().user;
    if (!currentUser) return;
    const updatedUser: UserSession = {
      ...currentUser,
      mustChangePassword: false,
    };
    const nextToken = newToken || get().token;
    const shouldPersist = get().persistSession;
    if (newToken) {
      setApiCredentials(newToken, currentUser.tenantId);
    }
    set({
      user: updatedUser,
      hasDismissedPasswordReminder: true,
      ...(newToken ? { token: newToken } : {}),
    });
    if (shouldPersist) {
      await Promise.all([
        secureStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedUser)),
        ...(nextToken && newToken
          ? [secureStorage.setItem(STORAGE_KEYS.TOKEN, nextToken)]
          : []),
      ]);
    }
  },
}));

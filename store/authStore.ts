import { create } from 'zustand';
import { setApiCredentials } from '@/services/api';
import { setSupabaseClaimToken as setClientSupabaseClaimToken } from '@/services/supabase';
import { UserSession } from '@/types/api';
import { clearAllLocalCache } from '@/utils/localCache';
import { clearOfflineQueue } from '@/utils/offlineQueue';
import { clearNoticeReadMemoryCache } from '@/utils/noticeReadState';
import { assignmentRepo } from '@/features/assignments';
import { secureStorage } from '@/utils/storage';

const STORAGE_KEYS = {
  TOKEN: 'alpha_edu_token',
  TENANT_ID: 'alpha_edu_tenant_id',
  USER: 'alpha_edu_user',
  SUPABASE_CLAIM: 'alpha_edu_supabase_claim',
} as const;

interface AuthState {
  token: string | null;
  supabaseClaimToken: string | null;
  user: UserSession | null;
  isHydrated: boolean;
  setSession: (
    token: string,
    user: UserSession,
    supabaseClaimToken?: string | null,
    persistSession?: boolean
  ) => Promise<void>;
  setSupabaseClaimToken: (claimToken: string | null) => Promise<void>;
  hydrateSession: () => Promise<void>;
  clearSession: () => Promise<void>;
  markPasswordChanged: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  supabaseClaimToken: null,
  user: null,
  isHydrated: false,

  setSession: async (token, user, supabaseClaimToken = null, persistSession = true) => {
    setApiCredentials(token, user.tenantId);
    setClientSupabaseClaimToken(supabaseClaimToken ?? null);
    set({ token, user, supabaseClaimToken: supabaseClaimToken ?? null });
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
        setApiCredentials(token, user.tenantId);
        setClientSupabaseClaimToken(claimToken ?? null);
        set({
          token,
          user,
          supabaseClaimToken: claimToken ?? null,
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
    set({ token: null, supabaseClaimToken: null, user: null });
    await Promise.all([
      secureStorage.removeItem(STORAGE_KEYS.TOKEN),
      secureStorage.removeItem(STORAGE_KEYS.TENANT_ID),
      secureStorage.removeItem(STORAGE_KEYS.USER),
      secureStorage.removeItem(STORAGE_KEYS.SUPABASE_CLAIM),
      clearAllLocalCache(),
      clearOfflineQueue(),
      assignmentRepo.clearCache(),
    ]);
  },

  markPasswordChanged: async () => {
    const currentUser = get().user;
    if (!currentUser) return;
    const updatedUser: UserSession = {
      ...currentUser,
      mustChangePassword: false,
    };
    set({ user: updatedUser });
    await secureStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedUser));
  },
}));

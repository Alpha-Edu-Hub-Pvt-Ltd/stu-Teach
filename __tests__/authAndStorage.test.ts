/// <reference types="jest" />
import * as SecureStore from 'expo-secure-store';
import {
  apiClient,
  getApiErrorMessage,
  setApiCredentials,
  setUnauthorizedHandler,
} from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { secureStorage } from '@/utils/storage';
import { normalizeExternalUrl } from '@/utils/url';

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
  setItemAsync: jest.fn((key: string, val: string) => {
    mockStore.set(key, val);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    mockStore.delete(key);
    return Promise.resolve();
  }),
}));

jest.mock('expo-constants', () => ({
  expoConfig: { version: '1.0.0' },
}));

jest.mock('@/services/supabase', () => ({
  setSupabaseClaimToken: jest.fn(),
}));

describe('secureStorage & useAuthStore', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    useAuthStore.setState({
      token: null,
      supabaseClaimToken: null,
      user: null,
      isHydrated: false,
    });
  });

  it('reads, writes, and deletes values through SecureStore on native', async () => {
    await secureStorage.setItem('k1', 'secret-val');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('k1', 'secret-val');
    expect(await secureStorage.getItem('k1')).toBe('secret-val');

    await secureStorage.removeItem('k1');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('k1');
    expect(await secureStorage.getItem('k1')).toBeNull();
  });

  it('persists, hydrates, updates, and clears auth session + supabase claim token', async () => {
    const sampleUser = {
      userId: 'user-1',
      tenantId: 'inst-1',
      role: 'STUDENT' as const,
      email: 'student@alphaeduhub.in',
      firstName: 'Aarav',
      lastName: 'Sharma',
      avatarUrl: null,
      mustChangePassword: true,
    };

    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const payloadB64 = Buffer.from(JSON.stringify({ exp: futureExp })).toString('base64url');
    const syntheticJwt = `eyJhbGciOiJIUzI1NiJ9.${payloadB64}.sig`;
    const syntheticClaim = `${payloadB64}.hmac`;

    await useAuthStore
      .getState()
      .setSession(syntheticJwt, sampleUser, syntheticClaim);

    expect(useAuthStore.getState().token).toBe(syntheticJwt);
    expect(useAuthStore.getState().supabaseClaimToken).toBe(syntheticClaim);

    await useAuthStore.getState().markPasswordChanged();
    expect(useAuthStore.getState().user?.mustChangePassword).toBe(false);

    useAuthStore.setState({
      token: null,
      supabaseClaimToken: null,
      user: null,
      isHydrated: false,
    });
    await useAuthStore.getState().hydrateSession();

    expect(useAuthStore.getState().isHydrated).toBe(true);
    expect(useAuthStore.getState().token).toBe(syntheticJwt);
    expect(useAuthStore.getState().supabaseClaimToken).toBe(syntheticClaim);
    expect(useAuthStore.getState().user?.email).toBe('student@alphaeduhub.in');

    await useAuthStore.getState().clearSession();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().supabaseClaimToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();

    // Ephemeral session (keepSignedIn = false) stays in memory without persisting
    await useAuthStore
      .getState()
      .setSession(syntheticJwt, sampleUser, syntheticClaim, false);
    expect(useAuthStore.getState().token).toBe(syntheticJwt);
    useAuthStore.setState({ token: null, supabaseClaimToken: null, user: null, isHydrated: false });
    await useAuthStore.getState().hydrateSession();
    expect(useAuthStore.getState().token).toBeNull();
  });
});

describe('apiClient security & error helpers', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('injects mobile client platform header and credentials on requests', async () => {
    setApiCredentials('bearer-abc', 'tenant-xyz');
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ ok: true }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await apiClient.get('/api/institution/notices', { params: { limit: 10 } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain('/api/institution/notices?limit=10');
    expect(init.headers['x-client-platform']).toBe('mobile');
    expect(init.headers.Authorization).toBe('Bearer bearer-abc');
    expect(init.headers['x-institution-id']).toBe('tenant-xyz');
  });

  it('invokes unauthorized handler on 401 except for login attempts', async () => {
    const onUnauth = jest.fn();
    setUnauthorizedHandler(onUnauth);
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers(),
      text: async () => JSON.stringify({ error: 'Unauthorized' }),
    }) as unknown as typeof fetch;

    await expect(apiClient.post('/api/auth/login', {})).rejects.toBeDefined();
    expect(onUnauth).not.toHaveBeenCalled();

    await expect(apiClient.post('/api/auth/change-password', {})).rejects.toBeDefined();
    expect(onUnauth).not.toHaveBeenCalled();

    await expect(apiClient.get('/api/institution/notices')).rejects.toBeDefined();
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });

  it('purges expired JWT sessions during hydrateSession', async () => {
    const expiredPayload = btoa(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 })
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const expiredJwt = `hdr.${expiredPayload}.sig`;

    await useAuthStore.getState().setSession(
      expiredJwt,
      {
        userId: 'STU-1',
        tenantId: 'inst-1',
        role: 'STUDENT',
        email: '26101@alphaeduhub.in',
        firstName: 'Ansh',
        lastName: 'Verma',
        avatarUrl: null,
        mustChangePassword: false,
      },
      null,
      true
    );

    useAuthStore.setState({ token: null, user: null, isHydrated: false });
    await useAuthStore.getState().hydrateSession();

    expect(useAuthStore.getState().isHydrated).toBe(true);
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('extracts friendly error strings cleanly', () => {
    expect(getApiErrorMessage(new Error('Custom failure'))).toBe('Custom failure');
    expect(getApiErrorMessage(null, 'Fallback msg')).toBe('Fallback msg');
  });

  it('normalizes http/https URLs and rejects unsafe URI schemes', () => {
    expect(normalizeExternalUrl('https://example.com/file.pdf')).toBe('https://example.com/file.pdf');
    expect(normalizeExternalUrl('http://example.com/file.pdf')).toBe('http://example.com/file.pdf');
    expect(normalizeExternalUrl('drive.google.com/file/d/123')).toBe('https://drive.google.com/file/d/123');
    expect(normalizeExternalUrl('   ')).toBe('');
    expect(normalizeExternalUrl('javascript:alert(1)')).toBe('');
    expect(normalizeExternalUrl('intent://scan/#Intent;end')).toBe('');
    expect(normalizeExternalUrl('file:///etc/passwd')).toBe('');
    expect(normalizeExternalUrl('tel:+911234567890')).toBe('');
  });
});

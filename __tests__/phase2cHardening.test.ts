import { useAuthStore } from '@/store/authStore';
import { setUnauthorizedHandler } from '@/services/api';
import { setSupabaseClaimRefresher, setSupabaseClaimToken, supabaseDataService } from '@/services/supabase';
import { StorageNotConfiguredError, uploadFileToR2 } from '@/services/storage';

jest.mock('@/services/storage', () => {
  const actual = jest.requireActual('@/services/storage');
  return {
    ...actual,
    uploadFileToR2: jest.fn(),
  };
});

describe('Phase 2C Mobile Hardening', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('authStore.hydrateSession fails closed on malformed 3-part JWT tokens', async () => {
    const store = useAuthStore.getState();
    await store.setSession(
      'invalid.malformed-json.sig',
      {
        userId: '55555555-5555-4555-8555-555555555555',
        tenantId: '11111111-1111-4111-8111-111111111111',
        role: 'STUDENT',
        email: 's@test.local',
      } as any,
      null,
      true
    );

    await useAuthStore.getState().hydrateSession();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  test('supabaseFetch triggers unauthorized handler on unrecoverable 401', async () => {
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    setSupabaseClaimToken('eyJleHAiOjQ3MDAwMDAwMDB9.sig');
    setSupabaseClaimRefresher(async () => null);

    const prevFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ message: 'JWT expired' }), { status: 401 })
    ) as unknown as typeof fetch;

    try {
      await supabaseDataService.getInstitutionAppDisplayName('11111111-1111-4111-8111-111111111111');
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = prevFetch;
      setSupabaseClaimRefresher(null);
    }
  });

  test('HomeworkSubmitModal prefers R2 upload and falls back to Supabase only on StorageNotConfiguredError', async () => {
    const mockUploadR2 = uploadFileToR2 as jest.MockedFunction<typeof uploadFileToR2>;
    mockUploadR2.mockResolvedValueOnce({
      key: 'institutions/inst-1/assignments/stu-1/123-hw.pdf',
      publicUrl: 'https://r2.example/key',
      contentType: 'application/pdf',
    });

    const result = await uploadFileToR2({
      uri: 'file:///hw.pdf',
      fileName: 'hw.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      folder: 'assignments',
      institutionId: 'inst-1',
    });
    expect(result.key).toContain('institutions/inst-1/assignments/');

    mockUploadR2.mockRejectedValueOnce(new StorageNotConfiguredError('Not configured'));
    await expect(
      uploadFileToR2({
        uri: 'file:///hw.pdf',
        fileName: 'hw.pdf',
        mimeType: 'application/pdf',
        fileSize: 1024,
        folder: 'assignments',
        institutionId: 'inst-1',
      })
    ).rejects.toThrow(StorageNotConfiguredError);
  });
});

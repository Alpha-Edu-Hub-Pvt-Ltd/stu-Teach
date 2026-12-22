import { apiClient } from '@/services/api';
import { extractSupabaseStudyMaterialRef, resolveDownloadableFileUrl } from '@/services/storage';
import { supabaseDataService } from '@/services/supabase';

describe('Phase 2C.2 Storage Privacy Hardening (Mobile)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('resolveDownloadableFileUrl routes legacy public Supabase URLs and study-materials refs to /api/storage/supabase-sign', async () => {
    const legacyUrl = 'https://proj.supabase.co/storage/v1/object/public/study-materials/inst-1/123-notes.pdf';
    expect(extractSupabaseStudyMaterialRef(legacyUrl)).toBe(legacyUrl);
    expect(extractSupabaseStudyMaterialRef('study-materials/inst-1/123-notes.pdf')).toBe(
      'study-materials/inst-1/123-notes.pdf'
    );

    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        signedUrl: 'https://proj.supabase.co/storage/v1/object/sign/study-materials/inst-1/123-notes.pdf?token=abc',
      },
      status: 200,
    });

    const resolved = await resolveDownloadableFileUrl(legacyUrl);
    expect(getSpy).toHaveBeenCalledWith('/api/storage/supabase-sign', {
      params: { ref: legacyUrl },
    });
    expect(resolved).toContain('/storage/v1/object/sign/study-materials/');
  });

  test('resolveDownloadableFileUrl preserves R2 presign resolution', async () => {
    const r2Key = 'institutions/inst-1/documents/123-notes.pdf';
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        downloadUrl: 'https://r2.example/signed-get',
      },
      status: 200,
    });

    const resolved = await resolveDownloadableFileUrl(r2Key);
    expect(getSpy).toHaveBeenCalledWith('/api/storage/presign', {
      params: { key: r2Key },
    });
    expect(resolved).toBe('https://r2.example/signed-get');
  });

  test('uploadStudyMaterialFile rejects unsupported MIME types and oversized files', async () => {
    await expect(
      supabaseDataService.uploadStudyMaterialFile({
        uri: 'file:///malware.exe',
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        fileSize: 1024,
        institutionId: 'inst-1',
      })
    ).rejects.toThrow(/Unsupported file type|not configured/i);

    await expect(
      supabaseDataService.uploadStudyMaterialFile({
        uri: 'file:///huge.pdf',
        fileName: 'huge.pdf',
        mimeType: 'application/pdf',
        fileSize: 30 * 1024 * 1024,
        institutionId: 'inst-1',
      })
    ).rejects.toThrow(/25 MB|not configured/i);
  });
});

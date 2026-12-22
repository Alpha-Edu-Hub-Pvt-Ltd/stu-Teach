import { Linking, Platform } from 'react-native';
import { apiClient, getApiErrorMessage, isApiError } from '@/services/api';
import { normalizeExternalUrl } from '@/utils/url';

export type R2PresignFolder =
  | 'documents'
  | 'assignments'
  | 'logos'
  | 'reports'
  | 'receipts'
  | 'avatars';

export const ALLOWED_R2_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  csv: 'text/csv',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const R2_KEY_PATTERN =
  /^\/?(institutions\/[^/]+\/(documents|assignments|logos|reports|receipts|avatars)\/.+)$/i;

/**
 * Resolves a presign-compatible MIME type from explicit MIME metadata or file extension.
 */
export function resolveR2ContentType(fileName: string, mimeType?: string | null): string {
  const normalized = (mimeType || '').trim().toLowerCase().split(';')[0].trim();
  const MIME_ALIASES: Record<string, string> = {
    'image/jpg': 'image/jpeg',
    'application/x-pdf': 'application/pdf',
    'application/mspowerpoint': 'application/vnd.ms-powerpoint',
    'application/powerpoint': 'application/vnd.ms-powerpoint',
    'application/x-mspowerpoint': 'application/vnd.ms-powerpoint',
    'application/x-msexcel': 'application/vnd.ms-excel',
    'application/x-msword': 'application/msword',
  };
  const aliased = MIME_ALIASES[normalized] || normalized;

  if (ALLOWED_R2_CONTENT_TYPES.has(aliased)) {
    return aliased;
  }

  const extMatch = fileName.trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  const extMime = extMatch ? EXTENSION_MIME_MAP[extMatch[1]] : undefined;
  if (extMime && ALLOWED_R2_CONTENT_TYPES.has(extMime)) {
    return extMime;
  }

  throw new Error(
    'Unsupported file type. Allowed formats: PDF, PPT, PPTX, DOC, DOCX, XLS, XLSX, CSV, TXT, PNG, JPG, WEBP.'
  );
}

/**
 * Extracts a tenant-scoped R2 object key from a raw DB key or unsigned R2 endpoint URL.
 */
export function extractR2ObjectKey(rawUrlOrKey: string): string | null {
  const trimmed = rawUrlOrKey.trim();
  if (!trimmed) return null;

  const directMatch = trimmed.match(R2_KEY_PATTERN);
  if (directMatch) {
    return directMatch[1].replace(/^\/+/, '');
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const isR2Host = parsed.hostname.endsWith('.r2.cloudflarestorage.com');
      const isAlreadySigned = parsed.searchParams.has('X-Amz-Signature');
      if (isR2Host && !isAlreadySigned) {
        const idx = parsed.pathname.indexOf('/institutions/');
        if (idx >= 0) {
          return decodeURIComponent(parsed.pathname.slice(idx + 1));
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export class StorageNotConfiguredError extends Error {
  constructor(message = 'Object storage is not configured.') {
    super(message);
    this.name = 'StorageNotConfiguredError';
  }
}

export interface R2UploadResult {
  key: string;
  publicUrl: string | null;
  contentType: string;
}

export const MAX_R2_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB limit matching /api/storage/presign

/**
 * Uploads a local file directly to Cloudflare R2 using a backend-signed PUT URL
 * and returns the tenant-scoped object `key` to persist in database records.
 */
export async function uploadFileToR2(params: {
  uri: string;
  fileName: string;
  mimeType?: string | null;
  fileSize?: number | null;
  folder?: R2PresignFolder;
  institutionId?: string;
}): Promise<R2UploadResult> {
  if (typeof params.fileSize === 'number' && params.fileSize > MAX_R2_UPLOAD_BYTES) {
    throw new Error('File exceeds the 25 MB maximum upload limit.');
  }
  const contentType = resolveR2ContentType(params.fileName, params.mimeType);
  const folder = params.folder ?? 'documents';

  let presignRes;
  try {
    presignRes = await apiClient.post<{
      success?: boolean;
      uploadUrl?: string;
      key?: string;
      publicUrl?: string | null;
      error?: string;
    }>('/api/storage/presign', {
      folder,
      filename: params.fileName,
      contentType,
      ...(typeof params.fileSize === 'number' && params.fileSize > 0
        ? { fileSize: params.fileSize }
        : {}),
      ...(params.institutionId ? { institutionId: params.institutionId } : {}),
    });
  } catch (err) {
    if (isApiError(err) && err.response?.status === 503) {
      throw new StorageNotConfiguredError(getApiErrorMessage(err));
    }
    throw new Error(getApiErrorMessage(err, 'Unable to initialize file upload.'));
  }

  const uploadUrl = presignRes.data?.uploadUrl;
  const key = presignRes.data?.key;
  if (!presignRes.data?.success || !uploadUrl || !key) {
    throw new Error(presignRes.data?.error || 'Upload URL generation failed.');
  }

  let uploadedViaNativeStream = false;
  if (Platform.OS !== 'web' && process.env.NODE_ENV !== 'test') {
    try {
      // Stream binary directly from disk on iOS/Android to avoid buffering 25 MB in JS RAM
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('expo-file-system') as typeof import('expo-file-system');
      if (fs?.File && fs?.UploadTask && fs?.UploadType) {
        const fileHandle = new fs.File(params.uri);
        const task = new fs.UploadTask(fileHandle, uploadUrl, {
          httpMethod: 'PUT',
          uploadType: fs.UploadType.BINARY_CONTENT,
          headers: {
            'Content-Type': contentType,
          },
        });
        try {
          const uploadResult = await task.uploadAsync();
          if (uploadResult.status < 200 || uploadResult.status >= 300) {
            throw new Error(
              `Cloud storage upload failed (${uploadResult.status}). Please try again.`
            );
          }
          uploadedViaNativeStream = true;
        } finally {
          task.release?.();
        }
      }
    } catch (nativeErr) {
      if (
        nativeErr instanceof Error &&
        nativeErr.message.startsWith('Cloud storage upload failed')
      ) {
        throw nativeErr;
      }
      // Fall back to fetch+blob if native FileSystem module is unavailable
    }
  }

  if (!uploadedViaNativeStream) {
    const localFileResponse = await fetch(params.uri);
    const binaryBody = await localFileResponse.blob();
    if (typeof binaryBody?.size === 'number' && binaryBody.size > MAX_R2_UPLOAD_BYTES) {
      throw new Error('File exceeds the 25 MB maximum upload limit.');
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 30000) : null;
    let putResponse: Response;
    try {
      putResponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: binaryBody,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('File upload timed out. Please check your internet connection.');
      }
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    if (!putResponse.ok) {
      throw new Error(`Cloud storage upload failed (${putResponse.status}). Please try again.`);
    }
  }

  return {
    key,
    publicUrl: presignRes.data?.publicUrl ?? null,
    contentType,
  };
}

export function extractSupabaseStudyMaterialRef(rawUrlOrKey: string): string | null {
  const trimmed = String(rawUrlOrKey || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('study-materials/')) return trimmed;
  if (/\/storage\/v1\/object\/(?:public|authenticated|sign)\/study-materials\/[^?#]+/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Resolves an R2 object key (via GET /api/storage/presign), a Supabase study-materials
 * URL/ref (via GET /api/storage/supabase-sign), or an external http(s) URL into a safe download URL.
 */
export async function resolveDownloadableFileUrl(rawUrlOrKey: string): Promise<string> {
  const r2Key = extractR2ObjectKey(rawUrlOrKey);
  if (r2Key) {
    const res = await apiClient.get<{
      success?: boolean;
      downloadUrl?: string;
      error?: string;
    }>('/api/storage/presign', {
      params: { key: r2Key },
    });
    const signedUrl = res.data?.downloadUrl
      ? normalizeExternalUrl(res.data.downloadUrl)
      : '';
    if (!res.data?.success || !signedUrl) {
      throw new Error(res.data?.error || 'Unable to generate secure download link.');
    }
    return signedUrl;
  }

  const supabaseRef = extractSupabaseStudyMaterialRef(rawUrlOrKey);
  if (supabaseRef) {
    const res = await apiClient.get<{
      success?: boolean;
      signedUrl?: string;
      error?: string;
    }>('/api/storage/supabase-sign', {
      params: { ref: supabaseRef },
    });
    const signedUrl = res.data?.signedUrl
      ? normalizeExternalUrl(res.data.signedUrl)
      : '';
    if (!res.data?.success || !signedUrl) {
      throw new Error(res.data?.error || 'Unable to generate secure download link.');
    }
    return signedUrl;
  }

  const safeUrl = normalizeExternalUrl(rawUrlOrKey);
  if (!safeUrl) {
    throw new Error('Only valid http:// or https:// links can be opened.');
  }
  return safeUrl;
}

/**
 * Resolves and opens an R2 object key or safe external URL in the system handler.
 */
export async function openStoredOrExternalFile(rawUrlOrKey: string): Promise<void> {
  const targetUrl = await resolveDownloadableFileUrl(rawUrlOrKey);
  await Linking.openURL(targetUrl);
}

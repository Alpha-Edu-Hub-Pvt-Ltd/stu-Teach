import Constants from 'expo-constants';
import { Platform } from 'react-native';

const extraApiUrl = (
  Constants.expoConfig?.extra as { apiUrl?: string } | undefined
)?.apiUrl;
const RAW_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  extraApiUrl ||
  'https://alphaeduhub.in'
).trim();
const API_BASE_URL =
  !__DEV__ &&
  RAW_API_BASE_URL.startsWith('http://') &&
  !RAW_API_BASE_URL.includes('localhost') &&
  !RAW_API_BASE_URL.includes('127.0.0.1')
    ? RAW_API_BASE_URL.replace(/^http:\/\//, 'https://')
    : RAW_API_BASE_URL;

let authToken: string | null = null;
let authTenantId: string | null = null;
let lastCredentialSetAt = 0;
let onUnauthorizedCallback: (() => void) | null = null;

/**
 * Updates in-memory credentials attached to every outgoing API request.
 */
export function setApiCredentials(token: string | null, tenantId: string | null) {
  authToken = token;
  authTenantId = tenantId;
  lastCredentialSetAt = token ? Date.now() : 0;
}

/**
 * Registers a callback invoked when the backend returns 401 Unauthorized.
 */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

export interface ApiRequestConfig {
  params?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  timeout?: number;
}

export interface ApiResponse<T = unknown> {
  data: T;
  status?: number;
  headers?: Record<string, string>;
}

export interface ApiErrorShape {
  isApiError?: boolean;
  isAxiosError?: boolean;
  code?: string;
  config?: { url?: string };
  response?: {
    status: number;
    data?: unknown;
    headers?: Record<string, string>;
  };
}

export class ApiError extends Error implements ApiErrorShape {
  readonly isApiError = true;
  readonly isAxiosError = true;
  readonly code?: string;
  readonly config?: { url?: string };
  readonly response?: {
    status: number;
    data?: unknown;
    headers?: Record<string, string>;
  };

  constructor(
    message: string,
    options?: {
      code?: string;
      url?: string;
      status?: number;
      data?: unknown;
      headers?: Record<string, string>;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = options?.code;
    this.config = options?.url ? { url: options.url } : undefined;
    if (options?.status !== undefined) {
      this.response = {
        status: options.status,
        data: options.data,
        headers: options.headers,
      };
    }
  }
}

export function isApiError(error: unknown): error is ApiErrorShape & Error {
  if (error instanceof ApiError) return true;
  if (error && typeof error === 'object') {
    const candidate = error as ApiErrorShape;
    return candidate.isApiError === true || candidate.isAxiosError === true;
  }
  return false;
}

function buildUrl(
  url: string,
  params?: Record<string, string | number | boolean | null | undefined>
): string {
  const base = url.startsWith('http://') || url.startsWith('https://')
    ? url
    : `${API_BASE_URL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;

  if (!params) return base;
  const entries = Object.entries(params).filter(
    ([, val]) => val !== undefined && val !== null
  );
  if (entries.length === 0) return base;

  const qs = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return base.includes('?') ? `${base}&${qs}` : `${base}?${qs}`;
}

function normalizeHeaders(headers?: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) return result;
  headers.forEach((value, key) => {
    result[key.toLowerCase()] = value;
  });
  return result;
}

function isAuthEndpoint(url: string): boolean {
  return (
    url.includes('/api/auth/login') ||
    url.includes('/api/auth/logout') ||
    url.includes('/api/auth/mobile-claim') ||
    url.includes('/api/auth/change-password') ||
    url.includes('/api/auth/forgot-password') ||
    url.includes('/api/auth/reset-password') ||
    url.includes('/api/notifications/register') ||
    url.includes('/api/monitoring/mobile-crash')
  );
}

function isRetryableGetFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const apiErr = err as { code?: string; response?: { status?: number } };
  const status = apiErr.response?.status;
  if (typeof status === 'number') {
    return status === 502 || status === 503 || status === 504 || status === 429;
  }
  return true;
}

async function requestOnce<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  data?: unknown,
  config?: ApiRequestConfig
): Promise<ApiResponse<T>> {
  const fullUrl = buildUrl(url, config?.params);
  const timeoutMs = config?.timeout ?? 15000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-client-platform': 'mobile',
    ...(config?.headers ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (authTenantId) {
    headers['x-institution-id'] = authTenantId;
  }

  let res: Response;
  let rawText = '';
  try {
    res = await fetch(fullUrl, {
      method,
      headers,
      credentials: 'omit',
      body:
        method === 'GET' || method === 'DELETE' || data === undefined
          ? undefined
          : JSON.stringify(data),
      signal: controller.signal,
    });
    rawText = await res.text().catch(() => '');
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Check your internet connection.', {
        code: 'ECONNABORTED',
        url,
      });
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error. Please verify your internet connection.',
      { url }
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const responseHeaders = normalizeHeaders(res.headers);
  let parsedData: unknown = undefined;
  if (rawText) {
    try {
      parsedData = JSON.parse(rawText);
    } catch {
      parsedData = rawText;
    }
  }

  if (!res.ok) {
    const isFreshLoginWindow = lastCredentialSetAt > 0 && Date.now() - lastCredentialSetAt < 3000;
    if (res.status === 401 && !isAuthEndpoint(url) && !isFreshLoginWindow) {
      onUnauthorizedCallback?.();
    }
    const errBody = parsedData as
      | { error?: string; message?: string; detail?: string; msg?: string }
      | undefined;
    const msg =
      (errBody && typeof errBody === 'object'
        ? errBody.error || errBody.message || errBody.detail || errBody.msg
        : undefined) || `Request failed with status ${res.status}`;
    throw new ApiError(msg, {
      status: res.status,
      data: parsedData,
      headers: responseHeaders,
      url,
    });
  }

  return {
    data: parsedData as T,
    status: res.status,
    headers: responseHeaders,
  };
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  data?: unknown,
  config?: ApiRequestConfig
): Promise<ApiResponse<T>> {
  const maxRetries = method === 'GET' ? 2 : 0;
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await requestOnce<T>(method, url, data, config);
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !isRetryableGetFailure(err)) {
        throw err;
      }
      const backoffMs = 120 * (attempt + 1) + Math.floor(Math.random() * 60);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
  throw lastError;
}

export const apiClient = {
  get<T = unknown>(url: string, config?: ApiRequestConfig): Promise<ApiResponse<T>> {
    return request<T>('GET', url, undefined, config);
  },
  post<T = unknown>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<ApiResponse<T>> {
    return request<T>('POST', url, data, config);
  },
  put<T = unknown>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<ApiResponse<T>> {
    return request<T>('PUT', url, data, config);
  },
  patch<T = unknown>(url: string, data?: unknown, config?: ApiRequestConfig): Promise<ApiResponse<T>> {
    return request<T>('PATCH', url, data, config);
  },
  delete<T = unknown>(url: string, config?: ApiRequestConfig): Promise<ApiResponse<T>> {
    return request<T>('DELETE', url, undefined, config);
  },
};

/**
 * Extracts Retry-After delay (in seconds) from an HTTP 429 response, falling back cleanly.
 */
export function getRetryAfterSeconds(error: unknown, fallbackSeconds = 10): number {
  if (!isApiError(error) || !error.response) return fallbackSeconds;
  const headerVal =
    error.response.headers?.['retry-after'] ??
    error.response.headers?.['Retry-After'];
  if (typeof headerVal === 'number' && Number.isFinite(headerVal) && headerVal > 0) {
    return Math.ceil(headerVal);
  }
  if (typeof headerVal === 'string') {
    const numeric = Number(headerVal.trim());
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.ceil(numeric);
    }
    const parsedMs = Date.parse(headerVal);
    if (!Number.isNaN(parsedMs)) {
      const diffSec = Math.ceil((parsedMs - Date.now()) / 1000);
      if (diffSec > 0) return diffSec;
    }
  }
  const bodyCooldown = (error.response.data as { cooldownSeconds?: unknown } | undefined)
    ?.cooldownSeconds;
  if (typeof bodyCooldown === 'number' && Number.isFinite(bodyCooldown) && bodyCooldown > 0) {
    return Math.ceil(bodyCooldown);
  }
  return fallbackSeconds;
}

/**
 * Extracts a human-readable error message from an API error or unknown failure.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as
      | { error?: string; message?: string; detail?: string; msg?: string }
      | undefined;
    if (data && typeof data === 'object') {
      if (data.error) return data.error;
      if (data.message) return data.message;
      if (data.detail) return data.detail;
      if (data.msg) return data.msg;
    }
    if (status === 429) {
      return 'Too many attempts. Please wait a few seconds before trying again.';
    }
    if (status === 403) {
      return 'Request blocked by security policy. Please try again.';
    }
    if (status === 503) {
      return 'Server is temporarily busy. Please try again shortly.';
    }
    if (error.code === 'ECONNABORTED') return 'Request timed out. Check your internet connection.';
    if (!error.response) return 'Network error. Please verify your internet connection.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

/**
 * Reports sanitized client exceptions to the backend telemetry log without throwing.
 */
export async function reportMobileCrash(payload: {
  message: string;
  stack?: string;
  screen?: string;
  userId?: string;
  institutionId?: string;
}): Promise<void> {
  try {
    await apiClient.post(
      '/api/monitoring/mobile-crash',
      {
        message: payload.message.slice(0, 500),
        stack: (payload.stack || '').slice(0, 2000),
        screen: payload.screen || 'unknown',
        platform: Platform.OS,
        appVersion: Constants.expoConfig?.version || '1.0.0',
        userId: payload.userId || 'anonymous',
        institutionId: payload.institutionId || '',
      },
      { timeout: 5000 }
    );
  } catch {
    // Telemetry reporting must never throw or disrupt app recovery
  }
}

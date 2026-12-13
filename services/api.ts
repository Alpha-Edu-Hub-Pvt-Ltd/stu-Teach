import axios, { AxiosError, AxiosInstance } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://alphaeduhub.in';

let authToken: string | null = null;
let authTenantId: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

/**
 * Updates in-memory credentials attached to every outgoing API request.
 */
export function setApiCredentials(token: string | null, tenantId: string | null) {
  authToken = token;
  authTenantId = tenantId;
}

/**
 * Registers a callback invoked when the backend returns 401 Unauthorized.
 */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'x-client-platform': 'mobile',
  },
});

apiClient.interceptors.request.use((config) => {
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  if (authTenantId) {
    config.headers['x-institution-id'] = authTenantId;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; message?: string }>) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url ?? '';

    // Do not trigger global logout on auth endpoints themselves (e.g. wrong current password)
    const isAuthEndpoint =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/change-password') ||
      requestUrl.includes('/api/auth/forgot-password') ||
      requestUrl.includes('/api/auth/reset-password');
    if (status === 401 && !isAuthEndpoint) {
      onUnauthorizedCallback?.();
    }

    return Promise.reject(error);
  }
);

/**
 * Extracts Retry-After delay (in seconds) from an HTTP 429 response, falling back cleanly.
 */
export function getRetryAfterSeconds(error: unknown, fallbackSeconds = 10): number {
  if (!axios.isAxiosError(error) || !error.response) return fallbackSeconds;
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
 * Extracts a human-readable error message from an Axios error or unknown failure.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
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

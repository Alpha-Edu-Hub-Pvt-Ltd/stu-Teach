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
 * Extracts a human-readable error message from an Axios error or unknown failure.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: string; message?: string; detail?: string; msg?: string }
      | undefined;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (data?.detail) return data.detail;
    if (data?.msg) return data.msg;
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

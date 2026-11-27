import axios, { AxiosError, AxiosInstance } from 'axios';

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

    // Do not trigger global logout on failed login attempts themselves
    if (status === 401 && !requestUrl.includes('/api/auth/login')) {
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
    const data = error.response?.data as { error?: string; message?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (error.code === 'ECONNABORTED') return 'Request timed out. Check your internet connection.';
    if (!error.response) return 'Network error. Please verify your internet connection.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

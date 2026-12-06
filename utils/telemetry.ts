import * as Sentry from '@sentry/react-native';
import { reportMobileCrash } from '@/services/api';

let initialized = false;

export function initTelemetry(): void {
  if (initialized) return;
  initialized = true;

  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  Sentry.init({
    dsn: dsn || undefined,
    enabled: Boolean(dsn),
    environment: process.env.EXPO_PUBLIC_APP_ENV || 'production',
    tracesSampleRate: 0.2,
    attachStacktrace: true,
    enableNativeFramesTracking: true,
  });
}

export function captureAppError(
  error: unknown,
  context: {
    screen: string;
    userId?: string;
    institutionId?: string;
    isFatal?: boolean;
    extraStack?: string;
  }
): void {
  const errObj = error instanceof Error ? error : new Error(String(error));

  if (process.env.EXPO_PUBLIC_SENTRY_DSN?.trim()) {
    Sentry.withScope((scope) => {
      scope.setTag('screen', context.screen);
      if (context.userId) scope.setUser({ id: context.userId });
      if (context.institutionId) scope.setTag('institution_id', context.institutionId);
      if (context.isFatal) scope.setLevel('fatal');
      if (context.extraStack) scope.setExtra('componentStack', context.extraStack);
      Sentry.captureException(errObj);
    });
  }

  void reportMobileCrash({
    message: `${context.isFatal ? '[FATAL] ' : ''}${errObj.message}`,
    stack: context.extraStack
      ? `${errObj.stack || ''}\n${context.extraStack}`
      : errObj.stack,
    screen: context.screen,
    userId: context.userId,
    institutionId: context.institutionId,
  });
}

export const wrapWithTelemetry = Sentry.wrap;

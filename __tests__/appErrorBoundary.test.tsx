/// <reference types="jest" />
jest.mock('expo-constants', () => ({
  expoConfig: { version: '1.0.0' },
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('lucide-react-native', () => ({
  AlertTriangle: 'AlertTriangle',
  RotateCcw: 'RotateCcw',
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

import { AppErrorBoundary } from '@/components/ui/AppErrorBoundary';
import { apiClient } from '@/services/api';

describe('AppErrorBoundary', () => {
  it('derives error state cleanly when a child throws', () => {
    const nextState = AppErrorBoundary.getDerivedStateFromError(
      new Error('Unexpected null pointer')
    );
    expect(nextState).toEqual({
      hasError: true,
      message: 'Unexpected null pointer',
    });
  });

  it('reports component crashes through telemetry API without throwing', () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValue({ data: { success: true } });
    const instance = new AppErrorBoundary({ children: null });
    instance.componentDidCatch(new Error('Render crash'), {
      componentStack: 'at AcademicScreen',
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/api/monitoring/mobile-crash',
      expect.objectContaining({
        message: 'Render crash',
        screen: 'AppErrorBoundary',
      }),
      { timeout: 5000 }
    );
  });
});

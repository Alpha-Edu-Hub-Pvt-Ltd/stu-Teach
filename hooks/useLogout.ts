import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { authService } from '@/services/auth';
import { assignmentRepo } from '@/features/assignments';
import { useAuthStore } from '@/store/authStore';
import { haptics } from '@/utils/haptics';

export function useLogout() {
  const clearSession = useAuthStore((s) => s.clearSession);
  const queryClient = useQueryClient();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    void haptics.impact('medium');

    try {
      // Allow server logout a brief window without blocking the user if offline/slow
      await Promise.race([
        authService.logout(),
        new Promise<void>((resolve) => setTimeout(resolve, 600)),
      ]);
      await clearSession();
      await assignmentRepo.clearCache();
      queryClient.clear();
      router.replace('/(auth)/login');
    } finally {
      setIsLoggingOut(false);
    }
  }, [clearSession, isLoggingOut, queryClient]);

  return { logout, isLoggingOut };
}

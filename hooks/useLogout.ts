import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export function useLogout() {
  const clearSession = useAuthStore((s) => s.clearSession);
  const queryClient = useQueryClient();

  return async () => {
    await authService.logout();
    await clearSession();
    queryClient.clear();
    router.replace('/(auth)/login');
  };
}

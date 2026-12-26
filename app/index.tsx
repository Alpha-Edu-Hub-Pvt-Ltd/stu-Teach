import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';

export default function IndexScreen() {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  if (!token || !user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user.role === 'DRIVER') {
    return <Redirect href={'/(driver)/(tabs)/home' as never} />;
  }

  if (user.role === 'TEACHER') {
    return <Redirect href="/(teacher)/(tabs)/home" />;
  }

  return <Redirect href="/(student)/(tabs)/home" />;
}

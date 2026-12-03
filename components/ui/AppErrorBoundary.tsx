import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import { reportMobileCrash } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level React error boundary providing graceful recovery UI and non-blocking crash telemetry.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const user = useAuthStore.getState().user;
    void reportMobileCrash({
      message: error?.message || 'Unknown React boundary error',
      stack: `${error?.stack || ''}\n${info?.componentStack || ''}`,
      screen: 'AppErrorBoundary',
      userId: user?.userId,
      institutionId: user?.tenantId,
    });
  }

  private handleRecover = () => {
    this.setState({ hasError: false, message: '' });
    try {
      const user = useAuthStore.getState().user;
      if (user?.role === 'TEACHER') {
        router.replace('/(teacher)/(tabs)/home');
      } else if (user) {
        router.replace('/(student)/(tabs)/home');
      } else {
        router.replace('/(auth)/login');
      }
    } catch {
      // Recovery state reset still clears the error boundary
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <AlertTriangle size={28} color="#DC2626" />
          </View>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.subtitle} numberOfLines={4}>
            {this.state.message}
          </Text>
          <Pressable onPress={this.handleRecover} style={styles.retryBtn}>
            <RotateCcw size={16} color="#FFFFFF" />
            <Text style={styles.retryText}>Recover &amp; Continue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0066FF',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { RotateCcw, WifiOff } from 'lucide-react-native';
import { haptics } from '@/utils/haptics';

interface QueryErrorBannerProps {
  message?: string;
  onRetry: () => void;
  isRetrying?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Compact, centered offline / failed-fetch retry card for data-backed screens.
 */
export function QueryErrorBanner({
  message = 'Unable to connect',
  onRetry,
  isRetrying = false,
  style,
}: QueryErrorBannerProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconWrap}>
        <WifiOff size={18} color="#DC2626" strokeWidth={2.2} />
      </View>
      <Text style={styles.title}>{message}</Text>
      <Pressable
        onPress={() => {
          if (isRetrying) return;
          void haptics.selection();
          onRetry();
        }}
        disabled={isRetrying}
        accessibilityRole="button"
        accessibilityLabel={message}
        style={({ pressed }) => [
          styles.retryPill,
          pressed && styles.containerPressed,
        ]}
      >
        {isRetrying ? (
          <ActivityIndicator size="small" color="#DC2626" />
        ) : (
          <>
            <RotateCcw size={13} color="#DC2626" strokeWidth={2.4} />
            <Text style={styles.retryText}>Retry</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginVertical: 12,
  },
  containerPressed: {
    opacity: 0.85,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#991B1B',
    textAlign: 'center',
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
    minWidth: 88,
  },
  retryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
});

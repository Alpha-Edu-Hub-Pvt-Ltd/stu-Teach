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
 * Compact offline / failed-fetch retry banner for data-backed screens.
 */
export function QueryErrorBanner({
  message = 'Unable to load — Tap to Retry',
  onRetry,
  isRetrying = false,
  style,
}: QueryErrorBannerProps) {
  return (
    <Pressable
      onPress={() => {
        if (isRetrying) return;
        void haptics.selection();
        onRetry();
      }}
      accessibilityRole="button"
      accessibilityLabel={message}
      style={({ pressed }) => [
        styles.container,
        pressed && styles.containerPressed,
        style,
      ]}
    >
      <View style={styles.iconWrap}>
        <WifiOff size={16} color="#DC2626" strokeWidth={2.2} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>{message}</Text>
        <Text style={styles.subtitle}>Check your connection and try again.</Text>
      </View>
      <View style={styles.retryPill}>
        {isRetrying ? (
          <ActivityIndicator size="small" color="#DC2626" />
        ) : (
          <RotateCcw size={14} color="#DC2626" strokeWidth={2.4} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  containerPressed: {
    opacity: 0.85,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#B91C1C',
    marginTop: 2,
  },
  retryPill: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

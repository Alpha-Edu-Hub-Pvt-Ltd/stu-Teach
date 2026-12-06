import React, { useEffect } from 'react';
import {
  Animated,
  DimensionValue,
  StyleProp,
  StyleSheet,
  useAnimatedValue,
  View,
  ViewStyle,
} from 'react-native';

interface SkeletonBlockProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = 8,
  style,
}: SkeletonBlockProps) {
  const opacity = useAnimatedValue(0.45);

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: '#E2E8F0',
          opacity,
        },
        style,
      ]}
    />
  );
}

export function SkeletonCard({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.row}>
        <SkeletonBlock width={72} height={20} borderRadius={6} />
        <SkeletonBlock width={54} height={14} borderRadius={6} />
      </View>
      <SkeletonBlock width="82%" height={17} borderRadius={6} style={{ marginTop: 10 }} />
      <SkeletonBlock width="100%" height={12} borderRadius={6} style={{ marginTop: 8 }} />
      <SkeletonBlock width="68%" height={12} borderRadius={6} style={{ marginTop: 6 }} />
    </View>
  );
}

export function SkeletonList({
  count = 4,
  style,
}: {
  count?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={`skeleton-${idx}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});

import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';

interface InlineRingLoaderProps {
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Subtle, 60fps native-driven circular arc loader for inline metric values.
 */
export function InlineRingLoader({
  size = 18,
  strokeWidth = 2.2,
  color = '#0066FF',
  trackColor = 'rgba(148, 163, 184, 0.25)',
  style,
}: InlineRingLoaderProps) {
  const [spinAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 750,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      })
    );
    loop.start();
    return () => loop.stop();
  }, [spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View
      style={[
        {
          height: 22,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: strokeWidth,
          borderColor: trackColor,
          borderTopColor: color,
          borderRightColor: color,
          transform: [{ rotate: spin }],
        }}
      />
    </View>
  );
}

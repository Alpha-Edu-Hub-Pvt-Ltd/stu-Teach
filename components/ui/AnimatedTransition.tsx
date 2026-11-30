import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Platform,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native';

export interface AnimatedTransitionProps extends ViewProps {
  duration?: number;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right' | 'none';
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * Lightweight, silky smooth entrance animation component.
 * Uses native driver on iOS & Android for 60/120fps animations.
 */
export function AnimatedTransition({
  duration = 280,
  delay = 0,
  direction = 'up',
  distance = 16,
  style,
  children,
  ...rest
}: AnimatedTransitionProps) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translate] = useState(() => new Animated.Value(distance));

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.spring(translate, {
          toValue: 0,
          tension: 180,
          friction: 12,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }, delay);

    return () => clearTimeout(timer);
  }, [delay, duration, opacity, translate]);

  const transformStyle = useMemo(() => {
    switch (direction) {
      case 'up':
        return [{ translateY: translate }];
      case 'down':
        return [
          {
            translateY: translate.interpolate({
              inputRange: [0, distance],
              outputRange: [0, -distance],
            }),
          },
        ];
      case 'left':
        return [{ translateX: translate }];
      case 'right':
        return [
          {
            translateX: translate.interpolate({
              inputRange: [0, distance],
              outputRange: [0, -distance],
            }),
          },
        ];
      case 'none':
      default:
        return [];
    }
  }, [direction, distance, translate]);

  return (
    <Animated.View
      {...rest}
      style={[
        style,
        {
          opacity,
          transform: transformStyle,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

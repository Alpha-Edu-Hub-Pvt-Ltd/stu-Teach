import React, { useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { HapticType, haptics } from '@/utils/haptics';

const AnimatedComponent = Animated.createAnimatedComponent(Pressable);

export interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: HapticType | 'none';
  enableHaptics?: boolean;
  activeOpacity?: number;
  children?: React.ReactNode;
}

/**
 * Ultra-responsive tactile pressable component.
 * Features native-driven spring scale mechanics with integrated haptics.
 * Gives every tap, button, and card a tactile, high-end physical feedback.
 */
export function AnimatedPressable({
  style,
  scaleTo = 0.96,
  haptic = 'none',
  enableHaptics = false,
  activeOpacity = 0.82,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: AnimatedPressableProps) {
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));

  const handlePressIn = (event: GestureResponderEvent) => {
    if (disabled) return;

    if (enableHaptics && haptic !== 'none') {
      void haptics.trigger(haptic);
    }

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        tension: 300,
        friction: 12,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacityAnim, {
        toValue: activeOpacity,
        duration: 80,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    onPressIn?.(event);
  };

  const handlePressOut = (event: GestureResponderEvent) => {
    if (disabled) return;

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 220,
        friction: 11,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 120,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    onPressOut?.(event);
  };

  return (
    <AnimatedComponent
      {...rest}
      android_ripple={
        Platform.OS === 'android'
          ? (rest.android_ripple ?? {
              color: 'rgba(15, 23, 42, 0.08)',
              foreground: true,
            })
          : undefined
      }
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={[
        style,
        {
          transform: [{ scale: scaleAnim }],
          opacity: opacityAnim,
        },
      ]}
    >
      {children}
    </AnimatedComponent>
  );
}

/**
 * Animated Card with built-in spring scale and tactile response.
 */
export function AnimatedCard({
  style,
  scaleTo = 0.97,
  haptic = 'light',
  children,
  ...props
}: AnimatedPressableProps) {
  return (
    <AnimatedPressable
      scaleTo={scaleTo}
      haptic={haptic}
      style={[styles.cardBase, style]}
      {...props}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  cardBase: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
  },
});

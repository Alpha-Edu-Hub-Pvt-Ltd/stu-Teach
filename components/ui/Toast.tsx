import React, { useEffect } from 'react';
import { Animated, Text, View, useAnimatedValue } from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';

interface ToastProps {
  visible: boolean;
  message: string;
}

export function SuccessToast({ visible, message }: ToastProps) {
  const opacity = useAnimatedValue(0);
  const translateY = useAnimatedValue(-16);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      opacity.setValue(0);
      translateY.setValue(-16);
    }
  }, [opacity, translateY, visible]);

  if (!visible) return null;

  return (
    <Animated.View
      style={{
        opacity,
        transform: [{ translateY }],
        zIndex: 9999,
        elevation: 20,
      }}
      pointerEvents="none"
      className="absolute top-14 left-5 right-5 z-50 items-center"
    >
      <View className="w-full max-w-[420px] flex-row items-center rounded-2xl bg-emerald-600 px-4 py-3.5 shadow-lg">
        <CheckCircle2 size={20} color="#FFFFFF" strokeWidth={2.4} />
        <Text className="ml-2.5 flex-1 text-sm font-bold text-white">
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

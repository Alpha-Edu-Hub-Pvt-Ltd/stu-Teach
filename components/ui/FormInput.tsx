import React, { useState } from 'react';
import { Pressable, Text, TextInput, TextInputProps, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';

interface FormInputProps extends TextInputProps {
  leftIcon: React.ReactNode;
  error?: string;
  isPassword?: boolean;
}

export function FormInput({
  leftIcon,
  error,
  isPassword = false,
  ...textInputProps
}: FormInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const borderClass = error
    ? 'border-red-500'
    : isFocused
      ? 'border-[#0066FF]'
      : 'border-slate-200';

  return (
    <View className="w-full">
      <View
        className={`h-14 flex-row items-center rounded-full border bg-white px-4 ${borderClass}`}
      >
        <View className="mr-3">{leftIcon}</View>
        <TextInput
          className="flex-1 text-[15px] text-slate-900"
          placeholderTextColor="#64748B"
          secureTextEntry={isPassword && !showPassword}
          onFocus={(e) => {
            setIsFocused(true);
            textInputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            textInputProps.onBlur?.(e);
          }}
          {...textInputProps}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setShowPassword((prev) => !prev)}
            hitSlop={10}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            className="ml-2 p-1"
          >
            {showPassword ? (
              <Eye size={20} color="#475569" />
            ) : (
              <EyeOff size={20} color="#475569" />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text className="mt-1.5 pl-4 text-xs font-medium text-red-500">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

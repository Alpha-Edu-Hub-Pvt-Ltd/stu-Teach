import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useBrandTheme } from '@/components/ui/BrandTheme';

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
  const theme = useBrandTheme();
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.inputContainer,
          isFocused && { borderColor: theme.primary },
          Boolean(error) && styles.inputError,
        ]}
      >
        <View style={styles.leftIconBox}>{leftIcon}</View>
        <TextInput
          style={styles.textInput}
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
        {isPassword && (
          <Pressable
            onPress={() => setShowPassword((prev) => !prev)}
            hitSlop={10}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            style={styles.eyeBtn}
          >
            {showPassword ? (
              <Eye size={20} color="#475569" />
            ) : (
              <EyeOff size={20} color="#475569" />
            )}
          </Pressable>
        )}
      </View>
      {Boolean(error) && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  inputContainer: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
  },
  inputFocused: {
    borderColor: '#0066FF',
  },
  inputError: {
    borderColor: '#EF4444',
  },
  leftIconBox: {
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
  },
  eyeBtn: {
    marginLeft: 8,
    padding: 4,
  },
  errorText: {
    marginTop: 6,
    paddingLeft: 16,
    fontSize: 12,
    fontWeight: '500',
    color: '#EF4444',
  },
});

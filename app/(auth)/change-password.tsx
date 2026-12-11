import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, KeyRound, Lock } from 'lucide-react-native';
import { FormInput } from '@/components/ui/FormInput';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[0-9]/, 'Include at least one number')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword !== data.oldPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export default function ChangePasswordScreen() {
  const user = useAuthStore((s) => s.user);
  const markPasswordChanged = useAuthStore((s) => s.markPasswordChanged);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    if (!user?.email) {
      setServerError('Account email is missing. Please sign in again.');
      return;
    }
    setServerError(null);
    try {
      const res = await authService.changePassword({
        email: user.email,
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      });

      if (!res.success) {
        setServerError(res.error || 'Could not update password.');
        return;
      }

      await markPasswordChanged(res.token);
      if (router.canGoBack()) {
        router.back();
      } else if (user.role === 'TEACHER') {
        router.replace('/(teacher)/(tabs)/home');
      } else {
        router.replace('/(student)/(tabs)/home');
      }
    } catch (error) {
      setServerError(getApiErrorMessage(error));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-[440px] self-center flex-1 px-6 pt-8 pb-8 justify-between">
            <View>
              <View className="flex-row items-center justify-between mb-4">
                <Pressable
                  onPress={() =>
                    router.canGoBack()
                      ? router.back()
                      : router.replace(
                          user?.role === 'TEACHER'
                            ? '/(teacher)/(tabs)/home'
                            : '/(student)/(tabs)/home'
                        )
                  }
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  className="w-10 h-10 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
                  accessibilityLabel="Back"
                >
                  <ArrowLeft size={20} color="#334155" />
                </Pressable>
              </View>

              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-blue-50">
                <KeyRound size={28} color="#0066FF" />
              </View>

              <Text className="mt-5 text-[26px] font-extrabold text-slate-900">
                Update your password
              </Text>
              <Text className="mt-2 text-[15px] leading-5 text-slate-500">
                For your security, please set a new password before continuing
                to Alphyn.
              </Text>

              {serverError ? (
                <View className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
                  <Text className="text-sm font-medium text-red-700">
                    {serverError}
                  </Text>
                </View>
              ) : null}

              <View className="mt-6 gap-3.5">
                <Controller
                  control={control}
                  name="oldPassword"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <FormInput
                      leftIcon={<Lock size={20} color="#334155" />}
                      placeholder="Current / Temporary Password"
                      isPassword
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.oldPassword?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="newPassword"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <FormInput
                      leftIcon={<Lock size={20} color="#334155" />}
                      placeholder="New Password (min 8 chars)"
                      isPassword
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.newPassword?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="confirmPassword"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <FormInput
                      leftIcon={<Lock size={20} color="#334155" />}
                      placeholder="Confirm New Password"
                      isPassword
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.confirmPassword?.message}
                    />
                  )}
                />
              </View>
            </View>

            <Pressable
              onPress={() => void handleSubmit(onSubmit)()}
              disabled={isSubmitting}
              className="mt-8 h-14 items-center justify-center rounded-full bg-[#0066FF] active:bg-[#0052CC]"
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-[16px] font-bold text-white">
                  Save & Continue
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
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
import { useBrandTheme } from '@/components/ui/BrandTheme';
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
  const theme = useBrandTheme();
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
      } else if (user.role === 'DRIVER') {
        router.replace('/(driver)/(tabs)/home' as never);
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
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.container}>
            <View>
              <View style={styles.topRow}>
                <Pressable
                  onPress={() =>
                    router.canGoBack()
                      ? router.back()
                      : router.replace(
                          (user?.role === 'DRIVER'
                            ? '/(driver)/(tabs)/home'
                            : user?.role === 'TEACHER'
                              ? '/(teacher)/(tabs)/home'
                              : '/(student)/(tabs)/home') as never
                        )
                  }
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  style={({ pressed }) => [
                    styles.backButton,
                    pressed && styles.backButtonPressed,
                  ]}
                  accessibilityLabel="Back"
                >
                  <ArrowLeft size={20} color="#334155" />
                </Pressable>
              </View>

              <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
                <KeyRound size={28} color={theme.primary} />
              </View>

              <Text style={styles.title}>Update your password</Text>
              <Text style={styles.subtitle}>
                For your security, please set a new password before continuing
                to {theme.appName}.
              </Text>

              {serverError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{serverError}</Text>
                </View>
              ) : null}

              <View style={styles.formGroup}>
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
              style={({ pressed }) => [
                styles.submitButton,
                { backgroundColor: theme.primary },
                pressed && { backgroundColor: theme.primaryDark },
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>Save & Continue</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  flex1: {
    flex: 1,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonPressed: {
    backgroundColor: '#E2E8F0',
  },
  iconBox: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
  },
  title: {
    marginTop: 20,
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 20,
    color: '#64748B',
  },
  errorBox: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#B91C1C',
  },
  formGroup: {
    marginTop: 24,
    gap: 14,
  },
  submitButton: {
    marginTop: 32,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#0066FF',
  },
  submitButtonPressed: {
    backgroundColor: '#0052CC',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

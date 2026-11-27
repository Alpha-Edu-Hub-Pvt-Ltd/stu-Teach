import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, GraduationCap, Lock, User } from 'lucide-react-native';
import { FormInput } from '@/components/ui/FormInput';
import { LoginRoleTab, RoleToggle } from '@/components/ui/RoleToggle';
import { SchoolHeroIllustration } from '@/components/ui/SchoolHeroIllustration';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/auth';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Please enter your ID or Gmail address'),
  password: z
    .string()
    .min(1, 'Please enter your password'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const { height } = useWindowDimensions();
  const [selectedRole, setSelectedRole] = useState<LoginRoleTab>('STUDENT');
  const [serverError, setServerError] = useState<string | null>(null);
  const setSession = useAuthStore((s) => s.setSession);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const illustrationHeight = Math.min(Math.max(height * 0.23, 155), 220);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await authService.login({
        email: values.email.trim(),
        password: values.password,
      });

      if (!response.success || !response.token || !response.user) {
        setServerError(response.error || 'Invalid credentials. Please try again.');
        return;
      }

      await setSession(response.token, response.user);
      // Request push notification permission non-blockingly after login
      void registerForPushNotificationsAsync();

      if (response.user.mustChangePassword) {
        router.replace('/(auth)/change-password');
        return;
      }

      if (response.user.role === 'TEACHER') {
        router.replace('/(teacher)/home');
      } else {
        router.replace('/(student)/home');
      }
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to sign in. Please check your credentials.')
      );
    }
  };

  return (
    <View className="flex-1 bg-white">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {/* Sky Header + Vector School Illustration */}
          <LinearGradient
            colors={['#2594FF', '#58B4FF', '#9DD7FF']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            className="w-full"
          >
            <SafeAreaView edges={['top']} className="w-full">
              <View className="w-full max-w-[460px] self-center px-6 pt-3 pb-2 flex-row items-center">
                <GraduationCap size={26} color="#FFFFFF" strokeWidth={2.2} />
                <Text className="ml-2.5 text-[19px] font-bold tracking-tight text-white">
                  Alpha Edu Hub
                </Text>
              </View>
            </SafeAreaView>

            <View className="w-full max-w-[520px] self-center">
              <SchoolHeroIllustration height={illustrationHeight} />
            </View>
          </LinearGradient>

          {/* Rounded White Card Body */}
          <View className="flex-1 bg-white rounded-t-[32px] -mt-6 px-6 pt-8 pb-8">
            <View className="w-full max-w-[440px] self-center flex-1 justify-between">
              <View>
                {/* Welcome Header */}
                <Text className="text-[28px] font-extrabold tracking-tight text-slate-900">
                  Welcome back! 👋
                </Text>
                <Text className="mt-1.5 text-[15px] leading-5 text-slate-500">
                  Sign in to continue your learning journey.
                </Text>

                {/* Student / Teacher Segmented Toggle */}
                <View className="mt-6">
                  <RoleToggle
                    value={selectedRole}
                    onChange={(role) => {
                      setSelectedRole(role);
                      setServerError(null);
                    }}
                  />
                </View>

                {/* Server Error Banner */}
                {serverError ? (
                  <View className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
                    <Text className="text-sm font-medium text-red-700">
                      {serverError}
                    </Text>
                  </View>
                ) : null}

                {/* Credential Inputs */}
                <View className="mt-5 gap-3.5">
                  <Controller
                    control={control}
                    name="email"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <FormInput
                        leftIcon={<User size={20} color="#334155" />}
                        placeholder={
                          selectedRole === 'STUDENT'
                            ? 'Student ID or Gmail'
                            : 'Teacher ID or Gmail'
                        }
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        textContentType="username"
                        returnKeyType="next"
                        error={errors.email?.message}
                      />
                    )}
                  />

                  <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <FormInput
                        leftIcon={<Lock size={20} color="#334155" />}
                        placeholder="Password"
                        isPassword
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        autoCapitalize="none"
                        autoCorrect={false}
                        textContentType="password"
                        returnKeyType="done"
                        onSubmitEditing={() => void handleSubmit(onSubmit)()}
                        error={errors.password?.message}
                      />
                    )}
                  />
                </View>

                {/* Primary Sign In CTA */}
                <Pressable
                  onPress={() => void handleSubmit(onSubmit)()}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  accessibilityLabel="Sign In"
                  className={`mt-6 h-14 flex-row items-center justify-center rounded-full bg-[#0066FF] shadow-sm ${
                    isSubmitting ? 'opacity-80' : 'active:bg-[#0052CC]'
                  }`}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Text className="mr-2 text-[16px] font-bold text-white">
                        Sign In
                      </Text>
                      <ArrowRight size={20} color="#FFFFFF" strokeWidth={2.3} />
                    </>
                  )}
                </Pressable>

                {/* Forgot Password Link */}
                <View className="mt-5 items-center">
                  <Link href="/(auth)/forgot-password" asChild>
                    <Pressable hitSlop={10} className="py-1 px-2">
                      <Text className="text-[15px] font-semibold text-[#0066FF]">
                        Forgot password?
                      </Text>
                    </Pressable>
                  </Link>
                </View>
              </View>

              <SafeAreaView edges={['bottom']} className="pt-4">
                <Text className="text-center text-xs text-slate-400">
                  Use the credentials sent to your registered Gmail or institutional ID
                </Text>
              </SafeAreaView>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

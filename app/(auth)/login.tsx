import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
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
import { SuccessToast } from '@/components/ui/Toast';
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
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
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

  const heroHeight = Math.min(Math.max(height * 0.36, 230), 320);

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
      // Fire-and-forget push permission check (safe no-op in Expo Go)
      void registerForPushNotificationsAsync();

      setSuccessMessage('Successful! Welcome to Alpha Edu Hub.');
      const targetRoute =
        response.user.role === 'TEACHER' ? '/(teacher)/(tabs)/home' : '/(student)/home';

      setTimeout(() => {
        router.replace(targetRoute);
      }, 750);
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to sign in. Please check your credentials.')
      );
    }
  };

  return (
    <View className="flex-1 bg-white">
      <SuccessToast
        visible={Boolean(successMessage)}
        message={successMessage || ''}
      />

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
          {/* Hero School Image Header */}
          <View style={{ height: heroHeight }} className="relative w-full overflow-hidden bg-[#2997FF]">
            <Image
              source={require('../../assets/school-hero.jpg')}
              resizeMode="cover"
              className="h-full w-full"
            />
            <LinearGradient
              colors={['rgba(15, 76, 168, 0.55)', 'rgba(15, 76, 168, 0.0)']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              className="absolute top-0 left-0 right-0 h-28"
            />
            <SafeAreaView edges={['top']} className="absolute top-0 left-0 right-0">
              <View className="w-full max-w-[460px] self-center px-6 pt-3 flex-row items-center">
                <GraduationCap size={26} color="#FFFFFF" strokeWidth={2.2} />
                <Text className="ml-2.5 text-[19px] font-bold tracking-tight text-white">
                  Alpha Edu Hub
                </Text>
              </View>
            </SafeAreaView>
          </View>

          {/* Rounded White Card Body */}
          <View className="flex-1 bg-white rounded-t-[32px] -mt-7 px-6 pt-8 pb-8">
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
                  disabled={isSubmitting || Boolean(successMessage)}
                  accessibilityRole="button"
                  accessibilityLabel="Sign In"
                  style={({ pressed }) => [
                    styles.signInBtn,
                    (isSubmitting || Boolean(successMessage)) && { opacity: 0.8 },
                    pressed && { opacity: 0.9 },
                  ]}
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
              </View>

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

const styles = StyleSheet.create({
  signInBtn: {
    marginTop: 24,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9999,
    backgroundColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
});

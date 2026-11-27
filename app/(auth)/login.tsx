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

  // Balanced hero height so inputs and CTA are visible above the fold on all screen sizes
  const heroHeight = Math.min(Math.max(height * 0.22, 140), 190);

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
    <View style={styles.container}>
      <SuccessToast
        visible={Boolean(successMessage)}
        message={successMessage || ''}
      />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero School Image Header */}
          <View style={[styles.heroHeader, { height: heroHeight }]}>
            <Image
              source={require('../../assets/school-hero.jpg')}
              resizeMode="cover"
              style={styles.heroImage}
            />
            <LinearGradient
              colors={['rgba(15, 76, 168, 0.65)', 'rgba(15, 76, 168, 0.1)']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.heroGradient}
            />
            <SafeAreaView edges={['top']} style={styles.heroSafeArea}>
              <View style={styles.brandRow}>
                <GraduationCap size={24} color="#FFFFFF" strokeWidth={2.4} />
                <Text style={styles.brandTitle}>Alpha Edu Hub</Text>
              </View>
            </SafeAreaView>
          </View>

          {/* Rounded White Card Body */}
          <View style={styles.cardBody}>
            <View style={styles.cardInner}>
              {/* Welcome Header */}
              <Text style={styles.welcomeTitle}>Welcome back! 👋</Text>
              <Text style={styles.welcomeSubtitle}>
                Sign in to continue your learning journey.
              </Text>

              {/* Student / Teacher Segmented Toggle */}
              <View style={styles.toggleWrapper}>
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
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{serverError}</Text>
                </View>
              ) : null}

              {/* Credential Inputs */}
              <View style={styles.inputsWrapper}>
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

              {/* Primary Sign In CTA Button */}
              <Pressable
                onPress={() => void handleSubmit(onSubmit)()}
                disabled={isSubmitting || Boolean(successMessage)}
                accessibilityRole="button"
                accessibilityLabel="Sign In"
                style={({ pressed }) => [
                  styles.signInBtn,
                  (isSubmitting || Boolean(successMessage)) && styles.signInBtnDisabled,
                  pressed && styles.signInBtnPressed,
                ]}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <View style={styles.signInBtnInner}>
                    <Text style={styles.signInBtnText}>Sign In</Text>
                    <ArrowRight size={20} color="#FFFFFF" strokeWidth={2.4} />
                  </View>
                )}
              </Pressable>

              {/* Forgot Password Link */}
              <View style={styles.forgotPassWrapper}>
                <Link href="/(auth)/forgot-password" asChild>
                  <Pressable hitSlop={10} style={styles.forgotPassBtn}>
                    <Text style={styles.forgotPassText}>Forgot password?</Text>
                  </Pressable>
                </Link>
              </View>

              {/* Institutional Note */}
              <View style={styles.footerNoteWrapper}>
                <Text style={styles.footerNoteText}>
                  Use the credentials sent to your registered Gmail or institutional ID
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },
  heroHeader: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#2997FF',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 100,
  },
  heroSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  brandRow: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTitle: {
    marginLeft: 10,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  cardBody: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -20,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 28,
  },
  cardInner: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  welcomeTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  welcomeSubtitle: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
  },
  toggleWrapper: {
    marginTop: 18,
  },
  errorBanner: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#B91C1C',
  },
  inputsWrapper: {
    marginTop: 16,
    gap: 12,
  },
  signInBtn: {
    marginTop: 22,
    height: 52,
    borderRadius: 9999,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 3,
  },
  signInBtnDisabled: {
    opacity: 0.75,
  },
  signInBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  signInBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginRight: 8,
    letterSpacing: -0.2,
  },
  forgotPassWrapper: {
    marginTop: 14,
    alignItems: 'center',
  },
  forgotPassBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  forgotPassText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0066FF',
  },
  footerNoteWrapper: {
    marginTop: 16,
    paddingTop: 10,
    paddingHorizontal: 10,
  },
  footerNoteText: {
    textAlign: 'center',
    fontSize: 11.5,
    lineHeight: 16,
    color: '#94A3B8',
  },
});

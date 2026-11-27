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
import {
  ArrowRight,
  GraduationCap,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react-native';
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

  // Compact header height so form and CTA are 100% visible immediately without scrolling
  const heroHeight = Math.min(Math.max(height * 0.18, 120), 160);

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
          bounces={true}
          showsVerticalScrollIndicator={false}
        >
          {/* Header Banner with School Hero & Branding */}
          <View style={[styles.heroHeader, { height: heroHeight }]}>
            <Image
              source={require('../../assets/school-hero.jpg')}
              resizeMode="cover"
              style={styles.heroImage}
            />
            <LinearGradient
              colors={['rgba(15, 23, 42, 0.72)', 'rgba(30, 58, 138, 0.78)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            />
            <SafeAreaView edges={['top']} style={styles.heroSafeArea}>
              <View style={styles.brandRow}>
                <View style={styles.brandIconBox}>
                  <GraduationCap size={20} color="#FFFFFF" strokeWidth={2.5} />
                </View>
                <View style={styles.brandTextCol}>
                  <Text style={styles.brandTitle}>Alpha Edu Hub</Text>
                  <Text style={styles.brandSubtitle}>Campus Learning Management</Text>
                </View>
                <View style={styles.portalBadge}>
                  <Text style={styles.portalBadgeText}>PORTAL</Text>
                </View>
              </View>
            </SafeAreaView>
          </View>

          {/* Form Card Body */}
          <View style={styles.cardBody}>
            <View style={styles.cardInner}>
              {/* Heading */}
              <View style={styles.titleSection}>
                <Text style={styles.welcomeTitle}>Sign In</Text>
                <Text style={styles.welcomeSubtitle}>
                  Enter your credentials to continue learning
                </Text>
              </View>

              {/* Student / Faculty Segmented Toggle */}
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
                <View>
                  <Text style={styles.inputLabel}>
                    {selectedRole === 'STUDENT' ? 'Student ID or Gmail' : 'Faculty ID or Gmail'}
                  </Text>
                  <Controller
                    control={control}
                    name="email"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <FormInput
                        leftIcon={<User size={19} color="#64748B" />}
                        placeholder={
                          selectedRole === 'STUDENT'
                            ? 'e.g. stu-2026-001 or email'
                            : 'e.g. fac-2026-001 or email'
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
                </View>

                <View>
                  <Text style={styles.inputLabel}>Password</Text>
                  <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <FormInput
                        leftIcon={<Lock size={19} color="#64748B" />}
                        placeholder="Enter your password"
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
              </View>

              {/* PROMINENT PRIMARY SIGN IN BUTTON */}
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
                    <Text style={styles.signInBtnText}>
                      {selectedRole === 'STUDENT'
                        ? 'Sign In as Student'
                        : 'Sign In as Faculty'}
                    </Text>
                    <ArrowRight size={19} color="#FFFFFF" strokeWidth={2.5} />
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

              {/* Institutional Notice */}
              <View style={styles.footerNoteWrapper}>
                <ShieldCheck size={14} color="#94A3B8" />
                <Text style={styles.footerNoteText}>
                  Protected institutional portal • SSL Secured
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
    backgroundColor: '#F8FAFC',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
    paddingBottom: 40,
  },
  heroHeader: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#1E3A8A',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    ...StyleSheet.absoluteFill,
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
  brandIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextCol: {
    marginLeft: 10,
    flex: 1,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  brandSubtitle: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 1,
  },
  portalBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  portalBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  cardBody: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -16,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 28,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 3,
  },
  cardInner: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  titleSection: {
    marginBottom: 14,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  welcomeSubtitle: {
    marginTop: 4,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#64748B',
  },
  toggleWrapper: {
    marginBottom: 16,
  },
  errorBanner: {
    marginBottom: 14,
    borderRadius: 12,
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
    gap: 14,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  signInBtn: {
    marginTop: 20,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  signInBtnDisabled: {
    opacity: 0.7,
  },
  signInBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  signInBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signInBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  forgotPassWrapper: {
    marginTop: 16,
    alignItems: 'center',
  },
  forgotPassBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  forgotPassText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0066FF',
  },
  footerNoteWrapper: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerNoteText: {
    fontSize: 11.5,
    color: '#94A3B8',
  },
});

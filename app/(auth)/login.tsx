import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react-native';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/auth';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';

type RoleTab = 'STUDENT' | 'TEACHER';

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Please enter your ID or Email address'),
  password: z
    .string()
    .min(1, 'Please enter your password'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const [selectedRole, setSelectedRole] = useState<RoleTab>('STUDENT');
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedInput, setFocusedInput] = useState<'identifier' | 'password' | null>(null);

  const setSession = useAuthStore((s) => s.setSession);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const handleRoleChange = (role: RoleTab) => {
    if (role === selectedRole) return;
    setSelectedRole(role);
    setServerError(null);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await authService.login({
        email: values.identifier.trim(),
        password: values.password,
      });

      if (!response.success || !response.token || !response.user) {
        setServerError(response.error || 'Invalid credentials. Please verify and try again.');
        return;
      }

      await setSession(response.token, response.user);
      void registerForPushNotificationsAsync();

      setSuccessMessage('Authentication successful! Loading portal...');

      const targetRoute = response.user.mustChangePassword
        ? '/(auth)/change-password'
        : response.user.role === 'TEACHER'
        ? '/(teacher)/(tabs)/home'
        : '/(student)/home';

      setTimeout(() => {
        router.replace(targetRoute);
      }, 350);
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to sign in. Please verify your credentials.')
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Dynamic Vibrant Gradient Base */}
      <LinearGradient
        colors={['#EEF4FF', '#F8FAFC', '#E8F0FE']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Decorative Subtle Background Filler Shapes */}
      <View style={styles.backgroundShapesContainer} pointerEvents="none">
        {/* Top-Right Glowing Orb */}
        <LinearGradient
          colors={['rgba(37, 99, 235, 0.22)', 'rgba(14, 165, 233, 0.12)', 'rgba(255, 255, 255, 0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.orbTopRight}
        />

        {/* Top-Left Soft Angled Pill */}
        <View style={styles.pillTopLeft} />

        {/* Center-Left Emerald/Sky Glow */}
        <LinearGradient
          colors={['rgba(16, 185, 129, 0.16)', 'rgba(56, 189, 248, 0.08)', 'rgba(255, 255, 255, 0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.orbCenterLeft}
        />

        {/* Bottom-Right Angled Geometric Frame */}
        <View style={styles.frameBottomRight} />

        {/* Floating Sparkle Dot Accent */}
        <View style={styles.floatingAccent}>
          <Sparkles size={16} color="rgba(0, 102, 255, 0.35)" />
        </View>
      </View>

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={true}
          >
            <View style={styles.contentWrapper}>
              {/* Institution Brand Header */}
              <View style={styles.headerSection}>
                <View style={styles.emblemBadge}>
                  <GraduationCap size={32} color="#0066FF" strokeWidth={2.4} />
                </View>

                <Text style={styles.brandTitle}>Alpha Edu Hub</Text>
                <Text style={styles.brandSubtitle}>
                  Institutional Academic & Management Gateway
                </Text>

                <View style={styles.gatewayStatusRow}>
                  <View style={styles.statusDot} />
                  <Text style={styles.statusText}>Live Gateway Connected</Text>
                </View>
              </View>

              {/* Role Switcher Tab */}
              <View style={styles.roleTabContainer}>
                <Pressable
                  onPress={() => handleRoleChange('STUDENT')}
                  style={[
                    styles.roleTab,
                    selectedRole === 'STUDENT' && styles.roleTabActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: selectedRole === 'STUDENT' }}
                >
                  <GraduationCap
                    size={17}
                    color={selectedRole === 'STUDENT' ? '#0066FF' : '#64748B'}
                    strokeWidth={2.4}
                  />
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'STUDENT' && styles.roleTabTextActive,
                    ]}
                  >
                    Student Portal
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleRoleChange('TEACHER')}
                  style={[
                    styles.roleTab,
                    selectedRole === 'TEACHER' && styles.roleTabActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: selectedRole === 'TEACHER' }}
                >
                  <BookOpen
                    size={17}
                    color={selectedRole === 'TEACHER' ? '#0066FF' : '#64748B'}
                    strokeWidth={2.4}
                  />
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'TEACHER' && styles.roleTabTextActive,
                    ]}
                  >
                    Faculty Portal
                  </Text>
                </Pressable>
              </View>

              {/* Server Error Alert */}
              {serverError ? (
                <View style={styles.errorAlert}>
                  <AlertCircle size={18} color="#DC2626" strokeWidth={2.2} />
                  <Text style={styles.errorAlertText}>{serverError}</Text>
                </View>
              ) : null}

              {/* Success Alert */}
              {successMessage ? (
                <View style={styles.successAlert}>
                  <CheckCircle2 size={18} color="#059669" strokeWidth={2.2} />
                  <Text style={styles.successAlertText}>{successMessage}</Text>
                </View>
              ) : null}

              {/* Elevated Form Fields Card */}
              <View style={styles.formCard}>
                {/* Field 1: Identifier */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>
                    {selectedRole === 'STUDENT' ? 'Student ID or Email' : 'Faculty ID or Email'}
                  </Text>
                  <Controller
                    control={control}
                    name="identifier"
                    render={({ field: { onChange, onBlur, value } }) => {
                      const isFocused = focusedInput === 'identifier';
                      const hasError = Boolean(errors.identifier);

                      return (
                        <View>
                          <View
                            style={[
                              styles.inputContainer,
                              isFocused && styles.inputFocused,
                              hasError && styles.inputError,
                            ]}
                          >
                            <User
                              size={18}
                              color={isFocused ? '#0066FF' : '#94A3B8'}
                              strokeWidth={2}
                            />
                            <TextInput
                              style={styles.textInput}
                              placeholder={
                                selectedRole === 'STUDENT'
                                  ? 'e.g. STU-2026-101 or your email'
                                  : 'e.g. faculty@alphaeduhub.in'
                              }
                              placeholderTextColor="#94A3B8"
                              value={value}
                              onChangeText={(text) => {
                                if (serverError) setServerError(null);
                                onChange(text);
                              }}
                              onFocus={() => setFocusedInput('identifier')}
                              onBlur={() => {
                                setFocusedInput(null);
                                onBlur();
                              }}
                              autoCapitalize="none"
                              autoCorrect={false}
                              keyboardType="email-address"
                              textContentType="username"
                              returnKeyType="next"
                            />
                            {Boolean(value) && (
                              <Pressable
                                onPress={() => {
                                  setValue('identifier', '');
                                  if (serverError) setServerError(null);
                                }}
                                hitSlop={8}
                                style={styles.clearBtn}
                              >
                                <View style={styles.clearBadge}>
                                  <Text style={styles.clearBadgeText}>✕</Text>
                                </View>
                              </Pressable>
                            )}
                          </View>
                          {hasError && (
                            <Text style={styles.fieldErrorText}>
                              {errors.identifier?.message}
                            </Text>
                          )}
                        </View>
                      );
                    }}
                  />
                </View>

                {/* Field 2: Password */}
                <View style={styles.fieldGroup}>
                  <View style={styles.passwordLabelRow}>
                    <Text style={styles.fieldLabel}>Password</Text>
                    <Link href="/(auth)/forgot-password" asChild>
                      <Pressable hitSlop={8}>
                        <Text style={styles.forgotLinkText}>Forgot?</Text>
                      </Pressable>
                    </Link>
                  </View>

                  <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => {
                      const isFocused = focusedInput === 'password';
                      const hasError = Boolean(errors.password);

                      return (
                        <View>
                          <View
                            style={[
                              styles.inputContainer,
                              isFocused && styles.inputFocused,
                              hasError && styles.inputError,
                            ]}
                          >
                            <Lock
                              size={18}
                              color={isFocused ? '#0066FF' : '#94A3B8'}
                              strokeWidth={2}
                            />
                            <TextInput
                              style={styles.textInput}
                              placeholder="Enter your security password"
                              placeholderTextColor="#94A3B8"
                              secureTextEntry={!showPassword}
                              value={value}
                              onChangeText={(text) => {
                                if (serverError) setServerError(null);
                                onChange(text);
                              }}
                              onFocus={() => setFocusedInput('password')}
                              onBlur={() => {
                                setFocusedInput(null);
                                onBlur();
                              }}
                              autoCapitalize="none"
                              autoCorrect={false}
                              textContentType="password"
                              returnKeyType="go"
                              onSubmitEditing={() => void handleSubmit(onSubmit)()}
                            />
                            <Pressable
                              onPress={() => setShowPassword((prev) => !prev)}
                              hitSlop={10}
                              style={styles.eyeBtn}
                              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                            >
                              {showPassword ? (
                                <Eye size={19} color="#475569" strokeWidth={2} />
                              ) : (
                                <EyeOff size={19} color="#94A3B8" strokeWidth={2} />
                              )}
                            </Pressable>
                          </View>
                          {hasError && (
                            <Text style={styles.fieldErrorText}>
                              {errors.password?.message}
                            </Text>
                          )}
                        </View>
                      );
                    }}
                  />
                </View>

                {/* GUARANTEED SOLID PRIMARY SIGN IN BUTTON */}
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => void handleSubmit(onSubmit)()}
                  disabled={isSubmitting || Boolean(successMessage)}
                  style={[
                    styles.primaryButton,
                    (isSubmitting || Boolean(successMessage)) ? styles.primaryButtonDisabled : null,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Sign In"
                >
                  <LinearGradient
                    colors={['#0052CC', '#0066FF', '#2684FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.buttonGradient}
                  >
                    {isSubmitting ? (
                      <View style={styles.buttonInner}>
                        <ActivityIndicator color="#FFFFFF" size="small" />
                        <Text style={styles.primaryButtonText}>Authenticating...</Text>
                      </View>
                    ) : (
                      <View style={styles.buttonInner}>
                        <Text style={styles.primaryButtonText}>
                          {selectedRole === 'STUDENT'
                            ? 'Sign In as Student'
                            : 'Sign In as Faculty'}
                        </Text>
                        <ArrowRight size={19} color="#FFFFFF" strokeWidth={2.6} />
                      </View>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              {/* Institutional Security Notice */}
              <View style={styles.securityFooter}>
                <ShieldCheck size={15} color="#64748B" strokeWidth={2.2} />
                <Text style={styles.securityText}>
                  256-bit SSL Protected • Authorized Institutional Access Only
                </Text>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  backgroundShapesContainer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  orbTopRight: {
    position: 'absolute',
    top: -70,
    right: -70,
    width: 290,
    height: 290,
    borderRadius: 145,
  },
  pillTopLeft: {
    position: 'absolute',
    top: 50,
    left: -40,
    width: 140,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(99, 102, 241, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.20)',
    transform: [{ rotate: '-22deg' }],
  },
  orbCenterLeft: {
    position: 'absolute',
    top: 300,
    left: -90,
    width: 250,
    height: 250,
    borderRadius: 125,
  },
  frameBottomRight: {
    position: 'absolute',
    bottom: 25,
    right: -45,
    width: 170,
    height: 170,
    borderRadius: 44,
    backgroundColor: 'rgba(59, 130, 246, 0.06)',
    borderWidth: 2,
    borderColor: 'rgba(59, 130, 246, 0.16)',
    transform: [{ rotate: '28deg' }],
  },
  floatingAccent: {
    position: 'absolute',
    top: 190,
    right: 28,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(0, 102, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 20,
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  emblemBadge: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#DBEAFE',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 3,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
  gatewayStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: 'rgba(240, 253, 244, 0.9)',
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16A34A',
    letterSpacing: 0.2,
  },
  roleTabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(241, 245, 249, 0.85)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 11,
  },
  roleTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  roleTabText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  roleTabTextActive: {
    color: '#0066FF',
    fontWeight: '700',
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  errorAlertText: {
    flex: 1,
    fontSize: 13,
    color: '#DC2626',
    fontWeight: '500',
    lineHeight: 18,
  },
  successAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  successAlertText: {
    flex: 1,
    fontSize: 13,
    color: '#059669',
    fontWeight: '600',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 20,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 3,
    gap: 18,
  },
  fieldGroup: {
    gap: 7,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  forgotLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0066FF',
  },
  inputContainer: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    gap: 10,
  },
  inputFocused: {
    borderColor: '#0066FF',
    backgroundColor: '#FFFFFF',
  },
  inputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FFF5F5',
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: '#0F172A',
    height: '100%',
  },
  clearBtn: {
    padding: 4,
  },
  clearBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBadgeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  eyeBtn: {
    padding: 6,
  },
  fieldErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '500',
    marginTop: 4,
  },
  primaryButton: {
    width: '100%',
    height: 54,
    minHeight: 54,
    borderRadius: 15,
    overflow: 'hidden',
    marginTop: 6,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  buttonGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  securityFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 22,
  },
  securityText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
});

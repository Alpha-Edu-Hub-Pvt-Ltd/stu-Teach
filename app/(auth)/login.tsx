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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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

            {/* Success Toast */}
            {successMessage ? (
              <View style={styles.successAlert}>
                <CheckCircle2 size={18} color="#059669" strokeWidth={2.2} />
                <Text style={styles.successAlertText}>{successMessage}</Text>
              </View>
            ) : null}

            {/* Form Fields Card */}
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

              {/* Primary Action Button */}
              <Pressable
                onPress={() => void handleSubmit(onSubmit)()}
                disabled={isSubmitting || Boolean(successMessage)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (isSubmitting || Boolean(successMessage)) && styles.primaryButtonDisabled,
                  pressed && styles.primaryButtonPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Sign In"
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
                    <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.5} />
                  </View>
                )}
              </Pressable>
            </View>

            {/* Institutional Security Notice */}
            <View style={styles.securityFooter}>
              <ShieldCheck size={15} color="#94A3B8" strokeWidth={2.2} />
              <Text style={styles.securityText}>
                256-bit SSL Protected • Authorized Institutional Access Only
              </Text>
            </View>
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
    marginBottom: 26,
  },
  emblemBadge: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#DBEAFE',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 2,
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
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 4,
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
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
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
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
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
    height: 52,
    borderRadius: 14,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 15.5,
    fontWeight: '700',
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
    color: '#94A3B8',
    fontWeight: '500',
  },
});

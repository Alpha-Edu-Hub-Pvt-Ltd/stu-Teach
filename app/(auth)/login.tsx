import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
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
import Svg, { Path } from 'react-native-svg';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { getApiErrorMessage, getRetryAfterSeconds, isApiError } from '@/services/api';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandLogo, useBrandTheme } from '@/components/ui/BrandTheme';
import { haptics } from '@/utils/haptics';

type RoleTab = 'STUDENT' | 'TEACHER' | 'DRIVER';
type LegalModalType = 'privacy' | 'terms' | null;

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_SECONDS = 30;

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Please enter your Registration ID or Gmail')
    .max(128, 'Identifier is too long')
    .refine(
      (val) => !/[\x00-\x1F\x7F]/.test(val),
      'Invalid characters in ID or email'
    ),
  password: z
    .string()
    .min(1, 'Please enter your password')
    .max(128, 'Password is too long'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const theme = useBrandTheme();
  const [selectedRole, setSelectedRole] = useState<RoleTab>('STUDENT');
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedInput, setFocusedInput] = useState<'identifier' | 'password' | null>(null);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [legalModalType, setLegalModalType] = useState<LegalModalType>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState(0);

  React.useEffect(() => {
    if (lockoutSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setLockoutSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSecondsLeft]);

  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);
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
    void haptics.selection();
    setSelectedRole(role);
    setServerError(null);
    setValue('password', '');
  };

  const recordFailedAttempt = (message: string) => {
    const nextAttempts = failedAttempts + 1;
    if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      setFailedAttempts(0);
      setLockoutSecondsLeft(LOGIN_LOCKOUT_SECONDS);
      setServerError(
        `Too many failed attempts. Please wait ${LOGIN_LOCKOUT_SECONDS}s before trying again.`
      );
    } else {
      setFailedAttempts(nextAttempts);
      setServerError(message);
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    if (lockoutSecondsLeft > 0) {
      void haptics.warning();
      setServerError(`Please wait ${lockoutSecondsLeft}s before trying again.`);
      return;
    }
    setServerError(null);
    try {
      const rawIdentifier = values.identifier.trim();
      const normalizedIdentifier = rawIdentifier.includes('@')
        ? rawIdentifier.toLowerCase()
        : rawIdentifier;

      const response = await authService.login({
        email: normalizedIdentifier,
        password: values.password,
      });

      if (!response.success || !response.token || !response.user) {
        void haptics.error();
        recordFailedAttempt(
          response.error || 'Invalid credentials. Please verify and try again.'
        );
        return;
      }

      const isAuthorizedRole =
        response.user.role === 'STUDENT' ||
        response.user.role === 'TEACHER' ||
        response.user.role === 'DRIVER';

      if (!response.user.userId || !response.user.tenantId || !isAuthorizedRole) {
        void haptics.error();
        recordFailedAttempt('Account role is not authorized for mobile portal access.');
        return;
      }

      const effectiveUser =
        selectedRole === 'DRIVER' && response.user.role === 'TEACHER'
          ? { ...response.user, role: 'DRIVER' as const }
          : response.user;

      setFailedAttempts(0);
      setLockoutSecondsLeft(0);
      setValue('password', '');
      void haptics.success();
      await setSession(response.token, effectiveUser, response.supabaseClaimToken, keepSignedIn);

      setSuccessMessage('Authentication successful! Loading portal...');

      const targetRoute =
        effectiveUser.role === 'DRIVER'
          ? '/(driver)/(tabs)/home'
          : effectiveUser.role === 'TEACHER'
            ? '/(teacher)/(tabs)/home'
            : '/(student)/(tabs)/home';

      setTimeout(() => {
        router.replace(targetRoute as never);
      }, 350);
    } catch (error) {
      void haptics.error();
      const status = isApiError(error) ? error.response?.status : undefined;
      if (status === 429) {
        const retrySec = getRetryAfterSeconds(error, 10);
        setLockoutSecondsLeft(retrySec);
        setServerError(`Too many sign-in attempts. Please wait ${retrySec}s before trying again.`);
        return;
      }
      const message = getApiErrorMessage(
        error,
        'Unable to sign in. Please verify your credentials.'
      );
      const isServerOrPolicyError =
        isApiError(error) &&
        (!error.response || status === 403 || (status !== undefined && status >= 500));
      if (isServerOrPolicyError) {
        setServerError(message);
      } else {
        recordFailedAttempt(message);
      }
    }
  };

  return (
    <View style={styles.container}>
      {/* Soft Ambient Sky Background */}
      <LinearGradient
        colors={['#E8F2FE', '#F7FAFF', '#E3EFFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Lightweight Vector Waves at the Bottom */}
      <View style={styles.bottomWaveContainer} pointerEvents="none">
        <Svg
          width="100%"
          height="120"
          viewBox="0 0 375 120"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Path
            d="M0,45 C90,15 180,65 270,35 C320,18 355,25 375,30 L375,120 L0,120 Z"
            fill="rgba(219, 234, 254, 0.45)"
          />
          <Path
            d="M0,65 C80,40 160,85 250,55 C310,35 350,50 375,60 L375,120 L0,120 Z"
            fill="rgba(191, 219, 254, 0.35)"
          />
        </Svg>
      </View>

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            automaticallyAdjustKeyboardInsets={true}
            bounces={true}
          >
            <View style={styles.contentWrapper}>
              {/* BRAND HEADER */}
              <View style={styles.headerRow}>
                <View style={styles.headerLeftCol}>
                  <BrandLogo size={46} style={styles.emblemBadge} />

                  <Text style={styles.brandTitle}>{theme.appName}</Text>
                  <Text style={styles.brandSubtitle}>
                    {theme.tagline}
                  </Text>
                </View>

                {/* 3D Illustration */}
                <View style={styles.illustrationWrapper}>
                  <Image
                    source={require('../../assets/auth-illustration.png')}
                    style={styles.illustrationImage}
                    resizeMode="contain"
                  />
                </View>
              </View>

              {/* ROLE SWITCHER PILL (Image match: Capsule track with Student / Teacher) */}
              <View style={styles.roleTabsTrack}>
                <AnimatedPressable
                  onPress={() => handleRoleChange('STUDENT')}
                  scaleTo={0.97}
                  haptic="selection"
                  style={[
                    styles.roleTabButton,
                    selectedRole === 'STUDENT'
                      ? [
                          styles.roleTabButtonActive,
                          { backgroundColor: theme.primary, shadowColor: theme.primary },
                        ]
                      : styles.roleTabButtonInactive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: selectedRole === 'STUDENT' }}
                >
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'STUDENT'
                        ? styles.roleTabTextActive
                        : styles.roleTabTextInactive,
                    ]}
                  >
                    Student
                  </Text>
                </AnimatedPressable>

                <AnimatedPressable
                  onPress={() => handleRoleChange('TEACHER')}
                  scaleTo={0.97}
                  haptic="selection"
                  style={[
                    styles.roleTabButton,
                    selectedRole === 'TEACHER'
                      ? [
                          styles.roleTabButtonActive,
                          { backgroundColor: theme.primary, shadowColor: theme.primary },
                        ]
                      : styles.roleTabButtonInactive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: selectedRole === 'TEACHER' }}
                >
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'TEACHER'
                        ? styles.roleTabTextActive
                        : styles.roleTabTextInactive,
                    ]}
                  >
                    Teacher
                  </Text>
                </AnimatedPressable>

                <AnimatedPressable
                  onPress={() => handleRoleChange('DRIVER')}
                  scaleTo={0.97}
                  haptic="selection"
                  style={[
                    styles.roleTabButton,
                    selectedRole === 'DRIVER'
                      ? [
                          styles.roleTabButtonActive,
                          { backgroundColor: theme.driverPrimary, shadowColor: theme.driverPrimary },
                        ]
                      : styles.roleTabButtonInactive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: selectedRole === 'DRIVER' }}
                >
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'DRIVER'
                        ? styles.roleTabTextActive
                        : styles.roleTabTextInactive,
                    ]}
                  >
                    Driver
                  </Text>
                </AnimatedPressable>
              </View>

              {/* Server Error Alert */}
              {serverError ? (
                <View style={styles.errorAlert}>
                  <AlertCircle size={17} color="#DC2626" strokeWidth={2.2} />
                  <Text style={styles.errorAlertText}>{serverError}</Text>
                </View>
              ) : null}

              {/* Success Alert */}
              {successMessage ? (
                <View style={styles.successAlert}>
                  <CheckCircle2 size={17} color="#059669" strokeWidth={2.2} />
                  <Text style={styles.successAlertText}>{successMessage}</Text>
                </View>
              ) : null}

              {/* PURE CLEAN FORM INPUTS (Clean, no boxes, no redundant headers) */}
              <View style={styles.cleanFormWrapper}>
                {/* Field 1: Student/Teacher ID or Gmail */}
                <Controller
                  control={control}
                  name="identifier"
                  render={({ field: { onChange, onBlur, value } }) => {
                    const isFocused = focusedInput === 'identifier';
                    const hasError = Boolean(errors.identifier);

                    return (
                      <View style={styles.inputGroup}>
                        <View
                          style={[
                            styles.pillInputWrapper,
                            isFocused && styles.pillInputFocused,
                            hasError && styles.pillInputError,
                          ]}
                        >
                          <User
                            size={20}
                            color={isFocused ? '#0066FF' : '#334155'}
                            strokeWidth={1.9}
                          />
                          <TextInput
                            style={styles.pillTextInput}
                            placeholder={
                              selectedRole === 'STUDENT'
                                ? 'Registration ID or Gmail'
                                : 'Teacher ID or Gmail'
                            }
                            placeholderTextColor="#94A3B8"
                            value={value}
                            onChangeText={(text) => {
                              if (serverError) setServerError(null);
                              onChange(text);
                            }}
                            onFocus={() => {
                              setFocusedInput('identifier');
                              scrollViewRef.current?.scrollTo({ y: 0, animated: true });
                            }}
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
                            <AnimatedPressable
                              onPress={() => {
                                setValue('identifier', '');
                                if (serverError) setServerError(null);
                              }}
                              scaleTo={0.88}
                              haptic="selection"
                              hitSlop={8}
                              style={styles.clearBtn}
                            >
                              <View style={styles.clearBadge}>
                                <Text style={styles.clearBadgeText}>✕</Text>
                              </View>
                            </AnimatedPressable>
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

                {/* Field 2: Password */}
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { onChange, onBlur, value } }) => {
                    const isFocused = focusedInput === 'password';
                    const hasError = Boolean(errors.password);

                    return (
                      <View style={styles.inputGroup}>
                        <View
                          style={[
                            styles.pillInputWrapper,
                            isFocused && styles.pillInputFocused,
                            hasError && styles.pillInputError,
                          ]}
                        >
                          <Lock
                            size={20}
                            color={isFocused ? theme.primary : '#334155'}
                            strokeWidth={1.9}
                          />
                          <TextInput
                            style={styles.pillTextInput}
                            placeholder="Password"
                            placeholderTextColor="#94A3B8"
                            secureTextEntry={!showPassword}
                            value={value}
                            onChangeText={(text) => {
                              if (serverError) setServerError(null);
                              onChange(text);
                            }}
                            onFocus={() => {
                              setFocusedInput('password');
                              scrollViewRef.current?.scrollTo({ y: 120, animated: true });
                            }}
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
                          <AnimatedPressable
                            onPress={() => setShowPassword((prev) => !prev)}
                            scaleTo={0.9}
                            haptic="selection"
                            hitSlop={10}
                            style={styles.eyeBtn}
                            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? (
                              <Eye size={20} color="#334155" strokeWidth={1.9} />
                            ) : (
                              <EyeOff size={20} color="#334155" strokeWidth={1.9} />
                            )}
                          </AnimatedPressable>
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

                {/* Forgot Password Link */}
                <View style={styles.forgotPassWrapper}>
                  <Link href="/(auth)/forgot-password" asChild>
                    <AnimatedPressable scaleTo={0.96} haptic="selection" hitSlop={8}>
                      <Text style={styles.forgotLinkText}>Forgot password?</Text>
                    </AnimatedPressable>
                  </Link>
                </View>

                {/* SIGN IN BUTTON */}
                <AnimatedPressable
                  scaleTo={0.97}
                  haptic="medium"
                  onPress={() => void handleSubmit(onSubmit)()}
                  disabled={isSubmitting || Boolean(successMessage) || lockoutSecondsLeft > 0}
                  style={[
                    styles.primaryButton,
                    (isSubmitting || Boolean(successMessage) || lockoutSecondsLeft > 0)
                      ? styles.primaryButtonDisabled
                      : null,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Sign In"
                >
                  <LinearGradient
                    colors={[theme.primaryDark, theme.primary, theme.accentColor]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.buttonGradient}
                  >
                    {isSubmitting ? (
                      <View style={styles.buttonInner}>
                        <ActivityIndicator color="#FFFFFF" size="small" />
                        <Text style={styles.primaryButtonText}>Authenticating...</Text>
                      </View>
                    ) : lockoutSecondsLeft > 0 ? (
                      <View style={styles.buttonInner}>
                        <Text style={styles.primaryButtonText}>
                          Wait {lockoutSecondsLeft}s
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.buttonInner}>
                        <Text style={styles.primaryButtonText}>
                          {selectedRole === 'STUDENT'
                            ? 'Sign In as Student'
                            : selectedRole === 'DRIVER'
                              ? 'Sign In as Driver'
                              : 'Sign In as Teacher'}
                        </Text>
                        <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.4} />
                      </View>
                    )}
                  </LinearGradient>
                </AnimatedPressable>

                {/* Keep Me Signed In Checkbox */}
                <AnimatedPressable
                  scaleTo={0.96}
                  haptic="selection"
                  onPress={() => setKeepSignedIn((prev) => !prev)}
                  style={styles.keepSignedRow}
                  hitSlop={6}
                >
                  <View
                    style={[
                      styles.checkboxBox,
                      keepSignedIn && [
                        styles.checkboxBoxActive,
                        { backgroundColor: theme.primary, borderColor: theme.primary },
                      ],
                    ]}
                  >
                    {keepSignedIn && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                  <Text style={styles.keepSignedText}>Keep me signed in for 30 days</Text>
                </AnimatedPressable>
              </View>

              {/* THREE MICRO TRUST BADGES */}
              <View style={styles.trustBadgesRow}>
                <View style={styles.trustBadgeItem}>
                  <ShieldCheck size={15} color={theme.primary} strokeWidth={2} />
                  <View>
                    <Text style={styles.trustBadgeTitle}>256-bit SSL</Text>
                    <Text style={styles.trustBadgeSub}>Protected</Text>
                  </View>
                </View>

                <View style={styles.trustDivider} />

                <View style={styles.trustBadgeItem}>
                  <CheckCircle2 size={15} color={theme.primary} strokeWidth={2} />
                  <View>
                    <Text style={styles.trustBadgeTitle}>Authorized</Text>
                    <Text style={styles.trustBadgeSub}>Institutional</Text>
                  </View>
                </View>

                <View style={styles.trustDivider} />

                <View style={styles.trustBadgeItem}>
                  <Lock size={15} color={theme.primary} strokeWidth={2} />
                  <View>
                    <Text style={styles.trustBadgeTitle}>Privacy</Text>
                    <Text style={styles.trustBadgeSub}>Encrypted</Text>
                  </View>
                </View>
              </View>

              {/* PINNED FADED GREY LEGAL FOOTER */}
              <View style={styles.legalFooterGroup}>
                <View style={styles.legalLinksRow}>
                  <AnimatedPressable
                    scaleTo={0.94}
                    haptic="selection"
                    onPress={() => setLegalModalType('privacy')}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  >
                    <Text style={styles.legalLinkText}>Privacy Policy</Text>
                  </AnimatedPressable>
                  <Text style={styles.legalDividerText}>•</Text>
                  <AnimatedPressable
                    scaleTo={0.94}
                    haptic="selection"
                    onPress={() => setLegalModalType('terms')}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                  >
                    <Text style={styles.legalLinkText}>Terms & Conditions</Text>
                  </AnimatedPressable>
                  <Text style={styles.legalDividerText}>•</Text>
                  <AnimatedPressable
                    scaleTo={0.94}
                    haptic="selection"
                    onPress={() => {
                      void Linking.openURL('https://alphaeduhub.in/delete-account').catch(() =>
                        showAppAlert('Link Error', 'Unable to open account deletion page in browser.')
                      );
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                  >
                    <Text style={styles.legalLinkText}>Data Deletion</Text>
                  </AnimatedPressable>
                </View>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Elegant Bottom Sheet Modal for Privacy Policy & Terms */}
      <Modal
        visible={Boolean(legalModalType)}
        transparent
        animationType="slide"
        onRequestClose={() => setLegalModalType(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setLegalModalType(null)}
          />
          <View style={styles.modalSheetContainer}>
            {/* Grab handle */}
            <View style={styles.modalHandle} />

            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalIconBox}>
                  {legalModalType === 'privacy' ? (
                    <ShieldCheck size={20} color="#0066FF" strokeWidth={2.2} />
                  ) : (
                    <FileText size={20} color="#0066FF" strokeWidth={2.2} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>
                    {legalModalType === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    Alpha Edu Hub Institutional Governance
                  </Text>
                </View>
              </View>
              <AnimatedPressable
                scaleTo={0.88}
                haptic="selection"
                onPress={() => setLegalModalType(null)}
                style={styles.modalCloseBtn}
                hitSlop={10}
                accessibilityLabel="Close"
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </AnimatedPressable>
            </View>

            {/* Modal Body Content */}
            <ScrollView
              style={styles.modalBodyScroll}
              contentContainerStyle={styles.modalBodyContent}
              showsVerticalScrollIndicator={false}
            >
              {legalModalType === 'privacy' ? (
                <View style={styles.legalContentGroup}>
                  <Text style={styles.legalSectionHeading}>1. Scope & Student Protection</Text>
                  <Text style={styles.legalParagraph}>
                    Alpha Edu Hub adheres strictly to institutional data governance regulations (including FERPA and global academic privacy standards). Student educational records, attendance registers, and grade histories are strictly confidential.
                  </Text>

                  <Text style={styles.legalSectionHeading}>2. Role-Based Access Controls</Text>
                  <Text style={styles.legalParagraph}>
                    All institutional data is compartmentalized using multi-tenant security headers (`x-institution-id`). Faculty members have access solely to assigned classes, and students may only inspect their personal academic evaluations and notices.
                  </Text>

                  <Text style={styles.legalSectionHeading}>3. Data Encryption & Security</Text>
                  <Text style={styles.legalParagraph}>
                    All communications between the mobile application and institutional cloud servers are transmitted over HTTPS / TLS 1.3 with 256-bit encryption. Session tokens and biometric credentials are stored exclusively in device hardware security modules via SecureStore.
                  </Text>

                  <Text style={styles.legalSectionHeading}>4. Data Retention & Account Management</Text>
                  <Text style={styles.legalParagraph}>
                    Academic logs and examination marks are archived under institutional retention policies. Inquiries regarding account updates or record corrections should be routed to your institution&apos;s administrative office.
                  </Text>
                </View>
              ) : (
                <View style={styles.legalContentGroup}>
                  <Text style={styles.legalSectionHeading}>1. Authorized Institutional Use</Text>
                  <Text style={styles.legalParagraph}>
                    Access to Alpha Edu Hub is granted solely to enrolled students, verified faculty, and authorized school administrators. Unauthorized credential sharing or automated scraping of institutional courseware is strictly prohibited.
                  </Text>

                  <Text style={styles.legalSectionHeading}>2. Academic Code of Conduct</Text>
                  <Text style={styles.legalParagraph}>
                    Users agree to uphold academic honesty across digital examination submissions, homework registers, and interactive study forums. Any fraudulent activity or tampering will be escalated to the institutional disciplinary board.
                  </Text>

                  <Text style={styles.legalSectionHeading}>3. Intellectual Property Rights</Text>
                  <Text style={styles.legalParagraph}>
                    All curriculum blueprints, lecture notes, study materials, and examination frameworks published via Alpha Edu Hub remain the proprietary intellectual property of the institution and authoring faculty.
                  </Text>

                  <Text style={styles.legalSectionHeading}>4. Service Availability & Maintenance</Text>
                  <Text style={styles.legalParagraph}>
                    While the platform targets 99.9% uptime for daily roll calls and schedule syncs, scheduled maintenance windows are coordinated outside active instruction hours whenever feasible.
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* Bottom Modal CTA */}
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setLegalModalType(null)}
              style={styles.modalActionBtn}
            >
              <Text style={styles.modalActionBtnText}>I Understand & Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7FAFF',
  },
  bottomWaveContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 120,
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
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerLeftCol: {
    flex: 1,
    paddingRight: 10,
  },
  emblemBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0B1B36',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    fontSize: 13.5,
    color: '#52667D',
    marginTop: 3,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  illustrationWrapper: {
    width: 105,
    height: 85,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationImage: {
    width: '100%',
    height: '100%',
  },
  /* ROLE SWITCHER CAPSULE (Exact to Image) */
  roleTabsTrack: {
    height: 52,
    borderRadius: 9999,
    backgroundColor: '#EFF3F8',
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  roleTabButton: {
    flex: 1,
    height: '100%',
    borderRadius: 9999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleTabButtonActive: {
    backgroundColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 2,
  },
  roleTabButtonInactive: {
    backgroundColor: 'transparent',
  },
  roleTabText: {
    fontSize: 16,
    fontWeight: '600',
  },
  roleTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  roleTabTextInactive: {
    color: '#334155',
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorAlertText: {
    flex: 1,
    fontSize: 12.5,
    color: '#DC2626',
    fontWeight: '500',
    lineHeight: 17,
  },
  successAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 12,
  },
  successAlertText: {
    flex: 1,
    fontSize: 12.5,
    color: '#059669',
    fontWeight: '600',
  },
  /* PURE CLEAN FORM */
  cleanFormWrapper: {
    width: '100%',
    gap: 12,
  },
  inputGroup: {
    gap: 4,
  },
  pillInputWrapper: {
    height: 56,
    borderRadius: 9999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  pillInputFocused: {
    borderColor: '#0066FF',
    borderWidth: 1.5,
  },
  pillInputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FFF8F8',
  },
  pillTextInput: {
    flex: 1,
    fontSize: 15.5,
    color: '#0F172A',
    fontWeight: '500',
    height: '100%',
  },
  clearBtn: {
    padding: 4,
  },
  clearBadge: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBadgeText: {
    fontSize: 9.5,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  eyeBtn: {
    padding: 6,
  },
  fieldErrorText: {
    fontSize: 11.5,
    color: '#DC2626',
    fontWeight: '500',
    marginTop: 2,
    marginLeft: 16,
  },
  forgotPassWrapper: {
    alignItems: 'flex-end',
    marginTop: -2,
    marginBottom: 4,
  },
  forgotLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0066FF',
  },
  primaryButton: {
    width: '100%',
    height: 56,
    minHeight: 56,
    borderRadius: 9999,
    overflow: 'hidden',
    marginTop: 6,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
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
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  keepSignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 4,
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxBoxActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  keepSignedText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  /* THREE TRUST BADGES ROW (exact match to user cropped spec) */
  trustBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
  },
  trustBadgeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  trustBadgeTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    lineHeight: 14,
  },
  trustBadgeSub: {
    fontSize: 10,
    color: '#64748B',
    lineHeight: 13,
  },
  trustDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  /* PINNED FADED GREY LEGAL FOOTER */
  legalFooterGroup: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    paddingBottom: 6,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalLinkText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#94A3B8',
  },
  legalDividerText: {
    fontSize: 11,
    color: '#CBD5E1',
  },
  /* BOTTOM SHEET MODAL STYLES */
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 28,
    paddingHorizontal: 22,
    maxHeight: '82%',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 10,
  },
  modalHandle: {
    width: 40,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  modalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBodyScroll: {
    marginTop: 14,
    marginBottom: 16,
  },
  modalBodyContent: {
    paddingBottom: 10,
  },
  legalContentGroup: {
    gap: 12,
  },
  legalSectionHeading: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 4,
  },
  legalParagraph: {
    fontSize: 12.5,
    lineHeight: 19,
    color: '#475569',
  },
  modalActionBtn: {
    height: 48,
    borderRadius: 13,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  modalActionBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  HelpCircle,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react-native';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/auth';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAuthStore } from '@/store/authStore';

type RoleTab = 'STUDENT' | 'TEACHER';
type LegalModalType = 'privacy' | 'terms' | null;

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
  const [legalModalType, setLegalModalType] = useState<LegalModalType>(null);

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
    setSelectedRole(role);
    setServerError(null);
  };

  const handleHelpPress = () => {
    Alert.alert(
      'Campus IT Helpdesk',
      'For credential recovery, classroom enrollment, or institutional login issues, please contact your school administration office or email it-support@alphaeduhub.in.',
      [{ text: 'Close', style: 'cancel' }]
    );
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
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            automaticallyAdjustKeyboardInsets={true}
            bounces={true}
          >
            <View style={styles.contentWrapper}>
              {/* TOP SECTION: Branding, Portal Switcher & Form Card */}
              <View style={styles.topSection}>
                {/* Institution Brand Header */}
                <View style={styles.headerSection}>
                  <View style={styles.emblemBadge}>
                    <GraduationCap size={28} color="#0066FF" strokeWidth={2.4} />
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
                      size={16}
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
                      size={16}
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

                  {/* SOLID PRIMARY SIGN IN BUTTON */}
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
              </View>

              {/* LOWER SECTION: Fills lower space elegantly, leans legal footer to the bottom */}
              <View style={styles.bottomSection}>
                {/* Institutional IT Helpdesk Card */}
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={handleHelpPress}
                  style={styles.helpDeskCard}
                  accessibilityRole="button"
                  accessibilityLabel="Institutional IT Helpdesk"
                >
                  <View style={styles.helpDeskIconBox}>
                    <HelpCircle size={16} color="#0066FF" strokeWidth={2.2} />
                  </View>
                  <View style={styles.helpDeskTextCol}>
                    <Text style={styles.helpDeskTitle}>Need login assistance?</Text>
                    <Text style={styles.helpDeskSubtitle}>Campus IT Helpdesk & Support</Text>
                  </View>
                  <ArrowRight size={14} color="#94A3B8" strokeWidth={2} />
                </TouchableOpacity>

                {/* Institutional Trust Badges */}
                <View style={styles.trustBadgesRow}>
                  <View style={styles.trustBadgeItem}>
                    <ShieldCheck size={12} color="#059669" strokeWidth={2.4} />
                    <Text style={styles.trustBadgeText}>256-Bit SSL</Text>
                  </View>
                  <View style={styles.trustDot} />
                  <View style={styles.trustBadgeItem}>
                    <Lock size={12} color="#0066FF" strokeWidth={2.4} />
                    <Text style={styles.trustBadgeText}>FERPA Compliant</Text>
                  </View>
                  <View style={styles.trustDot} />
                  <View style={styles.trustBadgeItem}>
                    <CheckCircle2 size={12} color="#6366F1" strokeWidth={2.4} />
                    <Text style={styles.trustBadgeText}>Verified Tenant</Text>
                  </View>
                </View>

                {/* Pinned Faded Grey Legal Footer */}
                <View style={styles.legalFooterGroup}>
                  <Text style={styles.legalNoticeText}>
                    By signing in, you agree to Alpha Edu Hub&apos;s
                  </Text>
                  <View style={styles.legalLinksRow}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => setLegalModalType('privacy')}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Text style={styles.legalLinkText}>Privacy Policy</Text>
                    </TouchableOpacity>
                    <Text style={styles.legalDividerText}>•</Text>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => setLegalModalType('terms')}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Text style={styles.legalLinkText}>Terms & Conditions</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.copyrightText}>
                    Alpha Edu Hub • Academic Year 2026–27
                  </Text>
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
              <Pressable
                onPress={() => setLegalModalType(null)}
                style={styles.modalCloseBtn}
                hitSlop={10}
                accessibilityLabel="Close"
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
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
    top: 45,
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
    top: 290,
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
    top: 170,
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
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
  },
  contentWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    justifyContent: 'space-between',
  },
  topSection: {
    width: '100%',
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 14,
  },
  emblemBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#DBEAFE',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
    fontWeight: '500',
  },
  gatewayStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
    backgroundColor: 'rgba(240, 253, 244, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 3,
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
    fontSize: 10.5,
    fontWeight: '700',
    color: '#16A34A',
    letterSpacing: 0.2,
  },
  roleTabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(241, 245, 249, 0.85)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9.5,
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
    fontSize: 13,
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
    paddingVertical: 10,
    marginBottom: 12,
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
    paddingVertical: 10,
    marginBottom: 12,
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
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 18,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 3,
    gap: 15,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  forgotLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  inputContainer: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 13,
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
    marginTop: 3,
  },
  primaryButton: {
    width: '100%',
    height: 52,
    minHeight: 52,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 4,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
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
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  /* BOTTOM SECTION: Fills empty space & pins legal text in subtle faded grey */
  bottomSection: {
    width: '100%',
    marginTop: 18,
    gap: 14,
  },
  helpDeskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  helpDeskIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpDeskTextCol: {
    flex: 1,
  },
  helpDeskTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  helpDeskSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  trustBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  trustBadgeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  trustDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#CBD5E1',
  },
  legalFooterGroup: {
    alignItems: 'center',
    gap: 3,
    paddingTop: 2,
    paddingBottom: 4,
  },
  legalNoticeText: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '500',
    textAlign: 'center',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalLinkText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    textDecorationLine: 'underline',
  },
  legalDividerText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  copyrightText: {
    fontSize: 10.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  /* Bottom Sheet Modal Styles */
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

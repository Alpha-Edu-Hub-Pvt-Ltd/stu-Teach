import React, { useEffect, useState } from 'react';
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
import { router } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react-native';
import { getApiErrorMessage, getRetryAfterSeconds, isApiError } from '@/services/api';
import { authService } from '@/services/auth';
import { haptics } from '@/utils/haptics';

type ResetStep = 'REQUEST_OTP' | 'VERIFY_AND_RESET' | 'SUCCESS';

export default function ForgotPasswordScreen() {
  const [step, setStep] = useState<ResetStep>('REQUEST_OTP');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasDigit = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const passwordsMatch = Boolean(newPassword) && newPassword === confirmPassword;

  const handleRequestOtp = async () => {
    if (isSubmitting || cooldownSeconds > 0) {
      if (cooldownSeconds > 0) {
        setErrorMessage(`Please wait ${cooldownSeconds}s before requesting another code.`);
      }
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      void haptics.warning();
      setErrorMessage('Please enter your valid institutional email address.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await authService.requestPasswordResetOtp(cleanEmail);
      if (res.success) {
        void haptics.success();
        setInfoMessage(
          res.message ||
            'If an active account exists with this email, a 6-digit verification code has been sent.'
        );
        setCooldownSeconds(res.cooldownSeconds ?? 60);
        setStep('VERIFY_AND_RESET');
      } else {
        void haptics.error();
        setErrorMessage(res.error || 'Unable to send verification code.');
        if (res.cooldownSeconds) setCooldownSeconds(res.cooldownSeconds);
      }
    } catch (err) {
      void haptics.error();
      if (isApiError(err) && err.response?.status === 429) {
        const retrySec = getRetryAfterSeconds(err, 10);
        setCooldownSeconds(retrySec);
        setErrorMessage(`Too many requests. Please wait ${retrySec}s before trying again.`);
        return;
      }
      setErrorMessage(
        getApiErrorMessage(err, 'Unable to send verification code right now.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      void haptics.warning();
      setErrorMessage('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    if (!hasMinLen || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
      void haptics.warning();
      setErrorMessage(
        'Password must be 8+ characters with uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (!passwordsMatch) {
      void haptics.warning();
      setErrorMessage('Passwords do not match.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await authService.resetPasswordWithOtp({
        email: cleanEmail,
        otp: cleanOtp,
        newPassword,
        confirmPassword,
      });
      if (res.success) {
        void haptics.success();
        setStep('SUCCESS');
      } else {
        void haptics.error();
        setErrorMessage(res.error || 'Invalid or expired verification code.');
      }
    } catch (err) {
      void haptics.error();
      if (isApiError(err) && err.response?.status === 429) {
        const retrySec = getRetryAfterSeconds(err, 10);
        setCooldownSeconds(retrySec);
        setErrorMessage(`Too many attempts. Please wait ${retrySec}s before trying again.`);
        return;
      }
      setErrorMessage(
        getApiErrorMessage(err, 'Unable to reset password. Please check your code.')
      );
    } finally {
      setIsSubmitting(false);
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
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            <View>
              <Pressable
                onPress={() => {
                  if (step === 'VERIFY_AND_RESET') {
                    setErrorMessage(null);
                    setStep('REQUEST_OTP');
                  } else {
                    router.back();
                  }
                }}
                hitSlop={10}
                style={styles.backButton}
                accessibilityLabel="Go back"
              >
                <ArrowLeft size={20} color="#1E293B" />
              </Pressable>

              <View style={styles.iconBox}>
                {step === 'SUCCESS' ? (
                  <CheckCircle2 size={28} color="#16A34A" />
                ) : step === 'VERIFY_AND_RESET' ? (
                  <KeyRound size={28} color="#0066FF" />
                ) : (
                  <Mail size={28} color="#0066FF" />
                )}
              </View>

              <Text style={styles.title}>
                {step === 'SUCCESS'
                  ? 'Password Updated'
                  : step === 'VERIFY_AND_RESET'
                  ? 'Verify Code & Reset'
                  : 'Reset your password'}
              </Text>
              <Text style={styles.subtitle}>
                {step === 'SUCCESS'
                  ? 'Your password has been securely updated. You can now sign in with your new credentials.'
                  : step === 'VERIFY_AND_RESET'
                  ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()} and choose a strong new password.`
                  : 'Enter your registered institutional email address to receive a 6-digit verification code.'}
              </Text>

              {errorMessage && (
                <View style={styles.errorBanner}>
                  <AlertCircle size={18} color="#DC2626" style={{ marginTop: 2 }} />
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              {infoMessage && step === 'VERIFY_AND_RESET' && !errorMessage && (
                <View style={styles.infoBanner}>
                  <ShieldCheck size={18} color="#0066FF" style={{ marginTop: 2 }} />
                  <Text style={styles.infoText}>{infoMessage}</Text>
                </View>
              )}

              {step === 'REQUEST_OTP' && (
                <View style={styles.stepSectionLg}>
                  <View>
                    <Text style={styles.fieldLabel}>Registered Email Address</Text>
                    <View style={styles.inputRow}>
                      <Mail size={18} color="#64748B" />
                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        placeholder="Registered Email"
                        placeholderTextColor="#94A3B8"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="send"
                        onSubmitEditing={() => void handleRequestOtp()}
                        style={styles.textInput}
                      />
                    </View>
                  </View>

                  <View style={styles.noteBox}>
                    <Text style={styles.noteText}>
                      We&apos;ll send a 6-digit code valid for 10 minutes to your registered email (and SMS if a mobile number is on file).
                    </Text>
                  </View>
                </View>
              )}

              {step === 'VERIFY_AND_RESET' && (
                <View style={styles.stepSectionMd}>
                  <View>
                    <View style={styles.otpHeaderRow}>
                      <Text style={styles.fieldLabelNoMargin}>
                        6-Digit Verification Code
                      </Text>
                      <Pressable
                        disabled={cooldownSeconds > 0 || isSubmitting}
                        onPress={() => void handleRequestOtp()}
                      >
                        <Text
                          style={[
                            styles.resendText,
                            cooldownSeconds > 0
                              ? styles.resendDisabled
                              : styles.resendActive,
                          ]}
                        >
                          {cooldownSeconds > 0 ? `Resend in ${cooldownSeconds}s` : 'Resend Code'}
                        </Text>
                      </Pressable>
                    </View>
                    <TextInput
                      value={otp}
                      onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      placeholderTextColor="#94A3B8"
                      keyboardType="number-pad"
                      maxLength={6}
                      style={styles.otpInput}
                    />
                  </View>

                  <View>
                    <Text style={styles.fieldLabel}>New Password</Text>
                    <View style={styles.inputRow}>
                      <Lock size={18} color="#64748B" />
                      <TextInput
                        value={newPassword}
                        onChangeText={setNewPassword}
                        placeholder="Create strong password"
                        placeholderTextColor="#94A3B8"
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        style={styles.textInput}
                      />
                      <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
                        {showPassword ? (
                          <Eye size={18} color="#475569" />
                        ) : (
                          <EyeOff size={18} color="#475569" />
                        )}
                      </Pressable>
                    </View>
                  </View>

                  <View>
                    <Text style={styles.fieldLabel}>Confirm New Password</Text>
                    <View style={styles.inputRow}>
                      <Lock size={18} color="#64748B" />
                      <TextInput
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Re-enter new password"
                        placeholderTextColor="#94A3B8"
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        returnKeyType="go"
                        onSubmitEditing={() => void handleResetPassword()}
                        style={styles.textInput}
                      />
                    </View>
                  </View>

                  {/* Password rules checklist */}
                  <View style={styles.rulesWrap}>
                    {[
                      { label: '8+ chars', ok: hasMinLen },
                      { label: 'Uppercase', ok: hasUpper },
                      { label: 'Lowercase', ok: hasLower },
                      { label: 'Number', ok: hasDigit },
                      { label: 'Symbol', ok: hasSpecial },
                      { label: 'Matches', ok: passwordsMatch },
                    ].map((rule) => (
                      <View
                        key={rule.label}
                        style={[
                          styles.ruleChip,
                          rule.ok ? styles.ruleChipOk : styles.ruleChipDefault,
                        ]}
                      >
                        <Text
                          style={[
                            styles.ruleText,
                            rule.ok ? styles.ruleTextOk : styles.ruleTextDefault,
                          ]}
                        >
                          {rule.ok ? '✓ ' : ''}
                          {rule.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>

            <View style={styles.footerActions}>
              {step === 'REQUEST_OTP' && (
                <>
                  <Pressable
                    disabled={isSubmitting || cooldownSeconds > 0}
                    onPress={() => void handleRequestOtp()}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      (isSubmitting || cooldownSeconds > 0) && styles.buttonDisabled,
                      pressed && !(isSubmitting || cooldownSeconds > 0) && styles.primaryButtonPressed,
                    ]}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.primaryButtonText}>
                        {cooldownSeconds > 0
                          ? `Wait ${cooldownSeconds}s`
                          : 'Send Reset Code'}
                      </Text>
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => router.back()}
                    style={styles.secondaryLinkBtn}
                  >
                    <Text style={styles.secondaryLinkText}>Back to Sign In</Text>
                  </Pressable>
                </>
              )}

              {step === 'VERIFY_AND_RESET' && (
                <Pressable
                  disabled={isSubmitting}
                  onPress={() => void handleResetPassword()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    isSubmitting && styles.buttonDisabled,
                    pressed && !isSubmitting && styles.primaryButtonPressed,
                  ]}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Verify &amp; Reset Password
                    </Text>
                  )}
                </Pressable>
              )}

              {step === 'SUCCESS' && (
                <Pressable
                  onPress={() => router.replace('/(auth)/login')}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.primaryButtonPressed,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>Sign In Now</Text>
                </Pressable>
              )}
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
  flex1: {
    flex: 1,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  iconBox: {
    marginTop: 24,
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
    lineHeight: 24,
    color: '#64748B',
  },
  errorBanner: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    padding: 14,
  },
  errorText: {
    marginLeft: 10,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 20,
    color: '#B91C1C',
  },
  infoBanner: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    padding: 14,
  },
  infoText: {
    marginLeft: 10,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 20,
    color: '#1E40AF',
  },
  stepSectionLg: {
    marginTop: 24,
    gap: 16,
  },
  stepSectionMd: {
    marginTop: 20,
    gap: 16,
  },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: '#475569',
  },
  fieldLabelNoMargin: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: '#475569',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
  },
  textInput: {
    marginLeft: 12,
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    fontWeight: '500',
    color: '#0F172A',
  },
  noteBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 16,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 20,
    color: '#475569',
  },
  otpHeaderRow: {
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resendText: {
    fontSize: 12,
    fontWeight: '700',
  },
  resendDisabled: {
    color: '#94A3B8',
  },
  resendActive: {
    color: '#0066FF',
  },
  otpInput: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    paddingVertical: 14,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 6,
    color: '#0F172A',
  },
  rulesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ruleChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  ruleChipOk: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  ruleChipDefault: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  ruleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  ruleTextOk: {
    color: '#047857',
  },
  ruleTextDefault: {
    color: '#64748B',
  },
  footerActions: {
    marginTop: 32,
    gap: 12,
  },
  primaryButton: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#0066FF',
  },
  primaryButtonPressed: {
    backgroundColor: '#0052CC',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryLinkBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
});

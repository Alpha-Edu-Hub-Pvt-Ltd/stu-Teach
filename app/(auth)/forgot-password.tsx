import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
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
import { isAxiosError } from 'axios';
import { getApiErrorMessage, getRetryAfterSeconds } from '@/services/api';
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
      if (isAxiosError(err) && err.response?.status === 429) {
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
      if (isAxiosError(err) && err.response?.status === 429) {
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
    <SafeAreaView className="flex-1 bg-white">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full max-w-[440px] self-center flex-1 px-6 pt-4 pb-8 justify-between">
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
                className="h-11 w-11 items-center justify-center rounded-full bg-slate-100"
                accessibilityLabel="Go back"
              >
                <ArrowLeft size={20} color="#1E293B" />
              </Pressable>

              <View className="mt-6 h-14 w-14 items-center justify-center rounded-2xl bg-blue-50">
                {step === 'SUCCESS' ? (
                  <CheckCircle2 size={28} color="#16A34A" />
                ) : step === 'VERIFY_AND_RESET' ? (
                  <KeyRound size={28} color="#0066FF" />
                ) : (
                  <Mail size={28} color="#0066FF" />
                )}
              </View>

              <Text className="mt-5 text-[26px] font-extrabold text-slate-900">
                {step === 'SUCCESS'
                  ? 'Password Updated'
                  : step === 'VERIFY_AND_RESET'
                  ? 'Verify Code & Reset'
                  : 'Reset your password'}
              </Text>
              <Text className="mt-2 text-[15px] leading-6 text-slate-500">
                {step === 'SUCCESS'
                  ? 'Your password has been securely updated. You can now sign in with your new credentials.'
                  : step === 'VERIFY_AND_RESET'
                  ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()} and choose a strong new password.`
                  : 'Enter your registered institutional email address to receive a 6-digit verification code.'}
              </Text>

              {errorMessage && (
                <View className="mt-4 flex-row items-start rounded-2xl border border-red-200 bg-red-50 p-3.5">
                  <AlertCircle size={18} color="#DC2626" style={{ marginTop: 2 }} />
                  <Text className="ml-2.5 flex-1 text-xs font-semibold leading-5 text-red-700">
                    {errorMessage}
                  </Text>
                </View>
              )}

              {infoMessage && step === 'VERIFY_AND_RESET' && !errorMessage && (
                <View className="mt-4 flex-row items-start rounded-2xl border border-blue-200 bg-blue-50 p-3.5">
                  <ShieldCheck size={18} color="#0066FF" style={{ marginTop: 2 }} />
                  <Text className="ml-2.5 flex-1 text-xs font-semibold leading-5 text-blue-800">
                    {infoMessage}
                  </Text>
                </View>
              )}

              {step === 'REQUEST_OTP' && (
                <View className="mt-6 gap-4">
                  <View>
                    <Text className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      Registered Email Address
                    </Text>
                    <View className="h-13 flex-row items-center rounded-2xl border border-slate-200 bg-slate-50 px-4">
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
                        className="ml-3 flex-1 py-3.5 text-[15px] font-medium text-slate-900"
                      />
                    </View>
                  </View>

                  <View className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <Text className="text-xs leading-5 text-slate-600">
                      We&apos;ll send a 6-digit code valid for 10 minutes to your registered email (and SMS if a mobile number is on file).
                    </Text>
                  </View>
                </View>
              )}

              {step === 'VERIFY_AND_RESET' && (
                <View className="mt-5 gap-4">
                  <View>
                    <View className="mb-1.5 flex-row items-center justify-between">
                      <Text className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        6-Digit Verification Code
                      </Text>
                      <Pressable
                        disabled={cooldownSeconds > 0 || isSubmitting}
                        onPress={() => void handleRequestOtp()}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            cooldownSeconds > 0 ? 'text-slate-400' : 'text-[#0066FF]'
                          }`}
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
                      className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-lg font-bold tracking-[6px] text-slate-900"
                    />
                  </View>

                  <View>
                    <Text className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      New Password
                    </Text>
                    <View className="flex-row items-center rounded-2xl border border-slate-200 bg-slate-50 px-4">
                      <Lock size={18} color="#64748B" />
                      <TextInput
                        value={newPassword}
                        onChangeText={setNewPassword}
                        placeholder="Create strong password"
                        placeholderTextColor="#94A3B8"
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        className="ml-3 flex-1 py-3.5 text-[15px] font-medium text-slate-900"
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
                    <Text className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      Confirm New Password
                    </Text>
                    <View className="flex-row items-center rounded-2xl border border-slate-200 bg-slate-50 px-4">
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
                        className="ml-3 flex-1 py-3.5 text-[15px] font-medium text-slate-900"
                      />
                    </View>
                  </View>

                  {/* Password rules checklist */}
                  <View className="flex-row flex-wrap gap-2">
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
                        className={`rounded-full px-2.5 py-1 border ${
                          rule.ok
                            ? 'border-emerald-200 bg-emerald-50'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-bold ${
                            rule.ok ? 'text-emerald-700' : 'text-slate-500'
                          }`}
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

            <View className="mt-8 gap-3">
              {step === 'REQUEST_OTP' && (
                <>
                  <Pressable
                    disabled={isSubmitting || cooldownSeconds > 0}
                    onPress={() => void handleRequestOtp()}
                    className={`h-14 items-center justify-center rounded-full bg-[#0066FF] ${
                      isSubmitting || cooldownSeconds > 0 ? 'opacity-70' : 'active:bg-[#0052CC]'
                    }`}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text className="text-[16px] font-bold text-white">
                        {cooldownSeconds > 0
                          ? `Wait ${cooldownSeconds}s`
                          : 'Send Reset Code'}
                      </Text>
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => router.back()}
                    className="h-11 items-center justify-center"
                  >
                    <Text className="text-sm font-semibold text-slate-500">
                      Back to Sign In
                    </Text>
                  </Pressable>
                </>
              )}

              {step === 'VERIFY_AND_RESET' && (
                <Pressable
                  disabled={isSubmitting}
                  onPress={() => void handleResetPassword()}
                  className={`h-14 items-center justify-center rounded-full bg-[#0066FF] ${
                    isSubmitting ? 'opacity-70' : 'active:bg-[#0052CC]'
                  }`}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text className="text-[16px] font-bold text-white">
                      Verify &amp; Reset Password
                    </Text>
                  )}
                </Pressable>
              )}

              {step === 'SUCCESS' && (
                <Pressable
                  onPress={() => router.replace('/(auth)/login')}
                  className="h-14 items-center justify-center rounded-full bg-[#0066FF] active:bg-[#0052CC]"
                >
                  <Text className="text-[16px] font-bold text-white">
                    Sign In Now
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { haptics } from '@/utils/haptics';

interface ChangePasswordModalProps {
  visible: boolean;
  email: string;
  onClose: () => void;
}

export function ChangePasswordModal({
  visible,
  email,
  onClose,
}: ChangePasswordModalProps) {
  const markPasswordChanged = useAuthStore((s) => s.markPasswordChanged);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!email?.trim()) {
      void haptics.error();
      setPasswordError('Account email is missing. Please sign in again.');
      return;
    }
    if (!oldPassword.trim()) {
      void haptics.error();
      setPasswordError('Please enter your current password');
      return;
    }
    const hasComplexity =
      newPassword.length >= 8 &&
      /[A-Z]/.test(newPassword) &&
      /[a-z]/.test(newPassword) &&
      /[0-9]/.test(newPassword) &&
      /[^A-Za-z0-9]/.test(newPassword);
    if (!hasComplexity) {
      void haptics.error();
      setPasswordError(
        'New password must be 8+ chars with uppercase, lowercase, number, and symbol'
      );
      return;
    }
    if (newPassword === oldPassword) {
      void haptics.error();
      setPasswordError('New password must be different from your current password');
      return;
    }
    if (newPassword !== confirmPassword) {
      void haptics.error();
      setPasswordError('Passwords do not match');
      return;
    }

    try {
      setIsChangingPassword(true);
      const res = await authService.changePassword({
        email,
        oldPassword,
        newPassword,
      });

      if (res.success) {
        void haptics.success();
        await markPasswordChanged(res.token);
        setPasswordSuccess('Password changed successfully!');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        closeTimerRef.current = setTimeout(() => {
          onClose();
          setPasswordSuccess(null);
        }, 1200);
      } else {
        void haptics.error();
        setPasswordError(res.error || 'Failed to update password.');
      }
    } catch (error) {
      void haptics.error();
      setPasswordError(
        getApiErrorMessage(error, 'Failed to update password. Please try again.')
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalBackdrop}
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalIconBox}>
              <Lock size={20} color="#0066FF" />
            </View>
            <Text style={styles.modalTitle}>Change Password</Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          {passwordError && (
            <View style={styles.modalErrorBox}>
              <Text style={styles.modalErrorText}>{passwordError}</Text>
            </View>
          )}

          {passwordSuccess && (
            <View style={styles.modalSuccessBox}>
              <Text style={styles.modalSuccessText}>{passwordSuccess}</Text>
            </View>
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ maxHeight: 360 }}
          >
          <View style={styles.modalInputs}>
            <Text style={styles.inputLabel}>Current Password</Text>
            <View style={styles.passwordInputWrapper}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter current password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showOldPassword}
                value={oldPassword}
                onChangeText={setOldPassword}
                autoCapitalize="none"
              />
              <Pressable
                onPress={() => setShowOldPassword((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={showOldPassword ? 'Hide current password' : 'Show current password'}
                style={styles.eyeBtn}
              >
                {showOldPassword ? (
                  <Eye size={18} color="#64748B" />
                ) : (
                  <EyeOff size={18} color="#64748B" />
                )}
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>New Password (min 8 characters)</Text>
            <View style={styles.passwordInputWrapper}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter new password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showNewPassword}
                value={newPassword}
                onChangeText={setNewPassword}
                autoCapitalize="none"
              />
              <Pressable
                onPress={() => setShowNewPassword((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={showNewPassword ? 'Hide new password' : 'Show new password'}
                style={styles.eyeBtn}
              >
                {showNewPassword ? (
                  <Eye size={18} color="#64748B" />
                ) : (
                  <EyeOff size={18} color="#64748B" />
                )}
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Confirm New Password</Text>
            <View style={styles.passwordInputWrapper}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Re-type new password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showConfirmPassword}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                autoCapitalize="none"
              />
              <Pressable
                onPress={() => setShowConfirmPassword((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                style={styles.eyeBtn}
              >
                {showConfirmPassword ? (
                  <Eye size={18} color="#64748B" />
                ) : (
                  <EyeOff size={18} color="#64748B" />
                )}
              </Pressable>
            </View>
          </View>
          </ScrollView>

          <View style={styles.modalActionButtons}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSubmit()}
              disabled={isChangingPassword}
              style={styles.submitBtn}
            >
              {isChangingPassword ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Update Password</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 36,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalErrorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  modalErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
  },
  modalSuccessBox: {
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  modalSuccessText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#047857',
  },
  modalInputs: {
    gap: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  passwordInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  eyeBtn: {
    paddingLeft: 10,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  submitBtn: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

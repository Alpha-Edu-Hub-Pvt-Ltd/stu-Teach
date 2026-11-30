import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { KeyRound, X } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

interface PasswordNoticeModalProps {
  visible: boolean;
  onClose: () => void;
  onGoToProfile?: () => void;
  accentColor?: string;
  role?: 'TEACHER' | 'STUDENT';
}

export function PasswordNoticeModal({
  visible,
  onClose,
  onGoToProfile,
  accentColor = '#0066FF',
  role = 'STUDENT',
}: PasswordNoticeModalProps) {
  const isTeacher = role === 'TEACHER';
  const effectiveAccent = accentColor || (isTeacher ? '#059669' : '#0066FF');

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Dismiss background"
        />

        <View style={styles.modalCard}>
          {/* Header Bar with Crossbar (X) */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: isTeacher ? '#ECFDF5' : '#EFF6FF' },
              ]}
            >
              <KeyRound
                size={22}
                color={effectiveAccent}
                strokeWidth={2.2}
              />
            </View>

            {/* Crossbar Close Button */}
            <AnimatedPressable
              onPress={() => {
                void haptics.selection();
                onClose();
              }}
              scaleTo={0.88}
              haptic="selection"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.crossbarButton}
              accessibilityRole="button"
              accessibilityLabel="Close notification"
            >
              <X size={18} color="#64748B" strokeWidth={2.2} />
            </AnimatedPressable>
          </View>

          {/* Modal Content */}
          <View style={styles.body}>
            <Text style={styles.modalTitle}>Update Your Password</Text>
            <Text style={styles.modalDescription}>
              You can change your password from the profile section anytime at your convenience.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <AnimatedPressable
              onPress={() => {
                void haptics.selection();
                onClose();
              }}
              scaleTo={0.96}
              haptic="selection"
              style={styles.dismissButton}
            >
              <Text style={styles.dismissButtonText}>Got It</Text>
            </AnimatedPressable>

            {onGoToProfile ? (
              <AnimatedPressable
                onPress={() => {
                  void haptics.impact('medium');
                  onClose();
                  onGoToProfile();
                }}
                scaleTo={0.96}
                haptic="medium"
                style={[
                  styles.profileButton,
                  { backgroundColor: effectiveAccent },
                ]}
              >
                <Text style={styles.profileButtonText}>Go to Profile</Text>
              </AnimatedPressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
      },
      android: {
        elevation: 8,
      },
    }),
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crossbarButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  crossbarButtonPressed: {
    backgroundColor: '#E2E8F0',
    transform: [{ scale: 0.94 }],
  },
  body: {
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  modalDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  dismissButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissButtonPressed: {
    backgroundColor: '#F1F5F9',
  },
  dismissButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  profileButton: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  profileButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

import React, { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react-native';
import { AppDialogButton, AppDialogVariant, useDialogStore } from '@/store/dialogStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

const VARIANT_CONFIG = {
  success: {
    bg: '#ECFDF5',
    border: '#A7F3D0',
    iconColor: '#059669',
    primaryBg: '#059669',
    Icon: CheckCircle2,
  },
  danger: {
    bg: '#FEF2F2',
    border: '#FECACA',
    iconColor: '#DC2626',
    primaryBg: '#DC2626',
    Icon: AlertTriangle,
  },
  warning: {
    bg: '#FFFBEB',
    border: '#FDE68A',
    iconColor: '#D97706',
    primaryBg: '#0066FF',
    Icon: AlertCircle,
  },
  info: {
    bg: '#EFF6FF',
    border: '#BFDBFE',
    iconColor: '#0066FF',
    primaryBg: '#0066FF',
    Icon: Info,
  },
} as const;

function AppDialogOverlay({
  title,
  message,
  buttons,
  variant,
  onPressButton,
  onDismiss,
}: {
  title: string;
  message: string;
  buttons: AppDialogButton[];
  variant: AppDialogVariant;
  onPressButton: (btn: AppDialogButton) => void;
  onDismiss: () => void;
}) {
  const config = VARIANT_CONFIG[variant];
  const IconComponent = config.Icon;
  const useVerticalStack = buttons.length > 2;

  return (
    <Pressable style={styles.backdrop} onPress={onDismiss}>
      <Pressable style={styles.card} onPress={() => {}}>
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: config.bg, borderColor: config.border },
          ]}
        >
          <IconComponent size={24} color={config.iconColor} strokeWidth={2.2} />
        </View>

        <Text style={styles.title}>{title}</Text>
        {Boolean(message) && <Text style={styles.message}>{message}</Text>}

        <View
          style={[
            styles.actionsContainer,
            useVerticalStack ? styles.actionsVertical : styles.actionsHorizontal,
          ]}
        >
          {buttons.map((btn, idx) => {
            const isCancel = btn.style === 'cancel';
            const isDestructive = btn.style === 'destructive';
            return (
              <AnimatedPressable
                key={`${btn.text || 'btn'}-${idx}`}
                onPress={() => onPressButton(btn)}
                scaleTo={0.97}
                haptic="none"
                style={[
                  styles.actionBtn,
                  !useVerticalStack && styles.actionBtnFlex,
                  isCancel
                    ? styles.cancelBtn
                    : isDestructive
                      ? styles.destructiveBtn
                      : { backgroundColor: config.primaryBg },
                ]}
                accessibilityRole="button"
                accessibilityLabel={btn.text || 'OK'}
              >
                <Text
                  style={[
                    styles.actionText,
                    isCancel ? styles.cancelText : styles.primaryText,
                  ]}
                >
                  {btn.text || 'OK'}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </Pressable>
    </Pressable>
  );
}

function useDialogHandlers() {
  const visible = useDialogStore((s) => s.visible);
  const title = useDialogStore((s) => s.title);
  const message = useDialogStore((s) => s.message);
  const buttons = useDialogStore((s) => s.buttons);
  const variant = useDialogStore((s) => s.variant);
  const modalHostCount = useDialogStore((s) => s.modalHostCount);
  const hide = useDialogStore((s) => s.hide);

  const handlePressButton = (btn: AppDialogButton) => {
    void haptics.selection();
    hide();
    btn.onPress?.();
  };

  const handleDismiss = () => {
    const cancelBtn = buttons.find((b) => b.style === 'cancel');
    if (cancelBtn) {
      handlePressButton(cancelBtn);
      return;
    }
    if (buttons.length === 1) {
      handlePressButton(buttons[0]);
      return;
    }
    hide();
  };

  return {
    visible,
    title,
    message,
    buttons,
    variant,
    modalHostCount,
    handlePressButton,
    handleDismiss,
  };
}

export function AppDialog() {
  const {
    visible,
    title,
    message,
    buttons,
    variant,
    modalHostCount,
    handlePressButton,
    handleDismiss,
  } = useDialogHandlers();

  if (!visible || (Platform.OS === 'ios' && modalHostCount > 0)) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <AppDialogOverlay
        title={title}
        message={message}
        buttons={buttons}
        variant={variant}
        onPressButton={handlePressButton}
        onDismiss={handleDismiss}
      />
    </Modal>
  );
}

/**
 * Mount inside child <Modal> sheets so dialogs render inline on iOS without
 * triggering UIKit's nested modal presentation block.
 */
export function AppDialogPortalHost() {
  const registerModalHost = useDialogStore((s) => s.registerModalHost);
  const {
    visible,
    title,
    message,
    buttons,
    variant,
    handlePressButton,
    handleDismiss,
  } = useDialogHandlers();

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    return registerModalHost();
  }, [registerModalHost]);

  if (Platform.OS !== 'ios' || !visible) {
    return null;
  }

  return (
    <View style={styles.inlinePortalOverlay}>
      <AppDialogOverlay
        title={title}
        message={message}
        buttons={buttons}
        variant={variant}
        onPressButton={handlePressButton}
        onDismiss={handleDismiss}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  inlinePortalOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 16,
  },
  iconBadge: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
  },
  actionsContainer: {
    width: '100%',
    marginTop: 20,
    gap: 10,
  },
  actionsHorizontal: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsVertical: {
    flexDirection: 'column',
  },
  actionBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnFlex: {
    flex: 1,
  },
  cancelBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  destructiveBtn: {
    backgroundColor: '#DC2626',
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  cancelText: {
    color: '#475569',
  },
  primaryText: {
    color: '#FFFFFF',
  },
});

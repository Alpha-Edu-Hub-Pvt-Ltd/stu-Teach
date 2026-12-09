import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import {
  createRazorpayPaymentSession,
  RazorpayLinkSession,
  verifyRazorpayPaymentSession,
} from '@/services/razorpay';
import { supabaseDataService } from '@/services/supabase';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';
import { showAppAlert } from '@/store/dialogStore';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

interface FeePaymentModalProps {
  amountDue: number;
  studentName: string;
  studentCode: string;
  studentId?: string;
  institutionId?: string;
  studentClassLabel: string;
  studentEmail: string;
  studentPhone: string;
  onClose: () => void;
  onPaymentSuccess: () => Promise<void> | void;
}

export function FeePaymentModal({
  amountDue,
  studentName,
  studentCode,
  studentId,
  institutionId,
  studentClassLabel,
  studentEmail,
  studentPhone,
  onClose,
  onPaymentSuccess,
}: FeePaymentModalProps) {
  const [payStage, setPayStage] = useState<'DETAILS' | 'CHECKOUT_OPEN'>('DETAILS');
  const [customPayAmount, setCustomPayAmount] = useState(() =>
    amountDue > 0 ? String(amountDue) : ''
  );
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [activePaymentSession, setActivePaymentSession] = useState<RazorpayLinkSession | null>(null);
  const isVerifyingRef = useRef(false);
  const isMountedRef = useRef(true);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleProceedRazorpay = async () => {
    const parsedAmount = Number(customPayAmount.trim());
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      void haptics.warning();
      showAppAlert('Invalid Amount', 'Please enter a valid payment amount greater than ₹0.');
      return;
    }

    setIsCreatingSession(true);
    void haptics.impact('medium');
    try {
      const session = await createRazorpayPaymentSession({
        amountInRupees: parsedAmount,
        studentName,
        studentCode,
        studentId,
        institutionId,
        classGrade: studentClassLabel,
        email: studentEmail === '—' ? '' : studentEmail,
        phone: studentPhone === '—' ? '' : studentPhone,
      });

      setActivePaymentSession(session);
      setPayStage('CHECKOUT_OPEN');
      await Linking.openURL(session.shortUrl);
    } catch (err: any) {
      void haptics.error();
      showAppAlert(
        'Razorpay Checkout',
        err?.response?.data?.error || err?.message || 'Unable to start Razorpay checkout right now.'
      );
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleVerifyRazorpayPayment = useCallback(
    async (options?: { silentPending?: boolean }) => {
      if (!activePaymentSession || isVerifyingRef.current) return;
      isVerifyingRef.current = true;
      setIsVerifyingPayment(true);
      try {
        const verification = await verifyRazorpayPaymentSession(activePaymentSession.paymentLinkId, {
          studentCode,
          studentId,
          institutionId,
          amountInRupees: activePaymentSession.amountInRupees,
          title: `Academic Fee Payment (${studentClassLabel})`,
        });
        if (!verification.isPaid) {
          if (!options?.silentPending) {
            void haptics.warning();
            showAppAlert(
              'Payment Pending',
              `Current Razorpay status: "${verification.status}". Complete the checkout in your browser, then tap Verify again.`
            );
          }
          return;
        }

        const paidAmount = verification.amountPaidInRupees ?? activePaymentSession.amountInRupees;
        let receiptNumber = verification.receipt?.receipt_number;
        let updatedStatus = verification.fee_status;

        if (!receiptNumber) {
          const result = await supabaseDataService.recordStudentFeePayment({
            student_code: studentCode,
            student_id: studentId,
            institution_id: institutionId,
            amount_paid: paidAmount,
            payment_mode: 'Razorpay Gateway',
            transaction_id: verification.paymentId || activePaymentSession.paymentLinkId,
            title: `Academic Fee Payment (${studentClassLabel})`,
            breakdown: { 'Institutional Fee Payment': paidAmount },
          });
          receiptNumber = result.receipt.receipt_number;
          updatedStatus = result.fee_status;
        }

        void haptics.success();
        onClose();
        await onPaymentSuccess();

        showAppAlert(
          'Payment Successful',
          `${formatCurrency(paidAmount)} paid via Razorpay.\nReceipt: ${receiptNumber || 'Recorded'}\nUpdated Status: ${(updatedStatus || 'paid').toUpperCase()}`
        );
      } catch (err: any) {
        if (!options?.silentPending) {
          void haptics.error();
          showAppAlert(
            'Verification Error',
            err?.response?.data?.error || err?.message || 'Unable to verify payment status right now.'
          );
        }
      } finally {
        isVerifyingRef.current = false;
        if (isMountedRef.current) {
          setIsVerifyingPayment(false);
        }
      }
    },
    [
      activePaymentSession,
      institutionId,
      onClose,
      onPaymentSuccess,
      studentClassLabel,
      studentCode,
      studentId,
    ]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const prevAppState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (
        prevAppState !== 'active' &&
        nextAppState === 'active' &&
        payStage === 'CHECKOUT_OPEN' &&
        activePaymentSession
      ) {
        void handleVerifyRazorpayPayment({ silentPending: true });
      }
    });

    return () => {
      subscription.remove();
    };
  }, [activePaymentSession, handleVerifyRazorpayPayment, payStage]);

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.payModalBackdrop}
      >
        <View style={styles.payModalSheet}>
          <View style={styles.payModalHeader}>
            <View style={styles.voucherHeaderLeft}>
              <View style={styles.razorpaySmallIcon}>
                <CreditCard size={18} color="#FFFFFF" strokeWidth={2.2} />
              </View>
              <View>
                <Text style={styles.payModalTitle}>Pay with Razorpay</Text>
                <Text style={styles.payModalSub}>
                  {payStage === 'DETAILS'
                    ? 'Confirm student details & enter amount'
                    : 'Complete checkout & verify transaction'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.modalCloseBtn}
              hitSlop={8}
            >
              <X size={20} color="#64748B" strokeWidth={2.2} />
            </Pressable>
          </View>

          {payStage === 'DETAILS' ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 14, paddingBottom: 16 }}
            >
              {/* Basic Student Details from Database */}
              <View style={styles.studentDetailsCard}>
                <Text style={styles.detailsSectionTitle}>PAYEE / STUDENT DETAILS</Text>

                <View style={styles.detailLine}>
                  <View style={styles.detailIconLabel}>
                    <User size={14} color="#64748B" />
                    <Text style={styles.detailKey}>Student Name</Text>
                  </View>
                  <Text style={styles.detailVal}>{studentName}</Text>
                </View>

                <View style={styles.detailLine}>
                  <View style={styles.detailIconLabel}>
                    <GraduationCap size={14} color="#64748B" />
                    <Text style={styles.detailKey}>Class &amp; Section</Text>
                  </View>
                  <Text style={styles.detailVal}>{studentClassLabel}</Text>
                </View>

                <View style={styles.detailLine}>
                  <View style={styles.detailIconLabel}>
                    <Mail size={14} color="#64748B" />
                    <Text style={styles.detailKey}>Email / Gmail</Text>
                  </View>
                  <Text style={styles.detailVal} numberOfLines={1}>
                    {studentEmail}
                  </Text>
                </View>

                <View style={[styles.detailLine, { borderBottomWidth: 0 }]}>
                  <View style={styles.detailIconLabel}>
                    <Phone size={14} color="#64748B" />
                    <Text style={styles.detailKey}>Phone Number</Text>
                  </View>
                  <Text style={styles.detailVal}>{studentPhone}</Text>
                </View>
              </View>

              {/* Editable Amount to Pay */}
              <View style={styles.amountInputSection}>
                <View style={styles.amountHeaderRow}>
                  <Text style={styles.amountLabel}>Amount to Pay (₹)</Text>
                  {amountDue > 0 && (
                    <Pressable
                      onPress={() => {
                        void haptics.selection();
                        setCustomPayAmount(String(amountDue));
                      }}
                      style={styles.fullDueChip}
                    >
                      <Text style={styles.fullDueChipText}>
                        Fill Balance ({formatCurrency(amountDue)})
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.amountInputBox}>
                  <Text style={styles.rupeePrefix}>₹</Text>
                  <TextInput
                    style={styles.amountTextInput}
                    value={customPayAmount}
                    onChangeText={(text) => setCustomPayAmount(text.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="Enter amount (e.g. 5000)"
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                {Number(customPayAmount) > 0 && (
                  <View style={styles.balancePreviewBox}>
                    <Text style={styles.balancePreviewText}>
                      Balance due after payment:{' '}
                      <Text style={{ fontWeight: '800', color: '#0F172A' }}>
                        {formatCurrency(Math.max(0, amountDue - Number(customPayAmount)))}
                      </Text>{' '}
                      (Status:{' '}
                      <Text style={{ fontWeight: '800', color: '#059669' }}>
                        {amountDue - Number(customPayAmount) <= 0 ? 'PAID' : 'PARTIAL'}
                      </Text>
                      )
                    </Text>
                  </View>
                )}
              </View>

              {/* Proceed to Razorpay Button */}
              <AnimatedPressable
                onPress={handleProceedRazorpay}
                disabled={isCreatingSession}
                scaleTo={0.97}
                style={[styles.razorpayProceedBtn, isCreatingSession && { opacity: 0.75 }]}
              >
                {isCreatingSession ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <ShieldCheck size={18} color="#FFFFFF" strokeWidth={2.4} />
                )}
                <Text style={styles.razorpayProceedText}>
                  {isCreatingSession
                    ? 'Initializing Razorpay...'
                    : Number(customPayAmount) > 0
                    ? `Proceed to Pay ${formatCurrency(Number(customPayAmount))}`
                    : 'Proceed to Razorpay Checkout'}
                </Text>
              </AnimatedPressable>
            </ScrollView>
          ) : (
            <View style={{ gap: 14, paddingBottom: 16 }}>
              <View style={styles.verifyBanner}>
                <CheckCircle2 size={24} color="#0066FF" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.verifyBannerTitle}>Razorpay Checkout Session Active</Text>
                  <Text style={styles.verifyBannerSub}>
                    Complete the payment of{' '}
                    {formatCurrency(activePaymentSession?.amountInRupees || 0)} in your browser.
                    Verification runs automatically when you return, or tap Verify below.
                  </Text>
                </View>
              </View>

              {activePaymentSession?.shortUrl && (
                <Pressable
                  onPress={() => void Linking.openURL(activePaymentSession.shortUrl)}
                  style={styles.reopenCheckoutBtn}
                >
                  <ExternalLink size={16} color="#0066FF" />
                  <Text style={styles.reopenCheckoutText}>Reopen Razorpay Payment Page</Text>
                </Pressable>
              )}

              <AnimatedPressable
                onPress={() => void handleVerifyRazorpayPayment()}
                disabled={isVerifyingPayment}
                scaleTo={0.97}
                style={[styles.verifyConfirmBtn, isVerifyingPayment && { opacity: 0.75 }]}
              >
                {isVerifyingPayment ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <CheckCircle2 size={18} color="#FFFFFF" />
                )}
                <Text style={styles.razorpayProceedText}>
                  {isVerifyingPayment
                    ? 'Verifying Payment...'
                    : 'Verify & Update Database Ledger'}
                </Text>
              </AnimatedPressable>

              <Pressable
                onPress={() => setPayStage('DETAILS')}
                style={styles.backToEditBtn}
              >
                <Text style={styles.backToEditText}>Change Amount or Details</Text>
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  voucherHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalCloseBtn: {
    padding: 4,
  },
  payModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'flex-end',
  },
  payModalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
    maxHeight: '88%',
  },
  payModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  razorpaySmallIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#0C4A9E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  payModalSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  studentDetailsCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  detailsSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  detailLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  detailIconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailKey: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  detailVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
    textAlign: 'right',
  },
  amountInputSection: {
    gap: 8,
  },
  amountHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amountLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  fullDueChip: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  fullDueChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  amountInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    height: 52,
    gap: 6,
  },
  rupeePrefix: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  amountTextInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  balancePreviewBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  balancePreviewText: {
    fontSize: 12,
    color: '#166534',
  },
  razorpayProceedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0C4A9E',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 4,
  },
  razorpayProceedText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  verifyBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  verifyBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  verifyBannerSub: {
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 18,
    marginTop: 2,
  },
  reopenCheckoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingVertical: 11,
  },
  reopenCheckoutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0066FF',
  },
  verifyConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
  },
  backToEditBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  backToEditText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
});

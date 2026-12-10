import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import {
  createRazorpayPaymentSession,
  isRazorpayDisabledError,
  RazorpayLinkSession,
  verifyRazorpayPaymentSession,
} from '@/services/razorpay';
import { getApiErrorMessage } from '@/services/api';
import { normalizeExternalUrl } from '@/utils/url';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { InlineRingLoader } from '@/components/ui/InlineRingLoader';
import { showAppAlert } from '@/store/dialogStore';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

type PayModalStage = 'DETAILS' | 'CHECKOUT_OPEN' | 'GATEWAY_DISABLED';

interface FeePaymentModalProps {
  amountDue: number;
  studentName: string;
  studentCode: string;
  studentId?: string;
  institutionId?: string;
  institutionName?: string;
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
  institutionName,
  studentClassLabel,
  studentEmail,
  studentPhone,
  onClose,
  onPaymentSuccess,
}: FeePaymentModalProps) {
  const [payStage, setPayStage] = useState<PayModalStage>('DETAILS');
  const [customPayAmount, setCustomPayAmount] = useState(() =>
    amountDue > 0 ? String(amountDue) : ''
  );
  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [disabledMessage, setDisabledMessage] = useState('');
  const [activePaymentSession, setActivePaymentSession] =
    useState<RazorpayLinkSession | null>(null);
  const isVerifyingRef = useRef(false);
  const isMountedRef = useRef(true);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const parsedAmount = Number(customPayAmount.trim()) || 0;
  const schoolDisplayName = institutionName || 'School Accounts';
  const contactSummary =
    studentPhone && studentPhone !== '—'
      ? studentPhone
      : studentEmail && studentEmail !== '—'
        ? studentEmail
        : '—';

  const handleProceedRazorpay = async () => {
    if (isNaN(parsedAmount) || parsedAmount < 1) {
      showAppAlert(
        'Invalid Amount',
        'Please enter a valid payment amount of at least ₹1.'
      );
      return;
    }

    setIsCreatingSession(true);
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

      const checkoutUrl = normalizeExternalUrl(session.shortUrl);
      if (!checkoutUrl) {
        showAppAlert(
          'Invalid Checkout Link',
          'The payment gateway returned an invalid checkout URL. Please try again.'
        );
        return;
      }

      setActivePaymentSession(session);
      setPayStage('CHECKOUT_OPEN');
      await Linking.openURL(checkoutUrl);
    } catch (err: unknown) {
      if (isRazorpayDisabledError(err)) {
        setDisabledMessage(
          err instanceof Error && err.message
            ? err.message
            : `${schoolDisplayName} has not enabled online fee payments yet.`
        );
        setPayStage('GATEWAY_DISABLED');
        return;
      }
      showAppAlert(
        'Payment Initialization Failed',
        getApiErrorMessage(err, 'Unable to start Razorpay checkout right now.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsCreatingSession(false);
      }
    }
  };

  const handleVerifyRazorpayPayment = useCallback(
    async (options?: { silentPending?: boolean }) => {
      if (!activePaymentSession || isVerifyingRef.current) return;
      isVerifyingRef.current = true;
      setIsVerifyingPayment(true);
      try {
        const verification = await verifyRazorpayPaymentSession(
          activePaymentSession.paymentLinkId,
          {
            studentCode,
            studentId,
            institutionId,
            amountInRupees: activePaymentSession.amountInRupees,
            title: `Academic Fee Payment (${studentClassLabel})`,
          }
        );
        if (!verification.isPaid) {
          if (!options?.silentPending) {
            showAppAlert(
              'Payment Pending',
              `Current status: "${verification.status}". Complete checkout in your browser, then tap Verify again.`
            );
          }
          return;
        }

        const paidAmount =
          verification.amountPaidInRupees ?? activePaymentSession.amountInRupees;
        const receiptNumber = verification.receipt?.receipt_number;
        const updatedStatus = verification.fee_status;

        if (!receiptNumber) {
          if (!options?.silentPending) {
            showAppAlert(
              'Verification Incomplete',
              'Payment was detected, but the server receipt could not be confirmed yet. Please tap Verify Payment again or contact your school accounts desk.'
            );
          }
          return;
        }

        onClose();
        await onPaymentSuccess();

        showAppAlert(
          'Payment Recorded',
          `${formatCurrency(paidAmount)} paid via Razorpay.\nReceipt: ${receiptNumber}\nStatus: ${(updatedStatus || 'paid').toUpperCase()}`
        );
      } catch (err: unknown) {
        if (!options?.silentPending) {
          showAppAlert(
            'Verification Error',
            getApiErrorMessage(err, 'Unable to verify payment status right now.')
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
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Clean Institutional Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.lockIconBox}>
                <Lock size={16} color="#0F172A" strokeWidth={2.2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Fee Payment</Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  Paying to {schoolDisplayName}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={10}
              accessibilityLabel="Close payment window"
            >
              <X size={18} color="#64748B" strokeWidth={2.2} />
            </Pressable>
          </View>

          {payStage === 'GATEWAY_DISABLED' ? (
            <View style={styles.disabledContainer}>
              <View style={styles.disabledCard}>
                <View style={styles.disabledIconWrap}>
                  <AlertCircle size={22} color="#B45309" strokeWidth={2.2} />
                </View>
                <Text style={styles.disabledTitle}>
                  Online Fee Payment Unavailable
                </Text>
                <Text style={styles.disabledBody}>
                  {disabledMessage ||
                    `${schoolDisplayName} has not activated online Razorpay checkout yet. Please pay at the school accounts counter or contact administration.`}
                </Text>
              </View>

              <AnimatedPressable
                onPress={onClose}
                scaleTo={0.98}
                style={styles.primaryBtn}
              >
                <Text style={styles.primaryBtnText}>Close</Text>
              </AnimatedPressable>
            </View>
          ) : payStage === 'DETAILS' ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollBody}
            >
              {/* Compact Payee Summary */}
              <View style={styles.summaryCard}>
                <View style={styles.summaryTopRow}>
                  <Text style={styles.summaryName} numberOfLines={1}>
                    {studentName}
                  </Text>
                  <Text style={styles.summaryBadge}>{studentClassLabel}</Text>
                </View>
                <Text style={styles.summaryMeta} numberOfLines={1}>
                  ID {studentCode || '—'} • {contactSummary}
                </Text>
              </View>

              {/* Amount Input */}
              <View style={styles.amountSection}>
                <View style={styles.amountLabelRow}>
                  <Text style={styles.amountLabel}>Amount to Pay</Text>
                  {amountDue > 0 && (
                    <Pressable
                      onPress={() => setCustomPayAmount(String(amountDue))}
                      style={styles.duePill}
                    >
                      <Text style={styles.duePillText}>
                        Balance: {formatCurrency(amountDue)}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View
                  style={[
                    styles.amountBox,
                    isAmountFocused && styles.amountBoxFocused,
                  ]}
                >
                  <Text style={styles.currencySymbol}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={customPayAmount}
                    onChangeText={(text) =>
                      setCustomPayAmount(text.replace(/[^0-9.]/g, ''))
                    }
                    onFocus={() => setIsAmountFocused(true)}
                    onBlur={() => setIsAmountFocused(false)}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                {amountDue > 0 && (
                  <View style={styles.quickChipRow}>
                    <Pressable
                      onPress={() => setCustomPayAmount(String(amountDue))}
                      style={[
                        styles.quickChip,
                        parsedAmount === amountDue && styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          parsedAmount === amountDue &&
                            styles.quickChipTextActive,
                        ]}
                      >
                        Full Due ({formatCurrency(amountDue)})
                      </Text>
                    </Pressable>

                    {amountDue >= 1000 && (
                      <Pressable
                        onPress={() =>
                          setCustomPayAmount(String(Math.round(amountDue / 2)))
                        }
                        style={[
                          styles.quickChip,
                          parsedAmount === Math.round(amountDue / 2) &&
                            styles.quickChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            parsedAmount === Math.round(amountDue / 2) &&
                              styles.quickChipTextActive,
                          ]}
                        >
                          50% ({formatCurrency(Math.round(amountDue / 2))})
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}

                {parsedAmount > 0 && amountDue > 0 && (
                  <Text style={styles.ledgerNote}>
                    {amountDue - parsedAmount <= 0
                      ? 'Clears full outstanding balance and marks fee Paid.'
                      : `Remaining due after payment: ${formatCurrency(amountDue - parsedAmount)}`}
                  </Text>
                )}
              </View>

              {/* Trust Footer + Primary CTA */}
              <View style={styles.ctaGroup}>
                <View style={styles.trustRow}>
                  <ShieldCheck size={13} color="#64748B" strokeWidth={2.2} />
                  <Text style={styles.trustText}>
                    Secured via Razorpay • Official school receipt issued on completion
                  </Text>
                </View>

                <AnimatedPressable
                  onPress={handleProceedRazorpay}
                  disabled={isCreatingSession}
                  scaleTo={0.98}
                  style={[styles.primaryBtn, isCreatingSession && { opacity: 0.8 }]}
                >
                  {isCreatingSession ? (
                    <InlineRingLoader size={18} color="#FFFFFF" />
                  ) : (
                    <Lock size={16} color="#FFFFFF" strokeWidth={2.2} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {isCreatingSession
                      ? 'Opening Secure Checkout...'
                      : parsedAmount > 0
                        ? `Pay ${formatCurrency(parsedAmount)}`
                        : 'Continue to Pay'}
                  </Text>
                </AnimatedPressable>
              </View>
            </ScrollView>
          ) : (
            <View style={styles.verifyContainer}>
              <View style={styles.statusCard}>
                <View style={styles.statusHeaderRow}>
                  {isVerifyingPayment ? (
                    <InlineRingLoader size={20} color="#0F172A" />
                  ) : (
                    <Clock size={20} color="#0F172A" strokeWidth={2.2} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.statusTitle}>
                      {isVerifyingPayment
                        ? 'Verifying Transaction...'
                        : 'Awaiting Payment Confirmation'}
                    </Text>
                    <Text style={styles.statusAmount}>
                      Amount:{' '}
                      {formatCurrency(activePaymentSession?.amountInRupees || 0)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.statusDesc}>
                  Complete your UPI, card, or netbanking payment in the browser window. Verification runs automatically when you return.
                </Text>
              </View>

              <AnimatedPressable
                onPress={() => void handleVerifyRazorpayPayment()}
                disabled={isVerifyingPayment}
                scaleTo={0.98}
                style={[styles.verifyBtn, isVerifyingPayment && { opacity: 0.8 }]}
              >
                {isVerifyingPayment ? (
                  <InlineRingLoader size={18} color="#FFFFFF" />
                ) : (
                  <CheckCircle2 size={17} color="#FFFFFF" strokeWidth={2.3} />
                )}
                <Text style={styles.primaryBtnText}>
                  {isVerifyingPayment
                    ? 'Checking Payment Status...'
                    : 'Verify Payment Status'}
                </Text>
              </AnimatedPressable>

              <View style={styles.secondaryActionsRow}>
                {Boolean(activePaymentSession?.shortUrl) && (
                  <Pressable
                    onPress={() => {
                      const checkoutUrl = normalizeExternalUrl(
                        activePaymentSession!.shortUrl
                      );
                      if (!checkoutUrl) {
                        showAppAlert(
                          'Invalid Checkout Link',
                          'The checkout link is invalid or unsafe.'
                        );
                        return;
                      }
                      void Linking.openURL(checkoutUrl);
                    }}
                    style={styles.secondaryLinkBtn}
                  >
                    <ExternalLink size={14} color="#0F172A" />
                    <Text style={styles.secondaryLinkText}>Reopen Checkout</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => setPayStage('DETAILS')}
                  style={styles.secondaryLinkBtn}
                >
                  <Text style={styles.secondaryLinkMuted}>Edit Amount</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
      <AppDialogPortalHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '88%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    paddingRight: 8,
  },
  lockIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
    fontWeight: '500',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: 16,
    paddingBottom: 8,
  },
  summaryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  summaryBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  summaryMeta: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  amountSection: {
    gap: 10,
  },
  amountLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  amountLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  duePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  duePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 16,
    height: 58,
    gap: 8,
  },
  amountBoxFocused: {
    borderColor: '#0F172A',
  },
  currencySymbol: {
    fontSize: 24,
    fontWeight: '700',
    color: '#64748B',
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  quickChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  quickChipTextActive: {
    color: '#FFFFFF',
  },
  ledgerNote: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  ctaGroup: {
    gap: 10,
    marginTop: 4,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trustText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    height: 50,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  verifyContainer: {
    gap: 14,
    paddingBottom: 8,
  },
  statusCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
  statusDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 14,
    height: 50,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  secondaryLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  secondaryLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  secondaryLinkMuted: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  disabledContainer: {
    gap: 16,
    paddingBottom: 8,
  },
  disabledCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  disabledIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  disabledTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#78350F',
    textAlign: 'center',
  },
  disabledBody: {
    fontSize: 13,
    lineHeight: 19,
    color: '#92400E',
    textAlign: 'center',
  },
});

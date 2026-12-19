import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import {
  createRazorpayOrderSession,
  createRazorpayPaymentSession,
  isRazorpayDisabledError,
  RazorpayLinkSession,
  RazorpayOrderSession,
  verifyRazorpayOrderPayment,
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

type PayModalStage = 'DETAILS' | 'IN_APP_CHECKOUT' | 'CHECKOUT_OPEN' | 'GATEWAY_DISABLED';

let cachedWebView: React.ComponentType<WebViewProps> | null | undefined;
function getWebViewComponent(): React.ComponentType<WebViewProps> | null {
  if (Platform.OS === 'web') return null;
  if (cachedWebView !== undefined) return cachedWebView;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webview') as {
      WebView?: React.ComponentType<WebViewProps>;
      default?: React.ComponentType<WebViewProps>;
    };
    cachedWebView = mod.WebView ?? mod.default ?? null;
    return cachedWebView;
  } catch {
    cachedWebView = null;
    return null;
  }
}

function LazyWebView(props: WebViewProps) {
  const Component = getWebViewComponent();
  if (!Component) return null;
  return React.createElement(Component, props);
}

function buildRazorpayCheckoutHtml(params: {
  order: RazorpayOrderSession;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  studentCode: string;
  classLabel: string;
}): string {
  const options = {
    key: params.order.keyId,
    amount: params.order.amountPaise,
    currency: params.order.currency || 'INR',
    name: params.order.schoolName || 'School Accounts',
    description: `Fee Payment (${params.studentCode}${params.classLabel && params.classLabel !== '—' ? ` • ${params.classLabel}` : ''})`,
    order_id: params.order.orderId,
    prefill: {
      name: params.studentName,
      ...(params.studentEmail ? { email: params.studentEmail } : {}),
      ...(params.studentPhone ? { contact: params.studentPhone } : {}),
    },
    theme: {
      color: '#0066FF',
    },
  };
  const serializedOptions = JSON.stringify(options).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    body { margin: 0; padding: 0; background: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; color: #334155; }
    .loader { text-align: center; font-size: 14px; font-weight: 600; }
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="loader">Loading secure payment options...</div>
  <script>
    (function() {
      function post(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function startCheckout() {
        if (typeof Razorpay === 'undefined') {
          post({ type: 'FAILED', error: 'Unable to load Razorpay checkout script.' });
          return;
        }
        var opts = ${serializedOptions};
        opts.handler = function(response) {
          post({
            type: 'SUCCESS',
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });
        };
        opts.modal = {
          confirm_close: true,
          escape: false,
          backdropclose: false,
          ondismiss: function() {
            post({ type: 'DISMISSED' });
          }
        };
        var rzp = new Razorpay(opts);
        rzp.on('payment.failed', function(resp) {
          var errMsg = (resp && resp.error && (resp.error.description || resp.error.reason)) || 'Payment failed or was cancelled.';
          post({ type: 'FAILED', error: errMsg });
        });
        rzp.open();
      }
      if (document.readyState === 'complete') {
        startCheckout();
      } else {
        window.addEventListener('load', startCheckout);
      }
    })();
  </script>
</body>
</html>`;
}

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
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 0
  );
  const [payStage, setPayStage] = useState<PayModalStage>('DETAILS');
  const [customPayAmount, setCustomPayAmount] = useState(() =>
    amountDue > 0 ? String(amountDue) : ''
  );
  const [payerName, setPayerName] = useState(() =>
    studentName && studentName !== '—' ? studentName : ''
  );
  const [payerEmail, setPayerEmail] = useState(() =>
    studentEmail && studentEmail !== '—' ? studentEmail : ''
  );
  const [payerPhone, setPayerPhone] = useState(() =>
    studentPhone && studentPhone !== '—' ? studentPhone : ''
  );
  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [disabledMessage, setDisabledMessage] = useState('');
  const [activeOrderSession, setActiveOrderSession] =
    useState<RazorpayOrderSession | null>(null);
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

  const checkoutHtml = useMemo(() => {
    if (!activeOrderSession) return '';
    return buildRazorpayCheckoutHtml({
      order: activeOrderSession,
      studentName: payerName.trim() || studentName || 'Student',
      studentEmail: payerEmail.trim(),
      studentPhone: payerPhone.trim(),
      studentCode,
      classLabel: studentClassLabel,
    });
  }, [
    activeOrderSession,
    payerEmail,
    payerName,
    payerPhone,
    studentClassLabel,
    studentCode,
    studentName,
  ]);

  const handleProceedRazorpay = async () => {
    if (isNaN(parsedAmount) || parsedAmount < 1) {
      showAppAlert(
        'Invalid Amount',
        'Please enter a valid payment amount of at least ₹1.'
      );
      return;
    }

    const cleanName = payerName.trim() || studentName || 'Student';
    const cleanEmail = payerEmail.trim();
    const cleanPhone = payerPhone.trim();

    setIsCreatingSession(true);
    try {
      const InAppWebView = getWebViewComponent();
      if (InAppWebView) {
        const orderSession = await createRazorpayOrderSession({
          amountInRupees: parsedAmount,
          studentName: cleanName,
          studentCode,
          studentId,
          institutionId,
          classGrade: studentClassLabel,
          email: cleanEmail,
          phone: cleanPhone,
        });
        setActiveOrderSession(orderSession);
        setPayStage('IN_APP_CHECKOUT');
        return;
      }

      const session = await createRazorpayPaymentSession({
        amountInRupees: parsedAmount,
        studentName: cleanName,
        studentCode,
        studentId,
        institutionId,
        classGrade: studentClassLabel,
        email: cleanEmail,
        phone: cleanPhone,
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

  const handleInAppCheckoutMessage = useCallback(
    async (event: WebViewMessageEvent) => {
      let msg: {
        type?: string;
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
        error?: string;
      };
      try {
        msg = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }

      if (msg.type === 'DISMISSED') {
        if (!isVerifyingRef.current && isMountedRef.current) {
          setPayStage('DETAILS');
          setActiveOrderSession(null);
        }
        return;
      }

      if (msg.type === 'FAILED') {
        if (isMountedRef.current) {
          setPayStage('DETAILS');
          setActiveOrderSession(null);
        }
        showAppAlert(
          'Payment Not Completed',
          msg.error || 'The payment was cancelled or failed. No amount was recorded.'
        );
        return;
      }

      if (
        msg.type === 'SUCCESS' &&
        msg.razorpay_order_id &&
        msg.razorpay_payment_id &&
        msg.razorpay_signature
      ) {
        if (isVerifyingRef.current) return;
        isVerifyingRef.current = true;
        setIsVerifyingPayment(true);
        try {
          const payload = {
            razorpayOrderId: msg.razorpay_order_id,
            razorpayPaymentId: msg.razorpay_payment_id,
            razorpaySignature: msg.razorpay_signature,
            studentCode,
            studentId,
            institutionId,
            title: `Academic Fee Payment (${studentClassLabel})`,
          };
          const retryDelaysMs = [0, 1200, 2000];
          let verification: Awaited<ReturnType<typeof verifyRazorpayOrderPayment>> | null = null;
          let lastVerifyError: unknown = null;

          for (let attempt = 0; attempt < retryDelaysMs.length; attempt++) {
            const delay = retryDelaysMs[attempt];
            if (delay > 0) {
              await new Promise((r) => setTimeout(r, delay));
            }
            try {
              const res = await verifyRazorpayOrderPayment(payload);
              verification = res;
              if (res.isPaid && res.receipt?.receipt_number) {
                break;
              }
            } catch (err) {
              lastVerifyError = err;
            }
          }

          if (!verification) {
            throw lastVerifyError ?? new Error('Unable to verify Razorpay payment.');
          }

          if (!verification.isPaid || !verification.receipt?.receipt_number) {
            showAppAlert(
              'Verification Pending',
              'Payment was received, but the receipt is still confirming. Please refresh your ledger shortly.'
            );
            setPayStage('DETAILS');
            return;
          }

          const paidAmount =
            verification.amountPaidInRupees ??
            activeOrderSession?.amountInRupees ??
            parsedAmount;
          const receiptNumber = verification.receipt.receipt_number;
          const updatedStatus = verification.fee_status;

          onClose();
          await onPaymentSuccess();

          showAppAlert(
            'Payment Recorded',
            `${formatCurrency(paidAmount)} paid via Razorpay.\nReceipt: ${receiptNumber}\nStatus: ${(updatedStatus || 'paid').toUpperCase()}`
          );
        } catch (err: unknown) {
          setPayStage('DETAILS');
          showAppAlert(
            'Verification Error',
            getApiErrorMessage(err, 'Unable to verify payment right now.')
          );
        } finally {
          isVerifyingRef.current = false;
          if (isMountedRef.current) {
            setIsVerifyingPayment(false);
          }
        }
      }
    },
    [
      activeOrderSession,
      institutionId,
      onClose,
      onPaymentSuccess,
      parsedAmount,
      studentClassLabel,
      studentCode,
      studentId,
    ]
  );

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

  if (payStage === 'IN_APP_CHECKOUT' && activeOrderSession) {
    return (
      <Modal
        visible
        animationType="slide"
        presentationStyle="fullScreen"
        statusBarTranslucent
        onRequestClose={() => {
          if (!isVerifyingPayment) {
            setPayStage('DETAILS');
            setActiveOrderSession(null);
          }
        }}
      >
        <View style={[styles.inAppContainer, { paddingTop: topInset, paddingBottom: insets.bottom }]}>
          <View style={styles.inAppHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.lockIconBox}>
                <Lock size={15} color="#0F172A" strokeWidth={2.2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {schoolDisplayName}
                </Text>
                <Text style={styles.subtitle}>
                  Paying {formatCurrency(activeOrderSession.amountInRupees)} • Razorpay
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                if (!isVerifyingPayment) {
                  setPayStage('DETAILS');
                  setActiveOrderSession(null);
                }
              }}
              style={styles.closeBtn}
              hitSlop={10}
              accessibilityLabel="Cancel checkout"
            >
              <X size={18} color="#64748B" strokeWidth={2.2} />
            </Pressable>
          </View>

          <View style={styles.webViewWrap}>
            <LazyWebView
              source={{ html: checkoutHtml, baseUrl: 'https://alphaeduhub.in' }}
              javaScriptEnabled
              domStorageEnabled
              originWhitelist={['https://*', 'http://*', 'about:blank']}
              onMessage={(e) => void handleInAppCheckoutMessage(e)}
              onShouldStartLoadWithRequest={(req) => {
                const url = req.url || '';
                if (
                  url.startsWith('upi://') ||
                  url.startsWith('tez://') ||
                  url.startsWith('phonepe://') ||
                  url.startsWith('paytmmp://') ||
                  url.startsWith('gpay://') ||
                  url.startsWith('bhim://') ||
                  url.startsWith('intent://')
                ) {
                  void Linking.openURL(url).catch(async () => {
                    if (url.startsWith('intent://')) {
                      const upiFallback = url
                        .replace(/^intent:\/\//, 'upi://')
                        .split('#Intent')[0];
                      try {
                        await Linking.openURL(upiFallback);
                        return;
                      } catch {
                        // Fall through to alert below
                      }
                    }
                    showAppAlert(
                      'UPI App Not Found',
                      'No compatible UPI app was found on this device. You can use UPI QR, UPI ID, or Card instead.'
                    );
                  });
                  return false;
                }
                return true;
              }}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.webViewOverlay}>
                  <ActivityIndicator size="large" color="#0066FF" />
                  <Text style={styles.webViewLoadingText}>
                    Opening Razorpay Checkout...
                  </Text>
                </View>
              )}
            />

            {isVerifyingPayment && (
              <View style={styles.webViewOverlay}>
                <ActivityIndicator size="large" color="#059669" />
                <Text style={styles.webViewLoadingText}>
                  Verifying payment & issuing receipt...
                </Text>
              </View>
            )}
          </View>
        </View>
        <AppDialogPortalHost />
      </Modal>
    );
  }

  return (
    <Modal visible transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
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
                  ID {studentCode || '—'}
                </Text>
              </View>

              {/* Pre-filled Payer Contact Details */}
              <View style={styles.payerFieldsBox}>
                <Text style={styles.amountLabel}>Payer Details (Pre-filled for Razorpay)</Text>
                <View style={styles.payerInputRow}>
                  <User size={15} color="#64748B" />
                  <TextInput
                    style={styles.payerInput}
                    value={payerName}
                    onChangeText={setPayerName}
                    placeholder="Full Name"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={styles.payerSplitRow}>
                  <View style={[styles.payerInputRow, { flex: 1 }]}>
                    <Phone size={15} color="#64748B" />
                    <TextInput
                      style={styles.payerInput}
                      value={payerPhone}
                      onChangeText={setPayerPhone}
                      placeholder="Phone Number"
                      placeholderTextColor="#94A3B8"
                      keyboardType="phone-pad"
                    />
                  </View>
                  <View style={[styles.payerInputRow, { flex: 1.2 }]}>
                    <Mail size={15} color="#64748B" />
                    <TextInput
                      style={styles.payerInput}
                      value={payerEmail}
                      onChangeText={setPayerEmail}
                      placeholder="Email Address"
                      placeholderTextColor="#94A3B8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                  </View>
                </View>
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
    backgroundColor: '#059669',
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
  payerFieldsBox: {
    gap: 8,
  },
  payerSplitRow: {
    flexDirection: 'row',
    gap: 8,
  },
  payerInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  payerInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    padding: 0,
  },
  inAppContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  inAppHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  webViewWrap: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  webViewOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  webViewLoadingText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
});

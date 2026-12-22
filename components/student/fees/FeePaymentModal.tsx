import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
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
import { AlertCircle, Lock, ShieldCheck, X } from 'lucide-react-native';
import {
  createRazorpayOrderSession,
  isRazorpayDisabledError,
  RazorpayOrderSession,
  verifyRazorpayOrderPayment,
  verifyRazorpayOrderStatus,
} from '@/services/razorpay';
import { getApiErrorMessage } from '@/services/api';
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

type PayStage = 'AMOUNT' | 'CHECKOUT' | 'DISABLED';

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

function buildCheckoutHtml(params: {
  order: RazorpayOrderSession;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  studentCode: string;
  classLabel: string;
}): string {
  const cleanPhone = params.studentPhone.replace(/[^\d+]/g, '');
  const options = {
    key: params.order.keyId,
    amount: params.order.amountPaise,
    currency: params.order.currency || 'INR',
    name: params.order.schoolName || 'School Accounts',
    description: `Fee Payment (${params.studentCode}${params.classLabel && params.classLabel !== '—' ? ` • ${params.classLabel}` : ''})`,
    order_id: params.order.orderId,
    prefill: {
      name: params.studentName,
      ...(params.studentEmail && params.studentEmail.includes('@')
        ? { email: params.studentEmail }
        : {}),
      ...(cleanPhone.length >= 10 ? { contact: cleanPhone } : {}),
    },
    theme: { color: '#059669' },
    retry: { enabled: true, max_count: 3 },
  };
  const serialized = JSON.stringify(options).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    body { margin: 0; padding: 0; background: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <script>
    (function() {
      function post(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function openCheckout() {
        if (typeof Razorpay === 'undefined') {
          post({ type: 'FAILED', error: 'Unable to load Razorpay checkout.' });
          return;
        }
        var opts = ${serialized};
        opts.handler = function(res) {
          post({
            type: 'SUCCESS',
            razorpay_order_id: res.razorpay_order_id,
            razorpay_payment_id: res.razorpay_payment_id,
            razorpay_signature: res.razorpay_signature
          });
        };
        opts.modal = {
          confirm_close: true,
          escape: false,
          backdropclose: false,
          ondismiss: function() { post({ type: 'DISMISSED' }); }
        };
        var rzp = new Razorpay(opts);
        rzp.on('payment.failed', function(resp) {
          var errMsg = (resp && resp.error && (resp.error.description || resp.error.reason)) || 'Payment failed or was cancelled.';
          post({ type: 'FAILED', error: errMsg });
        });
        rzp.open();
      }
      if (document.readyState === 'complete') openCheckout();
      else window.addEventListener('load', openCheckout);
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

  const [stage, setStage] = useState<PayStage>('AMOUNT');
  const [amountInput, setAmountInput] = useState(() =>
    amountDue > 0 ? String(amountDue) : ''
  );
  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isWebViewReady, setIsWebViewReady] = useState(false);
  const [disabledMessage, setDisabledMessage] = useState('');
  const [orderSession, setOrderSession] = useState<RazorpayOrderSession | null>(null);

  const isVerifyingRef = useRef(false);
  const isMountedRef = useRef(true);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');
  const [fullBackdropHeight, setFullBackdropHeight] = useState(0);
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);
  const [backdropHeight, setBackdropHeight] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setAndroidKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const androidExtraBottomPadding =
    Platform.OS === 'android' && androidKeyboardHeight > 0
      ? Math.max(
          0,
          androidKeyboardHeight -
            Math.max(0, fullBackdropHeight - backdropHeight)
        )
      : 0;

  const parsedAmount = Number(amountInput.trim()) || 0;
  const schoolDisplayName = institutionName || 'School Accounts';

  const checkoutHtml = useMemo(() => {
    if (!orderSession) return '';
    return buildCheckoutHtml({
      order: orderSession,
      studentName: studentName && studentName !== '—' ? studentName : 'Student',
      studentEmail: studentEmail && studentEmail !== '—' ? studentEmail : '',
      studentPhone: studentPhone && studentPhone !== '—' ? studentPhone : '',
      studentCode,
      classLabel: studentClassLabel,
    });
  }, [orderSession, studentClassLabel, studentCode, studentEmail, studentName, studentPhone]);

  const finishSuccess = useCallback(
    async (paidAmount: number, receiptNumber: string, updatedStatus?: string) => {
      onClose();
      await onPaymentSuccess();
      showAppAlert(
        'Payment Recorded',
        `${formatCurrency(paidAmount)} paid via Razorpay.\nReceipt: ${receiptNumber}\nStatus: ${(updatedStatus || 'paid').toUpperCase()}`
      );
    },
    [onClose, onPaymentSuccess]
  );

  const handlePayNow = async () => {
    if (isNaN(parsedAmount) || parsedAmount < 1) {
      showAppAlert('Invalid Amount', 'Please enter an amount of at least ₹1.');
      return;
    }

    setIsStarting(true);
    try {
      const session = await createRazorpayOrderSession({
        amountInRupees: parsedAmount,
        studentName: studentName && studentName !== '—' ? studentName.trim() : 'Student',
        studentCode,
        studentId,
        institutionId,
        classGrade: studentClassLabel,
        email: studentEmail && studentEmail !== '—' ? studentEmail.trim() : '',
        phone: studentPhone && studentPhone !== '—' ? studentPhone.trim() : '',
      });
      if (!getWebViewComponent()) {
        showAppAlert(
          'Checkout Unavailable',
          'In-app Razorpay checkout requires a mobile device build.'
        );
        return;
      }
      setIsWebViewReady(false);
      setOrderSession(session);
      setStage('CHECKOUT');
    } catch (err: unknown) {
      if (isRazorpayDisabledError(err)) {
        setDisabledMessage(
          err instanceof Error && err.message
            ? err.message
            : `${schoolDisplayName} has not enabled online fee payments yet.`
        );
        setStage('DISABLED');
        return;
      }
      showAppAlert(
        'Unable to Start Payment',
        getApiErrorMessage(err, 'Unable to initialize Razorpay checkout right now.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsStarting(false);
      }
    }
  };

  const checkOrderStatusFallback = useCallback(
    async (closeToAmountIfUnpaid: boolean) => {
      if (!orderSession?.orderId || isVerifyingRef.current) {
        if (closeToAmountIfUnpaid && isMountedRef.current) {
          setStage('AMOUNT');
          setOrderSession(null);
        }
        return;
      }
      isVerifyingRef.current = true;
      if (isMountedRef.current) setIsVerifying(true);
      try {
        const res = await verifyRazorpayOrderStatus({
          razorpayOrderId: orderSession.orderId,
          studentCode,
          studentId,
          institutionId,
          title: `Academic Fee Payment (${studentClassLabel})`,
        });
        if (res.isPaid && res.receipt?.receipt_number) {
          await finishSuccess(
            res.amountPaidInRupees ?? orderSession.amountInRupees ?? parsedAmount,
            res.receipt.receipt_number,
            res.fee_status
          );
          return;
        }
      } catch {
        // Silent fallback check
      } finally {
        isVerifyingRef.current = false;
        if (isMountedRef.current) {
          setIsVerifying(false);
          if (closeToAmountIfUnpaid) {
            setStage('AMOUNT');
            setOrderSession(null);
          }
        }
      }
    },
    [
      finishSuccess,
      institutionId,
      orderSession,
      parsedAmount,
      studentClassLabel,
      studentCode,
      studentId,
    ]
  );

  const handleCheckoutMessage = useCallback(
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
        void checkOrderStatusFallback(true);
        return;
      }

      if (msg.type === 'FAILED') {
        if (isMountedRef.current) {
          setStage('AMOUNT');
          setOrderSession(null);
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
        setIsVerifying(true);
        try {
          const res = await verifyRazorpayOrderPayment({
            razorpayOrderId: msg.razorpay_order_id,
            razorpayPaymentId: msg.razorpay_payment_id,
            razorpaySignature: msg.razorpay_signature,
            studentCode,
            studentId,
            institutionId,
            title: `Academic Fee Payment (${studentClassLabel})`,
          });

          if (!res.isPaid || !res.receipt?.receipt_number) {
            showAppAlert(
              'Verification Pending',
              'Payment was received, but the receipt is still confirming. Please refresh your ledger shortly.'
            );
            setStage('AMOUNT');
            setOrderSession(null);
            return;
          }

          await finishSuccess(
            res.amountPaidInRupees ?? orderSession?.amountInRupees ?? parsedAmount,
            res.receipt.receipt_number,
            res.fee_status
          );
        } catch (err: unknown) {
          setStage('AMOUNT');
          setOrderSession(null);
          showAppAlert(
            'Verification Error',
            getApiErrorMessage(err, 'Unable to verify payment right now.')
          );
        } finally {
          isVerifyingRef.current = false;
          if (isMountedRef.current) setIsVerifying(false);
        }
      }
    },
    [
      checkOrderStatusFallback,
      finishSuccess,
      institutionId,
      orderSession,
      parsedAmount,
      studentClassLabel,
      studentCode,
      studentId,
    ]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextAppState;
      if (prev !== 'active' && nextAppState === 'active' && stage === 'CHECKOUT' && orderSession) {
        setTimeout(() => {
          if (isMountedRef.current && stage === 'CHECKOUT' && !isVerifyingRef.current) {
            void checkOrderStatusFallback(false);
          }
        }, 1800);
      }
    });
    return () => subscription.remove();
  }, [checkOrderStatusFallback, orderSession, stage]);

  const isCheckout = stage === 'CHECKOUT' && Boolean(orderSession);

  return (
    <Modal
      visible
      transparent={!isCheckout}
      statusBarTranslucent
      animationType="slide"
      onRequestClose={() => {
        if (isVerifying) return;
        if (isCheckout) {
          void checkOrderStatusFallback(true);
          return;
        }
        onClose();
      }}
    >
      {isCheckout && orderSession ? (
        <View style={[styles.checkoutContainer, { paddingTop: topInset, paddingBottom: insets.bottom }]}>
          <LazyWebView
            source={{ html: checkoutHtml, baseUrl: 'https://alphaeduhub.in' }}
            javaScriptEnabled
            domStorageEnabled
            androidLayerType="hardware"
            mixedContentMode="compatibility"
            originWhitelist={['https://*', 'http://*', 'about:blank']}
            onLoadEnd={() => setIsWebViewReady(true)}
            onMessage={(e) => void handleCheckoutMessage(e)}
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
                    const upiFallback = url.replace(/^intent:\/\//, 'upi://').split('#Intent')[0];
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
          />

          {!isWebViewReady && !isVerifying && (
            <View style={styles.overlay}>
              <ActivityIndicator size="large" color="#059669" />
              <Text style={styles.overlayText}>Opening Razorpay Checkout...</Text>
              <Pressable
                onPress={() => {
                  setStage('AMOUNT');
                  setOrderSession(null);
                }}
                style={styles.cancelLoadingBtn}
              >
                <Text style={styles.cancelLoadingBtnText}>Cancel</Text>
              </Pressable>
            </View>
          )}

          {isVerifying && (
            <View style={styles.overlay}>
              <ActivityIndicator size="large" color="#059669" />
              <Text style={styles.overlayText}>Confirming payment &amp; issuing receipt...</Text>
            </View>
          )}
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            setBackdropHeight(h);
            if (androidKeyboardHeight === 0 && h > fullBackdropHeight) {
              setFullBackdropHeight(h);
            }
          }}
          style={[
            styles.backdrop,
            androidExtraBottomPadding > 0 && { paddingBottom: androidExtraBottomPadding },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            style={[
              styles.sheet,
              {
                paddingBottom:
                  androidExtraBottomPadding > 0 ? 16 : Math.max(insets.bottom, 20),
              },
            ]}
          >
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.lockIconBox}>
                  <Lock size={16} color="#059669" strokeWidth={2.2} />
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

            {stage === 'DISABLED' ? (
              <View style={styles.disabledContainer}>
                <View style={styles.disabledCard}>
                  <View style={styles.disabledIconWrap}>
                    <AlertCircle size={22} color="#B45309" strokeWidth={2.2} />
                  </View>
                  <Text style={styles.disabledTitle}>Online Fee Payment Unavailable</Text>
                  <Text style={styles.disabledBody}>
                    {disabledMessage ||
                      `${schoolDisplayName} has not activated online Razorpay checkout yet. Please pay at the school accounts counter or contact administration.`}
                  </Text>
                </View>
                <AnimatedPressable onPress={onClose} scaleTo={0.98} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Close</Text>
                </AnimatedPressable>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={styles.scrollBody}
              >
                <View style={styles.summaryCard}>
                  <View style={styles.summaryTopRow}>
                    <Text style={styles.summaryName} numberOfLines={1}>
                      {studentName}
                    </Text>
                    <Text style={styles.summaryBadge}>{studentClassLabel}</Text>
                  </View>
                  <Text style={styles.summaryMeta} numberOfLines={1}>
                    Student ID {studentCode || '—'}
                  </Text>
                </View>

                <View style={styles.amountSection}>
                  <View style={styles.amountLabelRow}>
                    <Text style={styles.amountLabel}>Amount to Pay</Text>
                    {amountDue > 0 && (
                      <Pressable
                        onPress={() => setAmountInput(String(amountDue))}
                        style={styles.duePill}
                      >
                        <Text style={styles.duePillText}>
                          Balance: {formatCurrency(amountDue)}
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  <View style={[styles.amountBox, isAmountFocused && styles.amountBoxFocused]}>
                    <Text style={styles.currencySymbol}>₹</Text>
                    <TextInput
                      style={styles.amountInput}
                      value={amountInput}
                      onChangeText={(text) => setAmountInput(text.replace(/[^0-9.]/g, ''))}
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
                        onPress={() => setAmountInput(String(amountDue))}
                        style={[
                          styles.quickChip,
                          parsedAmount === amountDue && styles.quickChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            parsedAmount === amountDue && styles.quickChipTextActive,
                          ]}
                        >
                          Full Due ({formatCurrency(amountDue)})
                        </Text>
                      </Pressable>

                      {amountDue >= 1000 && (
                        <Pressable
                          onPress={() => setAmountInput(String(Math.round(amountDue / 2)))}
                          style={[
                            styles.quickChip,
                            parsedAmount === Math.round(amountDue / 2) && styles.quickChipActive,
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

                <View style={styles.ctaGroup}>
                  <View style={styles.trustRow}>
                    <ShieldCheck size={13} color="#64748B" strokeWidth={2.2} />
                    <Text style={styles.trustText}>
                      Secured via Razorpay • Official school receipt issued on completion
                    </Text>
                  </View>

                  <AnimatedPressable
                    onPress={() => void handlePayNow()}
                    disabled={isStarting}
                    scaleTo={0.98}
                    style={[styles.primaryBtn, isStarting && { opacity: 0.8 }]}
                  >
                    {isStarting ? (
                      <InlineRingLoader size={18} color="#FFFFFF" />
                    ) : (
                      <Lock size={16} color="#FFFFFF" strokeWidth={2.2} />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {isStarting
                        ? 'Opening Checkout...'
                        : parsedAmount > 0
                          ? `Pay ${formatCurrency(parsedAmount)}`
                          : 'Continue to Pay'}
                    </Text>
                  </AnimatedPressable>
                </View>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      )}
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
    maxHeight: '85%',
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
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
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
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  summaryBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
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
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  duePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    height: 54,
  },
  amountBoxFocused: {
    borderColor: '#059669',
  },
  currencySymbol: {
    fontSize: 21,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    padding: 0,
  },
  quickChipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickChip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  quickChipActive: {
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  quickChipTextActive: {
    color: '#059669',
  },
  ledgerNote: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  ctaGroup: {
    gap: 10,
    marginTop: 2,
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
  checkoutContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  overlayText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  cancelLoadingBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  cancelLoadingBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
});

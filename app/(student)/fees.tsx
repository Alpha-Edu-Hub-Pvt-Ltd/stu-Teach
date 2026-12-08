import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileCheck,
  FileText,
  GraduationCap,
  Layers,
  Mail,
  Phone,
  RotateCcw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { exportFeeReceiptPdf } from '@/utils/pdfExport';
import {
  createRazorpayPaymentSession,
  RazorpayLinkSession,
  verifyRazorpayPaymentSession,
} from '@/services/razorpay';
import { supabaseDataService, FeeReceiptRecord } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function FeesScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const studentProfile = profileQuery.data;
  const studentCode =
    studentProfile?.student_code ||
    (user?.userId && user.userId.startsWith('STU-') ? user.userId : null) ||
    (user?.email?.split('@')[0]?.toUpperCase().startsWith('STU-')
      ? user.email.split('@')[0].toUpperCase()
      : null) ||
    '';

  // Receipt Modal State
  const [activeReceipt, setActiveReceipt] = useState<FeeReceiptRecord | null>(null);

  // Razorpay Payment Sheet State
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payStage, setPayStage] = useState<'DETAILS' | 'CHECKOUT_OPEN'>('DETAILS');
  const [customPayAmount, setCustomPayAmount] = useState('');
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [activePaymentSession, setActivePaymentSession] = useState<RazorpayLinkSession | null>(null);
  const isVerifyingRef = useRef(false);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  const resolvedInstitutionId =
    studentProfile?.institution_id || user?.tenantId || '';

  const institutionNicknameQuery = useQuery({
    queryKey: ['institution-app-display-name', resolvedInstitutionId],
    queryFn: () =>
      fetchWithLocalFallback(
        `inst-name:${resolvedInstitutionId}`,
        () => supabaseDataService.getInstitutionAppDisplayName(resolvedInstitutionId)
      ),
    enabled: Boolean(resolvedInstitutionId),
    staleTime: 1000 * 60 * 60 * 12,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const feeQuery = useQuery({
    queryKey: [
      'student-fee-overview',
      studentCode,
      studentProfile?.class_grade,
      resolvedInstitutionId,
      studentProfile?.id,
    ],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-fee-overview:${studentCode}:${resolvedInstitutionId}`,
        () =>
          supabaseDataService.getStudentFeeOverview(
            studentCode,
            studentProfile?.class_grade || '',
            resolvedInstitutionId,
            studentProfile?.id
          )
      ),
    enabled: Boolean(studentCode),
  });

  const { data: feeData, isLoading, isError, isRefetching, refetch } = feeQuery;
  const isHeroLoading = (profileQuery.isLoading || isLoading) && !feeData;
  const hasFeeData = Boolean(feeData);

  const academicSessionLabel = useMemo(() => {
    const now = new Date();
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return `ACADEMIC SESSION ${startYear}–${startYear + 1}`;
  }, []);

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const isPaid = feeData?.fee_status === 'paid' || (feeData?.amount_due ?? 0) <= 0;
  const totalAnnual = feeData?.total_annual_fee ?? 0;
  const amountPaid = feeData?.amount_paid ?? 0;
  const amountDue = feeData?.amount_due ?? 0;
  const structure = feeData?.structure;
  const receipts = feeData?.receipts ?? [];
  const campusName = institutionNicknameQuery.data || '—';

  const studentName =
    studentProfile?.full_name ||
    feeData?.student_name ||
    (user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '') ||
    '—';
  const studentClassLabel = (() => {
    const grade = studentProfile?.class_grade || feeData?.class_grade || '';
    const sec = studentProfile?.section || feeData?.section || '';
    if (!grade) return '—';
    return sec ? `${grade} - Section ${sec}` : grade;
  })();
  const studentEmail =
    studentProfile?.student_email || feeData?.student_email || user?.email || '—';
  const studentPhone =
    studentProfile?.parent_phone ||
    studentProfile?.emergency_contact ||
    feeData?.student_phone ||
    '—';

  const openRazorpayModal = () => {
    void haptics.selection();
    setPayStage('DETAILS');
    setActivePaymentSession(null);
    setCustomPayAmount(amountDue > 0 ? String(amountDue) : '');
    setIsPayModalOpen(true);
  };

  const handleProceedRazorpay = async () => {
    const parsedAmount = Number(customPayAmount.trim());
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      void haptics.warning();
      Alert.alert('Invalid Amount', 'Please enter a valid payment amount greater than ₹0.');
      return;
    }

    setIsCreatingSession(true);
    void haptics.impact('medium');
    try {
      const session = await createRazorpayPaymentSession({
        amountInRupees: parsedAmount,
        studentName,
        studentCode,
        studentId: studentProfile?.id || feeData?.student_id,
        institutionId: studentProfile?.institution_id || feeData?.institution_id,
        classGrade: studentClassLabel,
        email: studentEmail === '—' ? '' : studentEmail,
        phone: studentPhone === '—' ? '' : studentPhone,
      });

      setActivePaymentSession(session);
      setPayStage('CHECKOUT_OPEN');
      await Linking.openURL(session.shortUrl);
    } catch (err: any) {
      void haptics.error();
      Alert.alert(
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
          studentId: studentProfile?.id || feeData?.student_id,
          institutionId: studentProfile?.institution_id || feeData?.institution_id,
          amountInRupees: activePaymentSession.amountInRupees,
          title: `Academic Fee Payment (${studentClassLabel})`,
        });
        if (!verification.isPaid) {
          if (!options?.silentPending) {
            void haptics.warning();
            Alert.alert(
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
            student_id: studentProfile?.id || feeData?.student_id,
            institution_id: studentProfile?.institution_id || feeData?.institution_id,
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
        setIsPayModalOpen(false);
        setActivePaymentSession(null);
        setPayStage('DETAILS');
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['student-fee-overview'] }),
          queryClient.invalidateQueries({ queryKey: ['student-profile'] }),
          queryClient.invalidateQueries({ queryKey: ['student-bundle'] }),
        ]);

        Alert.alert(
          'Payment Successful',
          `${formatCurrency(paidAmount)} paid via Razorpay.\nReceipt: ${receiptNumber || 'Recorded'}\nUpdated Status: ${(updatedStatus || 'paid').toUpperCase()}`
        );
      } catch (err: any) {
        if (!options?.silentPending) {
          void haptics.error();
          Alert.alert(
            'Verification Error',
            err?.response?.data?.error || err?.message || 'Unable to verify payment status right now.'
          );
        }
      } finally {
        isVerifyingRef.current = false;
        setIsVerifyingPayment(false);
      }
    },
    [
      activePaymentSession,
      feeData,
      queryClient,
      studentClassLabel,
      studentCode,
      studentProfile,
    ]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const prevAppState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (
        prevAppState !== 'active' &&
        nextAppState === 'active' &&
        isPayModalOpen &&
        payStage === 'CHECKOUT_OPEN' &&
        activePaymentSession
      ) {
        void handleVerifyRazorpayPayment({ silentPending: true });
      }
    });

    return () => {
      subscription.remove();
    };
  }, [activePaymentSession, handleVerifyRazorpayPayment, isPayModalOpen, payStage]);

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#EBF4FF', '#F8FAFC', '#FFFFFF']}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Top Header */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(student)/(tabs)/home');
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Institutional Fees</Text>
          <Text style={styles.headerSubtitle}>Official billing ledger & receipts</Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void refetch();
          }}
          style={styles.refreshButton}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color="#0066FF" />
          ) : (
            <RotateCcw size={18} color="#0066FF" strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void haptics.impact('light');
              void refetch();
            }}
            tintColor="#0066FF"
          />
        }
      >
        {isError && (
          <QueryErrorBanner
            onRetry={() => void refetch()}
            isRetrying={isRefetching}
          />
        )}

        {/* Main Fee Summary Hero Card */}
        <View style={styles.heroCard}>
          <LinearGradient
            colors={['#FFFFFF', '#F0FDF4']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGradient}
          >
            <View style={styles.heroTopRow}>
              <View>
                <Text style={styles.heroLabel}>{academicSessionLabel}</Text>
                <Text style={styles.heroAmount}>
                  {isHeroLoading || !hasFeeData ? '—' : formatCurrency(totalAnnual)}
                </Text>
                <Text style={styles.heroSubtext}>Total annual comprehensive fee</Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  isHeroLoading || !hasFeeData
                    ? { backgroundColor: '#F1F5F9' }
                    : isPaid
                      ? styles.statusBadgePaid
                      : styles.statusBadgeDue,
                ]}
              >
                {isHeroLoading || !hasFeeData ? (
                  <Clock size={14} color="#64748B" strokeWidth={2.5} />
                ) : isPaid ? (
                  <CheckCircle2 size={14} color="#059669" strokeWidth={2.5} />
                ) : (
                  <Clock size={14} color="#D97706" strokeWidth={2.5} />
                )}
                <Text
                  style={[
                    styles.statusBadgeText,
                    isHeroLoading || !hasFeeData
                      ? { color: '#64748B' }
                      : isPaid
                        ? { color: '#059669' }
                        : { color: '#D97706' },
                  ]}
                >
                  {isHeroLoading
                    ? 'Loading...'
                    : !hasFeeData
                      ? 'Unavailable'
                      : isPaid
                        ? 'Fully Paid'
                        : 'Balance Due'}
                </Text>
              </View>
            </View>

            {/* Split Metrics: Paid vs Due */}
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Total Amount Paid</Text>
                <Text style={[styles.metricValue, { color: '#059669' }]}>
                  {isHeroLoading || !hasFeeData ? '—' : formatCurrency(amountPaid)}
                </Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Pending Balance</Text>
                <Text
                  style={[
                    styles.metricValue,
                    { color: amountDue > 0 ? '#DC2626' : '#64748B' },
                  ]}
                >
                  {isHeroLoading || !hasFeeData ? '—' : formatCurrency(amountDue)}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Breakdown Card */}
        <View style={styles.cardSection}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleWrap}>
              <Layers size={18} color="#0066FF" strokeWidth={2.2} />
              <Text style={styles.cardTitle}>Institutional Fee Breakdown</Text>
            </View>
            {Boolean(feeData?.class_grade || studentProfile?.class_grade) && (
              <Text style={styles.gradeBadge}>
                Class {feeData?.class_grade || studentProfile?.class_grade}
              </Text>
            )}
          </View>

          {structure ? (
            <View style={styles.breakdownTable}>
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownName}>Academic Tuition Fee</Text>
                <Text style={styles.breakdownAmount}>
                  {formatCurrency(Number(structure.tuition_fee || 0))}
                </Text>
              </View>

              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownName}>Campus Development Fund</Text>
                <Text style={styles.breakdownAmount}>
                  {formatCurrency(Number(structure.development_fee || 0))}
                </Text>
              </View>

              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownName}>Science & IT Laboratory Charges</Text>
                <Text style={styles.breakdownAmount}>
                  {formatCurrency(Number(structure.laboratory_fee || 0))}
                </Text>
              </View>

              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownName}>Library & Digital Learning Resources</Text>
                <Text style={styles.breakdownAmount}>
                  {formatCurrency(Number(structure.library_fee || 0))}
                </Text>
              </View>

              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownName}>Sports & Co-Curricular Activities</Text>
                <Text style={styles.breakdownAmount}>
                  {formatCurrency(Number(structure.sports_activity_fee || 0))}
                </Text>
              </View>

              <View style={[styles.breakdownRow, styles.breakdownTotalRow]}>
                <Text style={styles.breakdownTotalName}>Total Annual Structure</Text>
                <Text style={styles.breakdownTotalAmount}>{formatCurrency(totalAnnual)}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.emptyReceiptsWrap}>
              <Layers size={28} color="#94A3B8" strokeWidth={1.8} />
              <Text style={styles.emptyReceiptsText}>
                Fee structure will appear here once published by your campus accounts office.
              </Text>
            </View>
          )}
        </View>

        {/* Pay with Razorpay Action Button under Breakdown Container */}
        <AnimatedPressable
          onPress={openRazorpayModal}
          scaleTo={0.97}
          haptic="medium"
          style={styles.razorpayActionCard}
          accessibilityRole="button"
          accessibilityLabel="Pay with Razorpay"
        >
          <LinearGradient
            colors={['#072654', '#0C4A9E', '#1D6FE8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.razorpayGradientBtn}
          >
            <View style={styles.razorpayLeft}>
              <View style={styles.razorpayIconWrap}>
                <CreditCard size={20} color="#FFFFFF" strokeWidth={2.2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.razorpayBtnTitle}>Pay with Razorpay</Text>
                <Text style={styles.razorpayBtnSubtitle}>
                  {amountDue > 0
                    ? `Pending balance: ${formatCurrency(amountDue)} • Pay full or custom amount`
                    : 'Enter any custom amount via UPI, Card or NetBanking'}
                </Text>
              </View>
            </View>
            <View style={styles.razorpayBadgePill}>
              <ShieldCheck size={13} color="#FFFFFF" />
              <Text style={styles.razorpayBadgeText}>Pay</Text>
            </View>
          </LinearGradient>
        </AnimatedPressable>

        {/* Paid Receipts Ledger */}
        <View style={styles.cardSection}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleWrap}>
              <FileCheck size={18} color="#059669" strokeWidth={2.2} />
              <Text style={styles.cardTitle}>Paid Receipts Ledger</Text>
            </View>
            <Text style={styles.receiptsCountBadge}>{receipts.length} Official Slips</Text>
          </View>

          {isLoading ? (
            <SkeletonList count={3} />
          ) : receipts.length === 0 ? (
            <View style={styles.emptyReceiptsWrap}>
              <FileText size={32} color="#94A3B8" strokeWidth={1.8} />
              <Text style={styles.emptyReceiptsText}>No payment receipts recorded yet</Text>
            </View>
          ) : (
            receipts.map((receipt) => (
              <View key={receipt.id || receipt.receipt_number} style={styles.receiptCard}>
                <View style={styles.receiptTopRow}>
                  <View>
                    <Text style={styles.receiptNumber}>{receipt.receipt_number}</Text>
                    <Text style={styles.receiptTitle}>{receipt.title}</Text>
                  </View>
                  <View style={styles.receiptPaidBadge}>
                    <Text style={styles.receiptPaidBadgeText}>PAID</Text>
                  </View>
                </View>

                <View style={styles.receiptMetaRow}>
                  <View style={styles.receiptMetaItem}>
                    <Text style={styles.receiptMetaLabel}>Date</Text>
                    <Text style={styles.receiptMetaValue}>{receipt.payment_date}</Text>
                  </View>

                  <View style={styles.receiptMetaItem}>
                    <Text style={styles.receiptMetaLabel}>Mode</Text>
                    <Text style={styles.receiptMetaValue}>{receipt.payment_mode}</Text>
                  </View>

                  <View style={styles.receiptMetaItem}>
                    <Text style={styles.receiptMetaLabel}>Amount</Text>
                    <Text style={[styles.receiptMetaValue, styles.receiptAmountText]}>
                      {formatCurrency(Number(receipt.amount_paid))}
                    </Text>
                  </View>
                </View>

                {/* View Details Button */}
                <Pressable
                  onPress={() => {
                    void haptics.selection();
                    setActiveReceipt(receipt);
                  }}
                  style={styles.viewReceiptBtn}
                >
                  <FileText size={14} color="#0066FF" strokeWidth={2.2} />
                  <Text style={styles.viewReceiptBtnText}>View Official Receipt Voucher</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Razorpay Custom Payment Modal */}
      {isPayModalOpen && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setIsPayModalOpen(false)}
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
                onPress={() => setIsPayModalOpen(false)}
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
                      <Text style={styles.detailKey}>Class & Section</Text>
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
      )}

      {/* Official Receipt Voucher Modal */}
      {Boolean(activeReceipt) && (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setActiveReceipt(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.voucherHeaderLeft}>
                <ShieldCheck size={20} color="#059669" strokeWidth={2.4} />
                <Text style={styles.voucherTitle}>Official Institutional Receipt</Text>
              </View>
              <Pressable
                onPress={() => setActiveReceipt(null)}
                style={styles.modalCloseBtn}
                hitSlop={8}
              >
                <X size={20} color="#64748B" strokeWidth={2.2} />
              </Pressable>
            </View>

            {activeReceipt && (
              <ScrollView
                style={styles.voucherScroll}
                showsVerticalScrollIndicator={false}
              >
                {/* Institution Branding Stamp */}
                <View style={styles.voucherInstitutionBox}>
                  <Text style={styles.voucherInstName}>{campusName}</Text>
                  <Text style={styles.voucherInstAddress}>
                    Official Institutional Fee Receipt Voucher
                  </Text>
                </View>

                {/* Voucher Meta Grid */}
                <View style={styles.voucherMetaBox}>
                  <View style={styles.voucherMetaLine}>
                    <Text style={styles.vLabel}>Receipt Number:</Text>
                    <Text style={styles.vValueBold}>{activeReceipt.receipt_number}</Text>
                  </View>
                  <View style={styles.voucherMetaLine}>
                    <Text style={styles.vLabel}>Student Code:</Text>
                    <Text style={styles.vValue}>{activeReceipt.student_code}</Text>
                  </View>
                  <View style={styles.voucherMetaLine}>
                    <Text style={styles.vLabel}>Payment Date:</Text>
                    <Text style={styles.vValue}>{activeReceipt.payment_date}</Text>
                  </View>
                  <View style={styles.voucherMetaLine}>
                    <Text style={styles.vLabel}>Payment Mode:</Text>
                    <Text style={styles.vValue}>{activeReceipt.payment_mode}</Text>
                  </View>
                  {activeReceipt.transaction_id && (
                    <View style={styles.voucherMetaLine}>
                      <Text style={styles.vLabel}>Ref / Txn ID:</Text>
                      <Text style={styles.vValueMono}>{activeReceipt.transaction_id}</Text>
                    </View>
                  )}
                </View>

                {/* Line Item Breakdown */}
                <Text style={styles.voucherBreakdownHeading}>Payment Line Items</Text>
                <View style={styles.voucherTable}>
                  {Object.entries(activeReceipt.breakdown || {}).map(([key, value]) => (
                    <View key={key} style={styles.vTableRow}>
                      <Text style={styles.vTableName}>{key}</Text>
                      <Text style={styles.vTableAmount}>{formatCurrency(Number(value))}</Text>
                    </View>
                  ))}
                  <View style={[styles.vTableRow, styles.vTableTotalRow]}>
                    <Text style={styles.vTableTotalName}>Total Amount Cleared</Text>
                    <Text style={styles.vTableTotalAmount}>
                      {formatCurrency(Number(activeReceipt.amount_paid))}
                    </Text>
                  </View>
                </View>

                {/* Verified Stamp */}
                <View style={styles.verifiedStampBox}>
                  <CheckCircle2 size={16} color="#059669" strokeWidth={2.4} />
                  <Text style={styles.verifiedStampText}>
                    Digitally Verified & Encrypted in Supabase Central Ledger
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    void haptics.selection();
                    void exportFeeReceiptPdf({
                      institutionName: campusName !== '—' ? campusName : 'Alpha Edu Hub',
                      receiptNumber: activeReceipt.receipt_number,
                      studentName,
                      studentCode: activeReceipt.student_code || studentCode,
                      classLabel: studentClassLabel,
                      paymentDate: activeReceipt.payment_date,
                      paymentMode: activeReceipt.payment_mode,
                      transactionId: activeReceipt.transaction_id || undefined,
                      amountPaid: Number(activeReceipt.amount_paid),
                      breakdown: (activeReceipt.breakdown as Record<string, number>) || {},
                    }).catch(() =>
                      Alert.alert('Export Error', 'Unable to generate or share receipt PDF.')
                    );
                  }}
                  style={[styles.reopenCheckoutBtn, { marginBottom: 10 }]}
                >
                  <FileText size={16} color="#0066FF" />
                  <Text style={styles.reopenCheckoutText}>Download / Share PDF Receipt</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void haptics.success();
                    setActiveReceipt(null);
                  }}
                  style={styles.voucherDoneBtn}
                >
                  <Text style={styles.voucherDoneText}>Done</Text>
                </Pressable>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  headerTitleWrap: {
    flex: 1,
    marginLeft: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
    fontWeight: '500',
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 16,
  },
  heroGradient: {
    padding: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  heroSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    gap: 4,
  },
  statusBadgePaid: {
    backgroundColor: '#ECFDF5',
  },
  statusBadgeDue: {
    backgroundColor: '#FFFBEB',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
  },
  cardSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  gradeBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  receiptsCountBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  breakdownTable: {
    gap: 10,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  breakdownName: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  breakdownAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  breakdownTotalRow: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  breakdownTotalName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  breakdownTotalAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0066FF',
  },
  loadingWrap: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
  },
  emptyReceiptsWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyReceiptsText: {
    fontSize: 13,
    color: '#64748B',
  },
  receiptCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  receiptTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  receiptNumber: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
    letterSpacing: 0.5,
  },
  receiptTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  receiptPaidBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  receiptPaidBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
  },
  receiptMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#EDF2F7',
  },
  receiptMetaItem: {
    alignItems: 'flex-start',
  },
  receiptMetaLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
  },
  receiptMetaValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 1,
  },
  receiptAmountText: {
    color: '#059669',
    fontWeight: '700',
  },
  viewReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingVertical: 6,
    gap: 6,
  },
  viewReceiptBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  voucherHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voucherTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCloseBtn: {
    padding: 4,
  },
  voucherScroll: {
    padding: 20,
  },
  voucherInstitutionBox: {
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  voucherInstName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  voucherInstAddress: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 3,
    textAlign: 'center',
  },
  voucherMetaBox: {
    marginVertical: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  voucherMetaLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  vLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  vValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  vValueBold: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  vValueMono: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  voucherBreakdownHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  voucherTable: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
  },
  vTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  vTableName: {
    fontSize: 12,
    color: '#475569',
  },
  vTableAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  vTableTotalRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  vTableTotalName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  vTableTotalAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: '#059669',
  },
  verifiedStampBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginTop: 16,
  },
  verifiedStampText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
    textAlign: 'center',
  },
  voucherDoneBtn: {
    backgroundColor: '#0066FF',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 10,
  },
  voucherDoneText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  razorpayActionCard: {
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: '#0C4A9E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  razorpayGradientBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 12,
  },
  razorpayLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  razorpayIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  razorpayBtnTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  razorpayBtnSubtitle: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
    fontWeight: '500',
  },
  razorpayBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  razorpayBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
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

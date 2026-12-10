import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Download,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { exportSalarySlipPdf } from '@/utils/pdfExport';
import { showAppAlert } from '@/store/dialogStore';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';

function InfoRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.infoRow, !isLast && styles.infoRowBorder]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function TeacherSalaryScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedSlip, setSelectedSlip] = useState<any>(null);
  const [isExporting, setIsExporting] = useState(false);

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const payrollQuery = useQuery({
    queryKey: ['teacher-payroll', user?.userId],
    queryFn: () => teacherService.getPayroll(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      (facultyBundleQuery.data?.payslips?.length ?? 0) === 0,
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      !facultyBundleQuery.data?.teacher,
  });

  const dbSlips = useMemo(() => {
    const raw = facultyBundleQuery.data?.payslips ?? [];
    return raw.map((s) => ({
      id: s.id,
      cycle: `${s.billing_month} ${s.billing_year}`.trim(),
      basicPay: Number(s.basic_pay ?? 0),
      hra: Number(s.hra ?? 0),
      specialAllowance: Number(s.special_allowance ?? 0),
      pfDeduction: Number(s.pf_deduction ?? 0),
      taxDeduction: Number(s.tax_deduction ?? 0) + Number(s.other_deductions ?? 0),
      grossSalary:
        Number(s.basic_pay ?? 0) +
        Number(s.hra ?? 0) +
        Number(s.special_allowance ?? 0),
      netSalary: Number(s.net_salary ?? 0),
      paymentStatus: s.payment_status || 'Disbursed',
      transactionRef: s.transaction_ref || undefined,
    }));
  }, [facultyBundleQuery.data?.payslips]);

  const payrollData = payrollQuery.data;
  const salarySlips = dbSlips.length > 0 ? dbSlips : (payrollData?.salarySlips ?? []);
  const latestSlip = salarySlips[0] ?? payrollData?.latestSlip;
  const salaryNet =
    latestSlip?.netSalary ??
    payrollData?.salary_net ??
    facultyBundleQuery.data?.teacher?.monthly_salary ??
    dashboardQuery.data?.teacher?.salary_net ??
    dashboardQuery.data?.teacher?.monthly_salary;

  const handleBack = useCallback(() => {
    if (selectedSlip) {
      setSelectedSlip(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, selectedSlip]);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedSlip) {
        setSelectedSlip(null);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, selectedSlip]);

  const hasSalaryData =
    Boolean(latestSlip) || (salaryNet !== undefined && salaryNet > 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          <Pressable
            onPress={handleBack}
            style={styles.headerBackCircle}
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
          </Pressable>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Salary & Payslips</Text>
            <Text style={styles.headerSubtitle}>Monthly payroll disbursements</Text>
          </View>
        </View>

        <View style={styles.verifiedBadge}>
          <ShieldCheck size={12} color="#059669" strokeWidth={2.5} />
          <Text style={styles.verifiedText}>Verified</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              payrollQuery.isRefetching || facultyBundleQuery.isRefetching
            }
            onRefresh={() => {
              void payrollQuery.refetch();
              void facultyBundleQuery.refetch();
            }}
          />
        }
      >
        {hasSalaryData ? (
          <>
            {/* Salary Overview Hero Card */}
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setSelectedSlip(latestSlip || { cycle: 'Latest Cycle', netSalary: salaryNet, paymentStatus: 'Disbursed' })}
              style={styles.heroCard}
            >
              <View style={styles.heroTopRow}>
                <View>
                  <Text style={styles.heroMonthLabel}>
                    Latest Billing Cycle ({latestSlip?.cycle || 'Current'})
                  </Text>
                  <Text style={styles.heroAmount}>
                    ₹ {(payrollData?.salary_net ?? salaryNet ?? latestSlip?.netSalary ?? 0).toLocaleString()}
                  </Text>
                </View>
                <View style={styles.heroIconBox}>
                  <Receipt size={26} color="#059669" strokeWidth={2} />
                </View>
              </View>

              <View style={styles.statusRow}>
                <View style={styles.statusPill}>
                  <CheckCircle2 size={12} color="#059669" />
                  <Text style={styles.statusPillText}>
                    Status: {latestSlip?.paymentStatus || 'Disbursed'}
                  </Text>
                </View>
                {Boolean(latestSlip?.transactionRef) && (
                  <Text style={styles.transRefText}>{latestSlip?.transactionRef}</Text>
                )}
              </View>

              <TouchableOpacity
                onPress={() => setSelectedSlip(latestSlip || { cycle: 'Current Billing Cycle', netSalary: salaryNet, paymentStatus: 'Disbursed' })}
                style={styles.downloadBtn}
              >
                <Receipt size={15} color="#059669" strokeWidth={2.2} />
                <Text style={styles.downloadBtnText}>View Itemized Payslip Invoice</Text>
              </TouchableOpacity>
            </TouchableOpacity>

            {/* Structure Breakdown */}
            <Text style={styles.sectionTitle}>Salary Structure Breakdown</Text>
            <View style={styles.infoCard}>
              <InfoRow
                label="Gross Monthly Pay"
                value={
                  latestSlip?.grossSalary !== undefined
                    ? `₹ ${latestSlip.grossSalary.toLocaleString()}`
                    : payrollData?.teacher?.monthly_salary !== undefined
                      ? `₹ ${payrollData.teacher.monthly_salary.toLocaleString()}`
                      : '—'
                }
              />
              <InfoRow
                label="Basic Pay"
                value={
                  latestSlip?.basicPay !== undefined
                    ? `₹ ${latestSlip.basicPay.toLocaleString()}`
                    : '—'
                }
              />
              <InfoRow
                label="House Rent Allowance (HRA)"
                value={
                  latestSlip?.hra !== undefined ? `₹ ${latestSlip.hra.toLocaleString()}` : '—'
                }
              />
              <InfoRow
                label="Special Allowance"
                value={
                  latestSlip?.specialAllowance !== undefined
                    ? `₹ ${latestSlip.specialAllowance.toLocaleString()}`
                    : '—'
                }
              />
              <InfoRow
                label="Provident Fund (PF)"
                value={
                  latestSlip?.pfDeduction !== undefined
                    ? `- ₹ ${latestSlip.pfDeduction.toLocaleString()}`
                    : '—'
                }
              />
              <InfoRow
                label="TDS / Income Tax Deduction"
                value={
                  latestSlip?.taxDeduction !== undefined
                    ? `- ₹ ${latestSlip.taxDeduction.toLocaleString()}`
                    : '—'
                }
              />
              <InfoRow
                label="Net Disbursed Pay"
                value={
                  latestSlip?.netSalary !== undefined
                    ? `₹ ${latestSlip.netSalary.toLocaleString()}`
                    : payrollData?.salary_net !== undefined
                      ? `₹ ${payrollData.salary_net.toLocaleString()}`
                      : '—'
                }
                isLast
              />
            </View>

            {/* Past Disbursed Statements */}
            {salarySlips.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Previous Statements</Text>
                <View style={styles.slipsList}>
                  {salarySlips.map((slip, idx) => (
                    <TouchableOpacity
                      key={slip.id || idx}
                      style={styles.slipCard}
                      activeOpacity={0.75}
                      onPress={() => setSelectedSlip(slip)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.slipMonth}>{slip.cycle}</Text>
                        <Text style={styles.slipMeta}>
                          {slip.paymentStatus || 'Paid'} • Ref: {slip.transactionRef || 'Direct Transfer'}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={styles.slipAmount}>
                          ₹ {(slip.netSalary ?? 0).toLocaleString()}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={{ fontSize: 11, color: '#059669', fontWeight: '600' }}>Invoice</Text>
                          <ChevronRight size={13} color="#059669" />
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </>
        ) : (
          <View style={styles.emptyCardBox}>
            <Receipt size={32} color="#94A3B8" />
            <Text style={styles.emptyCardTitle}>Payroll Records Unavailable</Text>
            <Text style={styles.emptyCardText}>
              Monthly salary statements and payroll disbursements have not been published in the database for this billing cycle.
            </Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Itemized Payslip Invoice Statement Modal */}
      <Modal
        visible={Boolean(selectedSlip)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedSlip(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedSlip(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            <View style={styles.invoiceHeaderRow}>
              <View style={styles.invoiceHeaderLeft}>
                <Text style={styles.invoiceTitle}>
                  Payslip Invoice • {selectedSlip?.cycle || 'Billing Cycle'}
                </Text>
                <Text style={styles.invoiceSubtitle}>
                  Institutional Payroll & Compensation Voucher
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedSlip(null)}
                style={styles.invoiceCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.invoiceScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Net Disbursed Card */}
              <View style={styles.netDisbursedCard}>
                <View>
                  <Text style={styles.netDisbursedLabel}>NET PAYABLE DISBURSED</Text>
                  <Text style={styles.netDisbursedAmount}>
                    ₹ {(selectedSlip?.netSalary ?? salaryNet ?? 0).toLocaleString()}
                  </Text>
                </View>
                <View style={styles.paymentStatusPill}>
                  <CheckCircle2 size={12} color="#059669" />
                  <Text style={styles.paymentStatusText}>
                    {selectedSlip?.paymentStatus || 'Transferred'}
                  </Text>
                </View>
              </View>

              {/* Employee Summary Card */}
              <View style={styles.invoiceSectionCard}>
                <Text style={styles.invoiceSectionTitle}>Employee & Disbursement Info</Text>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Faculty Member</Text>
                  <Text style={styles.invoiceRowVal}>
                    {dashboardQuery.data?.teacher?.full_name || (user ? `${user.firstName} ${user.lastName}`.trim() : 'Faculty Member')}
                  </Text>
                </View>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Employee ID</Text>
                  <Text style={styles.invoiceRowVal}>
                    {facultyBundleQuery.data?.teacher?.staff_code ||
                      dashboardQuery.data?.teacher?.staff_code ||
                      user?.userId ||
                      '—'}
                  </Text>
                </View>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Transaction Ref</Text>
                  <Text style={styles.invoiceRowVal}>
                    {selectedSlip?.transactionRef || '—'}
                  </Text>
                </View>
                <View style={[styles.invoiceRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.invoiceRowLabel}>Payment Channel</Text>
                  <Text style={styles.invoiceRowVal}>Direct Institutional Bank Transfer</Text>
                </View>
              </View>

              {/* Earnings Breakdown */}
              <View style={styles.invoiceSectionCard}>
                <Text style={styles.invoiceSectionTitle}>Earnings & Additions</Text>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Basic Salary</Text>
                  <Text style={styles.invoiceRowVal}>
                    {selectedSlip?.basicPay !== undefined && selectedSlip?.basicPay !== null
                      ? `₹ ${selectedSlip.basicPay.toLocaleString()}`
                      : '—'}
                  </Text>
                </View>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>House Rent Allowance (HRA)</Text>
                  <Text style={styles.invoiceRowVal}>
                    {selectedSlip?.hra !== undefined && selectedSlip?.hra !== null
                      ? `₹ ${selectedSlip.hra.toLocaleString()}`
                      : '—'}
                  </Text>
                </View>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Special / Academic Allowance</Text>
                  <Text style={styles.invoiceRowVal}>
                    {selectedSlip?.specialAllowance !== undefined &&
                    selectedSlip?.specialAllowance !== null
                      ? `₹ ${selectedSlip.specialAllowance.toLocaleString()}`
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.invoiceRow, { borderBottomWidth: 0 }]}>
                  <Text style={[styles.invoiceRowLabel, { fontWeight: '700', color: '#0F172A' }]}>
                    Gross Compensation
                  </Text>
                  <Text style={[styles.invoiceRowVal, { fontWeight: '800', color: '#059669' }]}>
                    ₹ {(selectedSlip?.grossSalary ?? (salaryNet || 0)).toLocaleString()}
                  </Text>
                </View>
              </View>

              {/* Deductions Breakdown */}
              <View style={styles.invoiceSectionCard}>
                <Text style={styles.invoiceSectionTitle}>Institutional Deductions</Text>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>Provident Fund (PF)</Text>
                  <Text style={[styles.invoiceRowVal, { color: '#DC2626' }]}>
                    - ₹ {(selectedSlip?.pfDeduction ?? 0).toLocaleString()}
                  </Text>
                </View>
                <View style={styles.invoiceRow}>
                  <Text style={styles.invoiceRowLabel}>TDS / Tax Withheld</Text>
                  <Text style={[styles.invoiceRowVal, { color: '#DC2626' }]}>
                    - ₹ {(selectedSlip?.taxDeduction ?? 0).toLocaleString()}
                  </Text>
                </View>
                <View style={[styles.invoiceRow, { borderBottomWidth: 0 }]}>
                  <Text style={[styles.invoiceRowLabel, { fontWeight: '700', color: '#0F172A' }]}>
                    Total Deductions
                  </Text>
                  <Text style={[styles.invoiceRowVal, { fontWeight: '800', color: '#DC2626' }]}>
                    - ₹ {((selectedSlip?.pfDeduction ?? 0) + (selectedSlip?.taxDeduction ?? 0)).toLocaleString()}
                  </Text>
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isExporting}
              onPress={async () => {
                if (isExporting) return;
                setIsExporting(true);
                const cycle = selectedSlip?.cycle || 'Billing Cycle';
                const teacherLabel =
                  facultyBundleQuery.data?.teacher?.full_name ||
                  dashboardQuery.data?.teacher?.full_name ||
                  `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
                  'Faculty Member';
                const instName =
                  facultyBundleQuery.data?.institution?.app_display_name?.trim() ||
                  'Alpha Edu Hub';
                try {
                  await exportSalarySlipPdf({
                    institutionName: instName,
                    cycle,
                    teacherName: teacherLabel,
                    grossSalary: Number(selectedSlip?.grossSalary ?? 0),
                    basicPay: Number(selectedSlip?.basicPay ?? 0),
                    hra: Number(selectedSlip?.hra ?? 0),
                    specialAllowance: Number(selectedSlip?.specialAllowance ?? 0),
                    pfDeduction: Number(selectedSlip?.pfDeduction ?? 0),
                    taxDeduction: Number(selectedSlip?.taxDeduction ?? 0),
                    netSalary: Number(selectedSlip?.netSalary ?? 0),
                    paymentStatus: selectedSlip?.paymentStatus || 'Disbursed',
                    transactionRef: selectedSlip?.transactionRef || undefined,
                  });
                } catch {
                  showAppAlert('Export Error', 'Unable to generate or share salary slip PDF.');
                } finally {
                  setIsExporting(false);
                }
              }}
              style={[styles.invoiceDownloadBtn, isExporting && { opacity: 0.7 }]}
            >
              <Download size={16} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.invoiceDownloadBtnText}>
                {isExporting ? 'Generating PDF...' : 'Share / Export Statement'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <AppDialogPortalHost />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  headerTitleTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroMonthLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  heroAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#059669',
    marginTop: 4,
  },
  heroIconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  transRefText: {
    fontSize: 11.5,
    color: '#94A3B8',
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  downloadBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  slipsList: {
    gap: 10,
  },
  slipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
  },
  slipMonth: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  slipMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  slipAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  emptyCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyCardText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: 32,
    paddingHorizontal: 20,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 20,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  invoiceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  invoiceHeaderLeft: {
    flex: 1,
  },
  invoiceTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  invoiceSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  invoiceCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceScroll: {
    marginTop: 16,
    marginBottom: 12,
  },
  netDisbursedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    marginBottom: 14,
  },
  netDisbursedLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  netDisbursedAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#064E3B',
    marginTop: 2,
  },
  paymentStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  paymentStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  invoiceSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  invoiceSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  invoiceRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  invoiceRowVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  invoiceDownloadBtn: {
    flexDirection: 'row',
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  invoiceDownloadBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

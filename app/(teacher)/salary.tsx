import React, { useCallback, useEffect } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Receipt,
  ShieldCheck,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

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

  const payrollQuery = useQuery({
    queryKey: ['teacher-payroll', user?.userId],
    queryFn: () => teacherService.getPayroll(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const payrollData = payrollQuery.data;
  const latestSlip = payrollData?.latestSlip;
  const salaryNet =
    payrollData?.salary_net ??
    dashboardQuery.data?.teacher?.salary_net ??
    dashboardQuery.data?.teacher?.monthly_salary;

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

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
            refreshing={payrollQuery.isRefetching}
            onRefresh={() => void payrollQuery.refetch()}
          />
        }
      >
        {hasSalaryData ? (
          <>
            {/* Salary Overview Hero Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View>
                  <Text style={styles.heroMonthLabel}>
                    Latest Billing Cycle ({latestSlip?.cycle || '—'})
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

              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Payslip Download',
                    `Downloading official payslip statement PDF for ${latestSlip?.cycle || 'Current Cycle'}...`
                  )
                }
                style={styles.downloadBtn}
              >
                <Download size={15} color="#059669" strokeWidth={2.2} />
                <Text style={styles.downloadBtnText}>Download PDF Statement</Text>
              </Pressable>
            </View>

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
            {payrollData?.salarySlips && payrollData.salarySlips.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Previous Statements</Text>
                <View style={styles.slipsList}>
                  {payrollData.salarySlips.map((slip, idx) => (
                    <View key={slip.id || idx} style={styles.slipCard}>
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
                        <Pressable
                          onPress={() =>
                            Alert.alert('Statement Download', `Downloading PDF for ${slip.cycle}...`)
                          }
                        >
                          <Download size={14} color="#059669" />
                        </Pressable>
                      </View>
                    </View>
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
});

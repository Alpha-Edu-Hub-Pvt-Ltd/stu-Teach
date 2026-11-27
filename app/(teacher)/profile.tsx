import React, { useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  CalendarCheck,
  CalendarX2,
  ChevronRight,
  Download,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Receipt,
  ShieldCheck,
  User,
} from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ProfilePill = 'dossier' | 'duties' | 'leave' | 'salary' | 'security';

export default function TeacherProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const logout = useLogout();
  const [activePill, setActivePill] = useState<ProfilePill>('dossier');

  // Pendulum swing animation for Faculty ID card
  const swingAnim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swingAnim, {
          toValue: 1,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(swingAnim, {
          toValue: -1,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(swingAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [swingAnim]);

  const rotateInterpolation = swingAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-1.8deg', '0deg', '1.8deg'],
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const teacher = dashboard?.teacher;

  const fullName =
    teacher?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    'Faculty Member';
  const initial = fullName.charAt(0).toUpperCase() || 'F';
  const facultyCode = teacher?.staff_code || 'Not assigned';
  const designation = teacher?.designation || 'Faculty Member';
  const department = teacher?.department || 'Department of Academics';
  const campus =
    teacher?.institution_name || user?.institutionName || 'Alpha Edu Hub';
  const email = teacher?.email || user?.email || 'Not specified';
  const phone = teacher?.phone || 'Not specified';
  const address = teacher?.address || 'Not specified in database';
  const leaveBalance = teacher?.leave_balance;
  const salaryNet = teacher?.salary_net;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Fixed Profile Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerCardTop}>
          <View style={styles.avatarBox}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1} style={styles.headerName}>{fullName}</Text>
              <View style={styles.activeBadge}>
                <View style={styles.activeDot} />
                <Text style={styles.activeBadgeText}>ACTIVE FACULTY</Text>
              </View>
            </View>
            <Text style={styles.headerCodeText}>
              Code: {facultyCode} • Campus: {campus}
            </Text>
            <Text style={styles.headerMeta}>
              {designation} • {department}
            </Text>
          </View>
        </View>
      </View>

      {/* Profile Navigation Pills Bar */}
      <View style={styles.pillBarContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillBarContent}
        >
          <Pressable
            onPress={() => setActivePill('dossier')}
            style={[styles.pill, activePill === 'dossier' && styles.pillActive]}
          >
            <User size={15} color={activePill === 'dossier' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'dossier' && styles.pillTextActive]}>
              Faculty Dossier
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('duties')}
            style={[styles.pill, activePill === 'duties' && styles.pillActive]}
          >
            <Briefcase size={15} color={activePill === 'duties' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'duties' && styles.pillTextActive]}>
              Academic Duties
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('leave')}
            style={[styles.pill, activePill === 'leave' && styles.pillActive]}
          >
            <CalendarCheck size={15} color={activePill === 'leave' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'leave' && styles.pillTextActive]}>
              Leave Quota
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('salary')}
            style={[styles.pill, activePill === 'salary' && styles.pillActive]}
          >
            <Receipt size={15} color={activePill === 'salary' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'salary' && styles.pillTextActive]}>
              Salary & Payslip
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('security')}
            style={[styles.pill, activePill === 'security' && styles.pillActive]}
          >
            <ShieldCheck size={15} color={activePill === 'security' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'security' && styles.pillTextActive]}>
              Security
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* Main Content Area */}
      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
      >
        {/* PILL 1: FACULTY DOSSIER & LANYARD ID CARD */}
        {activePill === 'dossier' && (
          <View style={styles.sectionContainer}>
            {/* Hanging Lanyard Faculty ID Card */}
            <View style={styles.lanyardWrapper}>
              {/* Lanyard Strap */}
              <View style={styles.lanyardStrap} />
              <View style={styles.lanyardClip} />

              <Animated.View
                style={[
                  styles.idCardContainer,
                  {
                    transform: [{ rotate: rotateInterpolation }],
                  },
                ]}
              >
                <View style={styles.idCardTopHole} />
                <View style={styles.idCardHeader}>
                  <View style={styles.idCardBrandRow}>
                    <View style={styles.idCardLogoBox}>
                      <Text style={styles.idCardLogoText}>α</Text>
                    </View>
                    <View>
                      <Text style={styles.idCardBrandTitle}>alphaeduhub</Text>
                      <Text style={styles.idCardBrandSub}>INSTITUTION CONSOLE</Text>
                    </View>
                  </View>
                  <View style={styles.verifiedBadge}>
                    <ShieldCheck size={12} color="#059669" />
                    <Text style={styles.verifiedText}>Verified</Text>
                  </View>
                </View>

                {/* Faculty Main ID Body */}
                <View style={styles.idCardBody}>
                  <Text style={styles.idCardLargeTitle}>Faculty.</Text>
                  <Text style={styles.idCardSubtitle}>institutional staff record</Text>
                  <View style={styles.idCardDivider} />
                  <Text style={styles.idCardName}>{fullName}</Text>
                  <Text style={styles.idCardRole}>{designation} • {department}</Text>
                  <Text style={styles.idCardEmpCode}>Employee ID: {facultyCode}</Text>
                </View>

                <View style={styles.idCardFooter}>
                  <View style={styles.campusPill}>
                    <Text numberOfLines={1} style={styles.campusPillText}>{campus}</Text>
                  </View>
                  <View style={styles.erpBadge}>
                    <GraduationCap size={16} color="#FBBF24" />
                    <Text style={styles.erpBadgeText}>ERP</Text>
                  </View>
                </View>
              </Animated.View>
            </View>

            {/* Contact Details Card */}
            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Direct Contact & Residence</Text>
              <View style={styles.infoRow}>
                <Mail size={16} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Official Email</Text>
                  <Text style={styles.infoValue}>{email}</Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Phone size={16} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Primary Mobile</Text>
                  <Text style={styles.infoValue}>{phone}</Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <MapPin size={16} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Residential Address</Text>
                  <Text style={styles.infoValue}>{address}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* PILL 2: ACADEMIC DUTIES */}
        {activePill === 'duties' && (
          <View style={styles.sectionContainer}>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Assigned Academic Duties</Text>
              <View style={styles.dutyItem}>
                <Text style={styles.dutyItemLabel}>Department</Text>
                <Text style={styles.dutyItemValue}>{department}</Text>
              </View>

              <View style={styles.dutyItem}>
                <Text style={styles.dutyItemLabel}>Class Homeroom</Text>
                <Text style={[styles.dutyItemValue, { color: '#059669' }]}>
                  {dashboard?.assignedHomeroom || 'Not assigned yet'}
                </Text>
              </View>

              <View style={styles.dutyItem}>
                <Text style={styles.dutyItemLabel}>Employment Type</Text>
                <Text style={styles.dutyItemValue}>Institutional Faculty</Text>
              </View>

              <View style={styles.dutyItem}>
                <Text style={styles.dutyItemLabel}>Assigned Class Sections</Text>
                <Text style={styles.dutyItemValue}>
                  {dashboard?.classes?.length || 0} Sections
                </Text>
              </View>

              <View style={styles.dutyItem}>
                <Text style={styles.dutyItemLabel}>Weekly Scheduled Slots</Text>
                <Text style={styles.dutyItemValue}>
                  {dashboard?.classes?.length ? `${dashboard.classes.length * 4} Teaching Periods` : '0 Teaching Periods'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* PILL 3: LEAVE QUOTA */}
        {activePill === 'leave' && (
          <View style={styles.sectionContainer}>
            {leaveBalance !== undefined ? (
              <>
                <View style={styles.leaveBalanceCard}>
                  <View>
                    <Text style={styles.leaveBalanceLabel}>Remaining Annual Leave</Text>
                    <Text style={styles.leaveBalanceCount}>{leaveBalance} Days Left</Text>
                  </View>
                  <Pressable
                    onPress={() => Alert.alert('Leave Application', 'Opening leave request form...')}
                    style={styles.applyLeaveBtn}
                  >
                    <Text style={styles.applyLeaveBtnText}>Apply Leave</Text>
                  </Pressable>
                </View>

                <View style={styles.infoCard}>
                  <Text style={styles.infoCardTitle}>Leave Quota Breakdown</Text>
                  <View style={styles.leaveTypeRow}>
                    <Text style={styles.leaveTypeName}>Casual Leave (CL)</Text>
                    <Text style={styles.leaveTypeVal}>{Math.ceil(leaveBalance / 2)} Remaining</Text>
                  </View>
                  <View style={styles.leaveTypeRow}>
                    <Text style={styles.leaveTypeName}>Medical / Sick Leave (ML)</Text>
                    <Text style={styles.leaveTypeVal}>{Math.floor(leaveBalance / 2)} Remaining</Text>
                  </View>
                  <View style={styles.leaveTypeRow}>
                    <Text style={styles.leaveTypeName}>Academic Duty Leave (OD)</Text>
                    <Text style={styles.leaveTypeVal}>Available on request</Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.emptyContainer}>
                <CalendarX2 size={36} color="#94A3B8" />
                <Text style={styles.emptyTitle}>Leave Records Not Configured</Text>
                <Text style={styles.emptyDesc}>
                  Institutional leave quotas have not been configured for your staff profile in the database. Contact your HR administrator.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* PILL 4: SALARY & PAYSLIP */}
        {activePill === 'salary' && (
          <View style={styles.sectionContainer}>
            {salaryNet !== undefined ? (
              <>
                <View style={styles.salaryOverviewCard}>
                  <Text style={styles.salaryMonthLabel}>Latest Billing Cycle</Text>
                  <Text style={styles.salaryAmount}>₹ {salaryNet.toLocaleString()}</Text>
                  <Text style={styles.salaryStatus}>Credited via Bank Transfer</Text>
                  <Pressable
                    onPress={() => Alert.alert('Downloading', 'Downloading official payslip PDF...')}
                    style={styles.downloadSlipBtn}
                  >
                    <Download size={14} color="#059669" />
                    <Text style={styles.downloadSlipBtnText}>Download PDF Slip</Text>
                  </Pressable>
                </View>

                <View style={styles.infoCard}>
                  <Text style={styles.infoCardTitle}>Earnings & Statutory Deductions</Text>
                  <View style={styles.salaryRow}>
                    <Text style={styles.salaryRowLabel}>Net Disbursed Salary</Text>
                    <Text style={styles.salaryRowValue}>₹ {salaryNet.toLocaleString()}</Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.emptyContainer}>
                <Receipt size={36} color="#94A3B8" />
                <Text style={styles.emptyTitle}>Payroll Records Unavailable</Text>
                <Text style={styles.emptyDesc}>
                  Monthly salary slips and payroll ledger have not been published in the database for this billing cycle.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* PILL 5: SECURITY & PREFERENCES */}
        {activePill === 'security' && (
          <View style={styles.sectionContainer}>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Account & Credentials</Text>
              <View style={styles.infoRow}>
                <User size={16} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Faculty Username</Text>
                  <Text style={styles.infoValue}>{email}</Text>
                </View>
              </View>

              <Pressable
                onPress={() => router.push('/(auth)/change-password')}
                style={styles.menuItem}
              >
                <View style={styles.menuItemLeft}>
                  <KeyRound size={18} color="#059669" />
                  <Text style={styles.menuItemText}>Change Password</Text>
                </View>
                <ChevronRight size={16} color="#94A3B8" />
              </Pressable>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Session</Text>
              <Pressable onPress={logout} style={styles.logoutBtn}>
                <LogOut size={16} color="#EF4444" />
                <Text style={styles.logoutBtnText}>Log Out from Faculty Console</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Extra clearance for Floating Tab Bar */}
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
  headerCard: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarBox: {
    width: 52,
    height: 52,
    borderRadius: 20,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#059669',
  },
  activeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
  },
  headerCodeText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  headerMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
    marginTop: 1,
  },
  pillBarContainer: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pillBarContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  pillActive: {
    backgroundColor: '#059669',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  contentScroll: {
    flex: 1,
  },
  contentInner: {
    padding: 16,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  sectionContainer: {
    gap: 16,
  },
  lanyardWrapper: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 16,
  },
  lanyardStrap: {
    width: 32,
    height: 48,
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  lanyardClip: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#CBD5E1',
    borderWidth: 2,
    borderColor: '#94A3B8',
    marginTop: -8,
    zIndex: 10,
  },
  idCardContainer: {
    width: 290,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 20,
    marginTop: -8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
  },
  idCardTopHole: {
    width: 44,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 12,
  },
  idCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  idCardBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  idCardLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  idCardLogoText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  idCardBrandTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  idCardBrandSub: {
    fontSize: 8,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  verifiedText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  idCardBody: {
    marginVertical: 18,
    alignItems: 'center',
  },
  idCardLargeTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -1,
  },
  idCardSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  idCardDivider: {
    width: 36,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginVertical: 12,
  },
  idCardName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  idCardRole: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
    marginTop: 2,
  },
  idCardEmpCode: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  idCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  campusPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  campusPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  erpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  erpBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  infoCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  infoLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  dutyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  dutyItemLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  dutyItemValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  leaveBalanceCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 18,
  },
  leaveBalanceLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  leaveBalanceCount: {
    fontSize: 22,
    fontWeight: '900',
    color: '#064E3B',
    marginTop: 2,
  },
  applyLeaveBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  applyLeaveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  leaveTypeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  leaveTypeName: {
    fontSize: 13,
    color: '#334155',
  },
  leaveTypeVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
  },
  salaryOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    alignItems: 'center',
  },
  salaryMonthLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  salaryAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: '#059669',
    marginTop: 4,
  },
  salaryStatus: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  downloadSlipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  downloadSlipBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  salaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  salaryRowLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  salaryRowValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    paddingVertical: 36,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
    marginTop: 10,
  },
  emptyDesc: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginTop: 4,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#EF4444',
  },
});
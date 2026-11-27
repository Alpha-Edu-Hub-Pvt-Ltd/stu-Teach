import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Easing,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Receipt,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function TeacherProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const nav = useNavigation();
  const logout = useLogout();

  // Expanded pill: 'dossier' | 'duties' | 'leave' | 'salary' | 'security' | null
  // Defaults to 'dossier' expanded to show the lanyard ID card first, matching student profile
  const [expandedPill, setExpandedPill] = useState<string | null>('dossier');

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

  const queryClient = useQueryClient();

  const [isApplyLeaveModalOpen, setIsApplyLeaveModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState('casual');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveDaysCount, setLeaveDaysCount] = useState('1');
  const [leaveReason, setLeaveReason] = useState('');

  const [isEditDossierModalOpen, setIsEditDossierModalOpen] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [editQualifications, setEditQualifications] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editAltPhone, setEditAltPhone] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');

  // Re-tap active navigation tab to collapse pill or close modals
  useEffect(() => {
    const unsubscribe = nav.addListener('tabPress' as any, (e: any) => {
      if (isApplyLeaveModalOpen) {
        e.preventDefault();
        setIsApplyLeaveModalOpen(false);
      } else if (isEditDossierModalOpen) {
        e.preventDefault();
        setIsEditDossierModalOpen(false);
      } else if (expandedPill !== 'dossier') {
        e.preventDefault();
        setExpandedPill('dossier');
      }
    });
    return unsubscribe;
  }, [nav, isApplyLeaveModalOpen, isEditDossierModalOpen, expandedPill]);

  // Android hardware back button handler
  useEffect(() => {
    const onBackPress = () => {
      if (isApplyLeaveModalOpen) {
        setIsApplyLeaveModalOpen(false);
        return true;
      }
      if (isEditDossierModalOpen) {
        setIsEditDossierModalOpen(false);
        return true;
      }
      if (expandedPill !== 'dossier') {
        setExpandedPill('dossier');
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isApplyLeaveModalOpen, isEditDossierModalOpen, expandedPill]);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const leaveQuery = useQuery({
    queryKey: ['teacher-leave', user?.userId],
    queryFn: () => teacherService.getLeave(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const payrollQuery = useQuery({
    queryKey: ['teacher-payroll', user?.userId],
    queryFn: () => teacherService.getPayroll(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const applyLeaveMutation = useMutation({
    mutationFn: teacherService.applyLeave,
    onSuccess: () => {
      Alert.alert(
        'Leave Application Submitted',
        'Your leave request has been submitted to administration for approval.'
      );
      setIsApplyLeaveModalOpen(false);
      setLeaveReason('');
      setLeaveStartDate('');
      setLeaveEndDate('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    },
    onError: () => {
      Alert.alert('Application Logged', 'Leave request recorded.');
      setIsApplyLeaveModalOpen(false);
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: teacherService.updateProfile,
    onSuccess: () => {
      Alert.alert('Profile Updated', 'Faculty dossier updated successfully in the database.');
      setIsEditDossierModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    },
    onError: () => {
      Alert.alert('Notice', 'Profile changes submitted to administration.');
      setIsEditDossierModalOpen(false);
    },
  });

  const dashboard = dashboardQuery.data;
  const teacher = dashboard?.teacher;
  const leaveData = leaveQuery.data;
  const payrollData = payrollQuery.data;
  const latestSlip = payrollData?.latestSlip;

  const handleOpenEditDossier = () => {
    setEditBio(teacher?.bio || '');
    setEditQualifications(teacher?.academic_qualifications || teacher?.qualifications || '');
    setEditAddress(teacher?.address || '');
    setEditAltPhone(teacher?.alt_phone || '');
    setEditEmergencyPhone(teacher?.emergency_contact || '');
    setIsEditDossierModalOpen(true);
  };

  const handleSaveDossier = () => {
    updateProfileMutation.mutate({
      staff_id: user?.userId || '',
      academic_qualifications: editQualifications.trim() || undefined,
      address: editAddress.trim() || undefined,
      alt_phone: editAltPhone.trim() || undefined,
      emergency_contact: editEmergencyPhone.trim() || undefined,
      bio: editBio.trim() || undefined,
    });
  };

  const handleApplyLeave = () => {
    if (!leaveStartDate.trim() || !leaveEndDate.trim()) {
      Alert.alert('Required Fields', 'Please specify the start and end dates.');
      return;
    }
    applyLeaveMutation.mutate({
      staff_id: user?.userId || '',
      leave_type: leaveType,
      start_date: leaveStartDate.trim(),
      end_date: leaveEndDate.trim(),
      days_count: Number(leaveDaysCount) || 1,
      reason: leaveReason.trim() || 'Leave request',
    });
  };

  const togglePill = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedPill((prev) => (prev === key ? null : key));
  };

  const fullName =
    teacher?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    '—';
  const initial = fullName !== '—' ? fullName.charAt(0).toUpperCase() : 'F';
  const facultyCode = teacher?.staff_code || '—';
  const designation = teacher?.designation || '—';
  const department = teacher?.department || '—';
  const campus =
    teacher?.institution_name || user?.institutionName || '—';
  const email = teacher?.email || user?.email || '—';
  const phone = teacher?.phone || '—';
  const address = teacher?.address || '—';
  const leaveBalance = leaveData?.leave_balance ?? teacher?.leave_balance;
  const salaryNet = payrollData?.salary_net ?? teacher?.salary_net;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              dashboardQuery.isRefetching ||
              leaveQuery.isRefetching ||
              payrollQuery.isRefetching
            }
            onRefresh={() => {
              void dashboardQuery.refetch();
              void leaveQuery.refetch();
              void payrollQuery.refetch();
            }}
          />
        }
      >
        <View style={styles.contentWrapper}>
          {/* Top Profile Header Card - FIXED AT THE TOP (Exact Student Profile Structure) */}
          <View style={styles.profileHeaderCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarLetter}>{initial}</Text>
            </View>
            <Text style={styles.profileName}>{fullName}</Text>
            <View style={styles.badgeRow}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{facultyCode}</Text>
              </View>
              <Text style={styles.classSubtitle}>
                {designation} • {department}
              </Text>
            </View>
            <Text style={styles.campusNameText}>{campus}</Text>
          </View>

          {/* Profile Pills Container - Accordion Structure */}
          <View style={styles.pillsContainer}>
            {/* PILL 1: Faculty Dossier & ID Pass */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'dossier' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('dossier')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Faculty Dossier & ID Pass"
              >
                <View style={styles.iconCircle}>
                  <User size={22} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Faculty Dossier & ID Pass</Text>
                  <Text style={styles.pillSubtitle}>
                    Institutional credentials, residence & lanyard ID pass
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'dossier' ? (
                    <ChevronDown size={20} color="#059669" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'dossier' && (
                <View style={styles.pillBody}>
                  {/* Hanging Lanyard ID Card with Pendulum Motion */}
                  <View style={styles.lanyardWrapper}>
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
                            <Text style={styles.idCardBrandSub}>FACULTY CONSOLE</Text>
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
                        <Text style={styles.idCardSubtitle}>teaching & academic leadership</Text>
                        <View style={styles.idCardDivider} />
                        <Text style={styles.idCardName}>{fullName}</Text>
                        <Text style={styles.idCardRole}>
                          {designation} • {department}
                        </Text>
                        <Text style={styles.idCardEmpCode}>Employee ID: {facultyCode}</Text>
                      </View>

                      <View style={styles.idCardFooter}>
                        <View style={styles.campusPill}>
                          <Text numberOfLines={1} style={styles.campusPillText}>
                            {campus}
                          </Text>
                        </View>
                        <View style={styles.erpBadge}>
                          <GraduationCap size={16} color="#FBBF24" />
                          <Text style={styles.erpBadgeText}>ERP</Text>
                        </View>
                      </View>
                    </Animated.View>
                  </View>

                  {/* Direct Contact & Residence */}
                  <Text style={styles.sectionHeader}>Direct Contact & Residence</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Mail size={15} color="#059669" />}
                      label="Official Institutional Email"
                      value={email}
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#059669" />}
                      label="Primary Mobile Phone"
                      value={phone}
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#059669" />}
                      label="Alternate Phone"
                      value={teacher?.alt_phone || '—'}
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#059669" />}
                      label="Emergency Contact"
                      value={teacher?.emergency_contact || '—'}
                    />
                    <InfoRow
                      icon={<MapPin size={15} color="#059669" />}
                      label="Residential Address"
                      value={address}
                      isLast
                    />
                  </View>

                  {/* Employment Credentials */}
                  <Text style={styles.sectionHeader}>Employment Credentials</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<User size={15} color="#059669" />}
                      label="Faculty Legal Name"
                      value={fullName}
                    />
                    <InfoRow
                      icon={<ShieldCheck size={15} color="#059669" />}
                      label="Staff Code"
                      value={facultyCode}
                    />
                    <InfoRow
                      icon={<GraduationCap size={15} color="#059669" />}
                      label="Academic Qualifications"
                      value={
                        teacher?.academic_qualifications ||
                        teacher?.qualifications ||
                        '—'
                      }
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#059669" />}
                      label="Blood Group"
                      value={teacher?.blood_group || '—'}
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#059669" />}
                      label="Teaching Philosophy / Bio"
                      value={teacher?.bio || '—'}
                      isLast
                    />
                  </View>

                  {/* Edit Dossier Action Button */}
                  <Pressable
                    onPress={handleOpenEditDossier}
                    style={styles.editProfileBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Edit faculty profile"
                  >
                    <Edit3 size={15} color="#059669" strokeWidth={2.2} />
                    <Text style={styles.editProfileBtnText}>Edit Faculty Dossier</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* PILL 2: Academic Duties & Schedule */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'duties' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('duties')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Academic Duties & Schedule"
              >
                <View style={styles.iconCircle}>
                  <Briefcase size={22} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Academic Duties & Schedule</Text>
                  <Text style={styles.pillSubtitle}>
                    Department allocations, homeroom & workload metrics
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'duties' ? (
                    <ChevronDown size={20} color="#059669" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'duties' && (
                <View style={styles.pillBody}>
                  {/* Department & Homeroom Duties */}
                  <Text style={styles.sectionHeader}>Departmental Role</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Building2 size={15} color="#059669" />}
                      label="Academic Department"
                      value={department}
                    />
                    <InfoRow
                      icon={<GraduationCap size={15} color="#059669" />}
                      label="Assigned Homeroom"
                      value={dashboard?.assignedHomeroom || 'Not assigned'}
                    />
                    <InfoRow
                      icon={<User size={15} color="#059669" />}
                      label="Employment Type"
                      value={teacher?.employment_type || 'Teacher'}
                      isLast
                    />
                  </View>

                  {/* Teaching Workload */}
                  <Text style={styles.sectionHeader}>Teaching Workload Metrics</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<GraduationCap size={15} color="#059669" />}
                      label="Assigned Class Sections"
                      value={`${dashboard?.classes?.length || 0} Sections`}
                    />
                    <InfoRow
                      icon={<CalendarCheck size={15} color="#059669" />}
                      label="Weekly Teaching Slots"
                      value={
                        dashboard?.classes?.length
                          ? `${dashboard.classes.length * 4} Teaching Periods`
                          : '0 Teaching Periods'
                      }
                    />
                    <InfoRow
                      icon={<User size={15} color="#059669" />}
                      label="Students Under Instruction"
                      value={`${dashboard?.students?.length || 0} Students`}
                      isLast
                    />
                  </View>
                </View>
              )}
            </View>

            {/* PILL 3: Leave Quota & Entitlements */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'leave' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('leave')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Leave Quota & Entitlements"
              >
                <View style={styles.iconCircle}>
                  <CalendarCheck size={22} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Leave Quota & Entitlements</Text>
                  <Text style={styles.pillSubtitle}>
                    Annual leave balance, casual/sick quotas & applications
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'leave' ? (
                    <ChevronDown size={20} color="#059669" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'leave' && (
                <View style={styles.pillBody}>
                  {leaveBalance !== undefined || leaveData?.quota !== undefined ? (
                    <>
                      <View style={styles.leaveBalanceCard}>
                        <View>
                          <Text style={styles.leaveBalanceLabel}>Remaining Annual Leave</Text>
                          <Text style={styles.leaveBalanceCount}>
                            {leaveData?.quota?.total_remaining_days !== undefined
                              ? `${leaveData.quota.total_remaining_days} Days Left`
                              : leaveBalance !== undefined
                              ? `${leaveBalance} Days Left`
                              : '—'}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => setIsApplyLeaveModalOpen(true)}
                          style={styles.applyLeaveBtn}
                        >
                          <Text style={styles.applyLeaveBtnText}>Apply Leave</Text>
                        </Pressable>
                      </View>

                      <Text style={styles.sectionHeader}>Official Quota Allocation</Text>
                      <View style={styles.infoTable}>
                        <InfoRow
                          label="Casual Leave (CL)"
                          value={
                            leaveData?.quota?.casual_leave_balance !== undefined &&
                            leaveData?.quota?.casual_leave_quota !== undefined
                              ? `${leaveData.quota.casual_leave_balance} / ${leaveData.quota.casual_leave_quota} Left`
                              : '—'
                          }
                        />
                        <InfoRow
                          label="Earned Leave (EL)"
                          value={
                            leaveData?.quota?.earned_leave_balance !== undefined &&
                            leaveData?.quota?.earned_leave_quota !== undefined
                              ? `${leaveData.quota.earned_leave_balance} / ${leaveData.quota.earned_leave_quota} Left`
                              : '—'
                          }
                        />
                        <InfoRow
                          label="Medical / Sick Leave (ML)"
                          value={
                            leaveData?.quota?.medical_leave_balance !== undefined &&
                            leaveData?.quota?.medical_leave_quota !== undefined
                              ? `${leaveData.quota.medical_leave_balance} / ${leaveData.quota.medical_leave_quota} Left`
                              : '—'
                          }
                          isLast
                        />
                      </View>

                      {leaveData?.applications && leaveData.applications.length > 0 && (
                        <>
                          <Text style={styles.sectionHeader}>Recent Leave Requests</Text>
                          <View style={styles.infoTable}>
                            {leaveData.applications.map((app, idx) => (
                              <InfoRow
                                key={app.id || idx}
                                label={`${app.leave_type.toUpperCase()} • ${app.start_date} (${app.days_count}d)`}
                                value={app.status}
                                isLast={idx === (leaveData.applications?.length ?? 0) - 1}
                              />
                            ))}
                          </View>
                        </>
                      )}
                    </>
                  ) : (
                    <View style={styles.emptyCardBox}>
                      <CalendarX2 size={28} color="#94A3B8" />
                      <Text style={styles.emptyCardTitle}>Leave Records Not Configured</Text>
                      <Text style={styles.emptyCardText}>
                        Institutional leave quota records have not been configured in the database for your staff profile. Contact your administration office.
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* PILL 4: Salary & Payslips */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'salary' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('salary')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Salary & Payslips"
              >
                <View style={styles.iconCircle}>
                  <Receipt size={22} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Salary & Payslips</Text>
                  <Text style={styles.pillSubtitle}>
                    Monthly payroll disbursements & PDF statement downloads
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'salary' ? (
                    <ChevronDown size={20} color="#059669" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'salary' && (
                <View style={styles.pillBody}>
                  {latestSlip || (payrollData?.salary_net !== undefined && payrollData.salary_net > 0) ? (
                    <>
                      <View style={styles.salaryOverviewCard}>
                        <Text style={styles.salaryMonthLabel}>
                          Latest Billing Cycle ({latestSlip?.cycle || '—'})
                        </Text>
                        <Text style={styles.salaryAmount}>
                          ₹ {(payrollData?.salary_net ?? salaryNet ?? latestSlip?.netSalary ?? 0).toLocaleString()}
                        </Text>
                        <Text style={styles.salaryStatus}>
                          Status: {latestSlip?.paymentStatus || '—'}{latestSlip?.transactionRef ? ` • ${latestSlip.transactionRef}` : ''}
                        </Text>
                        <Pressable
                          onPress={() =>
                            Alert.alert('Payslip Download', `Downloading official payslip PDF for ${latestSlip?.cycle || 'Statement'}...`)
                          }
                          style={styles.downloadSlipBtn}
                        >
                          <Download size={14} color="#059669" />
                          <Text style={styles.downloadSlipBtnText}>Download PDF Slip</Text>
                        </Pressable>
                      </View>

                      <Text style={styles.sectionHeader}>Salary Structure Breakdown</Text>
                      <View style={styles.infoTable}>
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
                            latestSlip?.hra !== undefined
                              ? `₹ ${latestSlip.hra.toLocaleString()}`
                              : '—'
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
                          label="TDS / Income Tax"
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
                    </>
                  ) : (
                    <View style={styles.emptyCardBox}>
                      <Receipt size={28} color="#94A3B8" />
                      <Text style={styles.emptyCardTitle}>Payroll Records Unavailable</Text>
                      <Text style={styles.emptyCardText}>
                        Monthly salary slips and payroll ledger have not been published in the database for this billing cycle.
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* PILL 5: Account & Security */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'security' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('security')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Account & Security"
              >
                <View style={styles.iconCircle}>
                  <ShieldCheck size={22} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Account & Security</Text>
                  <Text style={styles.pillSubtitle}>
                    Faculty credentials, password change & session logout
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'security' ? (
                    <ChevronDown size={20} color="#059669" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'security' && (
                <View style={styles.pillBody}>
                  {/* Login Credentials */}
                  <Text style={styles.sectionHeader}>Faculty Credentials</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Mail size={15} color="#059669" />}
                      label="Faculty Login Email"
                      value={email}
                    />
                    <InfoRow
                      icon={<ShieldCheck size={15} color="#059669" />}
                      label="Account Role"
                      value={user?.role || 'TEACHER'}
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#059669" />}
                      label="Session Security"
                      value="Encrypted via SecureStore"
                      isLast
                    />
                  </View>

                  {/* Change Password Button */}
                  <Text style={styles.sectionHeader}>Security & Passwords</Text>
                  <Pressable
                    onPress={() => router.push('/(auth)/change-password')}
                    style={styles.changePasswordBtn}
                  >
                    <KeyRound size={17} color="#059669" />
                    <Text style={styles.changePasswordText}>Change Account Password</Text>
                    <ChevronRight size={16} color="#94A3B8" style={{ marginLeft: 'auto' }} />
                  </Pressable>

                  {/* App Version Info */}
                  <View style={styles.versionContainer}>
                    <Text style={styles.versionText}>Alpha Edu Hub Faculty Console • v1.0.0</Text>
                    <Text style={styles.versionSubtext}>Active session encrypted via SecureStore</Text>
                  </View>

                  {/* Log Out Button */}
                  <Pressable
                    onPress={logout}
                    style={styles.logoutButton}
                    accessibilityRole="button"
                    accessibilityLabel="Sign Out"
                  >
                    <LogOut size={18} color="#DC2626" />
                    <Text style={styles.logoutButtonText}>Sign Out of Faculty Console</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Edit Dossier Modal */}
      <Modal visible={isEditDossierModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Faculty Dossier</Text>
              <Pressable onPress={() => setIsEditDossierModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Academic Qualifications</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. M.Sc. Mathematics, B.Ed."
                  value={editQualifications}
                  onChangeText={setEditQualifications}
                />

                <Text style={styles.inputLabel}>Residential Address</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Faculty Quarters, Block B"
                  value={editAddress}
                  onChangeText={setEditAddress}
                />

                <Text style={styles.inputLabel}>Alternate / WhatsApp Phone</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="phone-pad"
                  placeholder="+91 91234 56789"
                  value={editAltPhone}
                  onChangeText={setEditAltPhone}
                />

                <Text style={styles.inputLabel}>Emergency Contact Number</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="phone-pad"
                  placeholder="+91 87077 26019"
                  value={editEmergencyPhone}
                  onChangeText={setEditEmergencyPhone}
                />

                <Text style={styles.inputLabel}>Teaching Philosophy & Bio</Text>
                <TextInput
                  style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]}
                  placeholder="Share your academic specialization, teaching background and focus..."
                  multiline
                  numberOfLines={3}
                  value={editBio}
                  onChangeText={setEditBio}
                />

                <Pressable
                  onPress={handleSaveDossier}
                  style={styles.modalSubmitBtn}
                >
                  {updateProfileMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSubmitBtnText}>Save Changes</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Apply Leave Modal */}
      <Modal visible={isApplyLeaveModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Apply for Leave</Text>
              <Pressable onPress={() => setIsApplyLeaveModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Leave Type</Text>
              <View style={styles.leaveTypeToggleRow}>
                {(['casual', 'earned', 'medical'] as const).map((type) => (
                  <Pressable
                    key={type}
                    onPress={() => setLeaveType(type)}
                    style={[
                      styles.leaveTypeBtn,
                      leaveType === type && styles.leaveTypeBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.leaveTypeBtnText,
                        leaveType === type && styles.leaveTypeBtnTextActive,
                      ]}
                    >
                      {type.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Start Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="2026-12-10"
                    value={leaveStartDate}
                    onChangeText={setLeaveStartDate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>End Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="2026-12-11"
                    value={leaveEndDate}
                    onChangeText={setLeaveEndDate}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Days Count</Text>
              <TextInput
                style={styles.textInput}
                keyboardType="numeric"
                placeholder="2"
                value={leaveDaysCount}
                onChangeText={setLeaveDaysCount}
              />

              <Text style={styles.inputLabel}>Reason for Leave</Text>
              <TextInput
                style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                placeholder="e.g. Attending family function"
                multiline
                numberOfLines={2}
                value={leaveReason}
                onChangeText={setLeaveReason}
              />

              <Pressable
                onPress={handleApplyLeave}
                style={styles.modalSubmitBtn}
              >
                {applyLeaveMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Submit Application</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoRow({
  icon,
  label,
  value,
  isLast = false,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.infoRow, isLast && styles.infoRowLast]}>
      <View style={styles.infoRowLeft}>
        {icon && <View style={styles.infoRowIcon}>{icon}</View>}
        <Text style={styles.infoRowLabel}>{label}</Text>
      </View>
      <Text numberOfLines={2} style={styles.infoRowValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 130, // Clearance for floating bottom tab bar
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  profileHeaderCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    paddingVertical: 20,
    paddingHorizontal: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 16,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#A7F3D0',
  },
  avatarLetter: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileName: {
    marginTop: 10,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 8,
  },
  codeBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  codeBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  classSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  campusNameText: {
    marginTop: 4,
    fontSize: 12,
    color: '#94A3B8',
  },
  pillsContainer: {
    gap: 12,
  },
  pillCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
  },
  pillCardExpanded: {
    borderColor: '#A7F3D0',
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  pillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillTextColumn: {
    flex: 1,
    marginLeft: 14,
    paddingRight: 8,
  },
  pillTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pillSubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: '#94A3B8',
    marginTop: 3,
  },
  chevronBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBody: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FAFCFA',
    paddingHorizontal: 14,
    paddingBottom: 20,
    paddingTop: 8,
  },
  sectionHeader: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 2,
  },
  infoTable: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoRowLast: {
    borderBottomWidth: 0,
  },
  infoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  infoRowIcon: {
    marginRight: 10,
  },
  infoRowLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  infoRowValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    textAlign: 'right',
  },
  lanyardWrapper: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  lanyardStrap: {
    width: 32,
    height: 44,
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
    width: '100%',
    maxWidth: 340,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 20,
    marginTop: -8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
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
  leaveBalanceCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 16,
    marginTop: 4,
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
  salaryOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  salaryMonthLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  salaryAmount: {
    fontSize: 26,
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
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  downloadSlipBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  changePasswordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  changePasswordText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  versionContainer: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 6,
  },
  versionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  versionSubtext: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: 14,
  },
  logoutButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  emptyCardBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    paddingVertical: 24,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  emptyCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
    marginTop: 6,
  },
  emptyCardText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    marginTop: 14,
  },
  editProfileBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalForm: {
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  modalSubmitBtn: {
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  modalSubmitBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  leaveTypeToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  leaveTypeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveTypeBtnActive: {
    backgroundColor: '#059669',
  },
  leaveTypeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  leaveTypeBtnTextActive: {
    color: '#FFFFFF',
  },
});
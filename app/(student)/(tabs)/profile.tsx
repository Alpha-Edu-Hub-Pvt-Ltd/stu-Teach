import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Fingerprint,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Settings,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { authService, studentService } from '@/services/auth';
import { syncPushTokenAndPreferences } from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { showSuccessToast } from '@/store/toastStore';
import {
  authenticateWithBiometrics,
  getBiometricLockEnabled,
  isBiometricAvailable,
  setBiometricLockEnabled,
} from '@/utils/biometricLock';
import { haptics } from '@/utils/haptics';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const BARCODE_BARS = [
  3, 1, 2, 4, 1, 3, 1, 2, 4, 2, 1, 3, 1, 4, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2,
  4, 1, 3, 2,
];

export default function StudentProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const { logout, isLoggingOut } = useLogout();

  // Expanded pill: 'bio' | 'faculty' | 'campus' | 'security' | null
  const [expandedPill, setExpandedPill] = useState<string | null>(null);

  // Notification preference overrides synced to Supabase
  const [prefOverrides, setPrefOverrides] = useState<{
    exam_alerts?: boolean;
    homework_alerts?: boolean;
    circular_alerts?: boolean;
  }>({});

  const notifPrefsQuery = useQuery({
    queryKey: ['notification-prefs', user?.userId],
    queryFn: () => supabaseDataService.getUserNotificationPreferences(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const examAlerts = prefOverrides.exam_alerts ?? notifPrefsQuery.data?.exam_alerts ?? true;
  const hwReminders = prefOverrides.homework_alerts ?? notifPrefsQuery.data?.homework_alerts ?? true;
  const circularAnnouncements =
    prefOverrides.circular_alerts ?? notifPrefsQuery.data?.circular_alerts ?? true;

  const updateNotifPreference = (
    key: 'exam_alerts' | 'homework_alerts' | 'circular_alerts',
    val: boolean
  ) => {
    void haptics.selection();
    const nextPrefs = {
      exam_alerts: key === 'exam_alerts' ? val : examAlerts,
      homework_alerts: key === 'homework_alerts' ? val : hwReminders,
      circular_alerts: key === 'circular_alerts' ? val : circularAnnouncements,
    };
    setPrefOverrides(nextPrefs);
    if (user?.userId) {
      void syncPushTokenAndPreferences({
        userId: user.userId,
        institutionId: student?.institution_id || user?.tenantId || null,
        userRole: user.role || 'STUDENT',
        preferences: nextPrefs,
      });
    }
  };

  // Change Password Modal state
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [biometricLockEnabled, setBiometricLockState] = useState(false);

  React.useEffect(() => {
    let active = true;
    void getBiometricLockEnabled(user?.userId).then((enabled) => {
      if (active) setBiometricLockState(enabled);
    });
    return () => {
      active = false;
    };
  }, [user?.userId]);

  const handleToggleBiometricLock = async (nextValue: boolean) => {
    if (!nextValue) {
      await setBiometricLockEnabled(false, user?.userId);
      setBiometricLockState(false);
      showSuccessToast('Biometric App Lock disabled');
      return;
    }
    const supported = await isBiometricAvailable();
    if (!supported) {
      Alert.alert(
        'Biometrics Unavailable',
        'Please enroll Face ID, Touch ID, or Fingerprint in your device settings first.'
      );
      return;
    }
    const verified = await authenticateWithBiometrics('Confirm biometrics to enable App Lock');
    if (!verified) return;
    await setBiometricLockEnabled(true, user?.userId);
    setBiometricLockState(true);
    void haptics.success();
    showSuccessToast('Biometric App Lock enabled');
  };
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const {
    data: student,
    isRefetching: isProfileRefetching,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const {
    data: studentBundle,
    isRefetching: isBundleRefetching,
    refetch: refetchBundle,
  } = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const { data: institutionAppDisplayName } = useQuery({
    queryKey: [
      'institution-app-display-name',
      student?.institution_id || user?.tenantId,
    ],
    queryFn: () =>
      supabaseDataService.getInstitutionAppDisplayName(
        student?.institution_id || user?.tenantId
      ),
    enabled: Boolean(student?.institution_id || user?.tenantId),
  });

  const { data: timetable } = useQuery({
    queryKey: ['student-timetable'],
    queryFn: () => studentService.getTimetable(),
    enabled: Boolean(user?.userId),
  });

  const togglePill = (key: string) => {
    void haptics.selection();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedPill((prev) => (prev === key ? null : key));
  };

  const displayName =
    student?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    '—';
  const initialLetter = displayName !== '—' ? displayName.charAt(0).toUpperCase() : '—';

  const studentCode = student?.student_code || '—';
  const classGrade = studentBundle?.homeroom?.class_grade || student?.class_grade || '';
  const section = studentBundle?.homeroom?.section || student?.section || '';
  const rollNo = student?.roll_number || '—';
  const campusName =
    studentBundle?.institution?.app_display_name?.trim() ||
    institutionAppDisplayName ||
    '—';
  const academicYear = studentBundle?.homeroom?.academic_year
    ? `AY ${studentBundle.homeroom.academic_year}`
    : timetable?.academicYear
      ? `AY ${timetable.academicYear}`
      : '—';

  // Extract unique subject faculty from Supabase timetable first, falling back to Express timetable
  const subjectFacultyList: { subject: string; teacher: string }[] = [];
  const seenSubjects = new Set<string>();
  if (studentBundle?.timetable && studentBundle.timetable.length > 0) {
    studentBundle.timetable.forEach((slot) => {
      if (slot.subject && !slot.is_break && !seenSubjects.has(slot.subject)) {
        seenSubjects.add(slot.subject);
        subjectFacultyList.push({
          subject: slot.subject,
          teacher: slot.teacher_name?.trim() || '—',
        });
      }
    });
  } else if (timetable?.schedule) {
    Object.values(timetable.schedule).forEach((daySchedule) => {
      Object.values(daySchedule).forEach((slotList) => {
        slotList.forEach((slot) => {
          if (slot.subject && !seenSubjects.has(slot.subject)) {
            seenSubjects.add(slot.subject);
            subjectFacultyList.push({
              subject: slot.subject,
              teacher: slot.teacher?.trim() || '—',
            });
          }
        });
      });
    });
  }

  const homeroomTeacher =
    studentBundle?.homeroom?.homeroom_teacher_name ||
    (subjectFacultyList.length > 0 &&
    subjectFacultyList[0].teacher !== '—'
      ? subjectFacultyList[0].teacher
      : '—');

  const handleChangePasswordSubmit = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!oldPassword.trim()) {
      void haptics.error();
      setPasswordError('Please enter your current password');
      return;
    }
    if (newPassword.length < 8) {
      void haptics.error();
      setPasswordError('New password must be at least 8 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      void haptics.error();
      setPasswordError('Passwords do not match');
      return;
    }

    try {
      setIsChangingPassword(true);
      const res = await authService.changePassword({
        email: user?.email || student?.student_email || '',
        oldPassword,
        newPassword,
      });

      if (res.success) {
        void haptics.success();
        setPasswordSuccess('Password changed successfully!');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setPasswordModalVisible(false);
          setPasswordSuccess(null);
        }, 1200);
      } else {
        void haptics.error();
        setPasswordError(res.error || 'Failed to update password.');
      }
    } catch {
      void haptics.error();
      setPasswordError('Network error. Please try again.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isProfileRefetching || isBundleRefetching}
            onRefresh={() => {
              void refetchProfile();
              void refetchBundle();
              void notifPrefsQuery.refetch();
            }}
            tintColor="#0066FF"
          />
        }
      >
        <View style={styles.contentWrapper}>
          {/* Top Profile Header Card - ALWAYS FIXED AT THE TOP */}
          <View style={styles.profileHeaderCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarLetter}>{initialLetter}</Text>
            </View>
            <Text style={styles.profileName}>{displayName}</Text>
            <View style={styles.badgeRow}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{studentCode}</Text>
              </View>
              <Text style={styles.classSubtitle}>
                {classGrade && section
                  ? `${classGrade} - ${section} • Roll No. ${rollNo}`
                  : classGrade || '—'}
              </Text>
            </View>
            <Text style={styles.campusNameText}>{campusName}</Text>
          </View>

          {/* Profile Pills Container */}
          <View style={styles.pillsContainer}>
            {/* PILL 1: Student ID & Bio */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'bio' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('bio')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Student ID & Bio"
              >
                <View style={styles.iconCircle}>
                  <User size={22} color="#0066FF" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Student ID & Bio</Text>
                  <Text style={styles.pillSubtitle}>
                    Personal records, parent contacts & ID pass
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'bio' ? (
                    <ChevronDown size={20} color="#0066FF" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'bio' && (
                <View style={styles.pillBody}>
                  {/* Hanging ID Card with Slow Pendulum Motion */}
                  <LanyardIdCard
                    student={student}
                    campusName={campusName}
                    studentCode={studentCode}
                    classGrade={classGrade}
                    section={section}
                    rollNo={rollNo}
                    displayName={displayName}
                    initialLetter={initialLetter}
                    academicYear={academicYear}
                  />

                  {/* Personal Records Table */}
                  <Text style={styles.sectionHeader}>Personal Records</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Calendar size={15} color="#64748B" />}
                      label="Date of Birth"
                      value={student?.dob || '—'}
                    />
                    <InfoRow
                      icon={<User size={15} color="#64748B" />}
                      label="Gender"
                      value={student?.gender || '—'}
                    />
                    <InfoRow
                      icon={<AlertCircle size={15} color="#64748B" />}
                      label="Blood Group"
                      value={student?.blood_group || '—'}
                    />
                    <InfoRow
                      icon={<MapPin size={15} color="#64748B" />}
                      label="Residential Address"
                      value={student?.address || '—'}
                      isLast
                    />
                  </View>

                  {/* Parent & Guardian Records */}
                  <Text style={styles.sectionHeader}>Parent / Guardian Details</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Users size={15} color="#64748B" />}
                      label="Parent / Guardian"
                      value={student?.parent_name || '—'}
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#64748B" />}
                      label="Primary Phone"
                      value={student?.parent_phone || '—'}
                    />
                    <InfoRow
                      icon={<Mail size={15} color="#64748B" />}
                      label="Parent Email"
                      value={student?.parent_email || '—'}
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#64748B" />}
                      label="Emergency Contact"
                      value={student?.emergency_contact || '—'}
                      isLast
                    />
                  </View>

                  {/* Academic Placement */}
                  <Text style={styles.sectionHeader}>Academic Placement</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<GraduationCap size={15} color="#64748B" />}
                      label="Academic Year"
                      value={academicYear}
                    />
                    <InfoRow
                      icon={<FileText size={15} color="#64748B" />}
                      label="Admission Number"
                      value={
                        student?.student_code
                          ? `ADM-${student.student_code}`
                          : 'Not assigned yet'
                      }
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#16A34A" />}
                      label="Enrollment Status"
                      value={
                        student?.status
                          ? `${student.status} Enrolled`
                          : 'Active Enrolled'
                      }
                      isLast
                    />
                  </View>

                  {Boolean(studentBundle?.enrollments?.length) && (
                    <>
                      <Text style={[styles.sectionHeader, { marginTop: 14 }]}>
                        Enrollment History
                      </Text>
                      <View style={styles.infoTable}>
                        {studentBundle!.enrollments!.map((enr, index) => (
                          <InfoRow
                            key={enr.id || `${enr.academic_year}-${index}`}
                            icon={<GraduationCap size={15} color="#0066FF" />}
                            label={`AY ${enr.academic_year || '—'}`}
                            value={`${enr.class_label || `${enr.class_grade || ''}-${enr.section || ''}`} • ${enr.status}`}
                            isLast={index === studentBundle!.enrollments!.length - 1}
                          />
                        ))}
                      </View>
                    </>
                  )}
                </View>
              )}
            </View>

            {/* PILL 2: Faculty Directory (Separated from Campus Details) */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'faculty' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('faculty')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Faculty Directory"
              >
                <View style={styles.iconCircle}>
                  <Users size={22} color="#0066FF" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Faculty Directory</Text>
                  <Text style={styles.pillSubtitle}>
                    Class teacher & subject teachers roster
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'faculty' ? (
                    <ChevronDown size={20} color="#0066FF" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'faculty' && (
                <View style={styles.pillBody}>
                  {/* Homeroom Teacher Spotlight */}
                  <Text style={styles.sectionHeader}>Homeroom / Class Teacher</Text>
                  <View style={styles.teacherSpotlightCard}>
                    <View style={styles.teacherAvatar}>
                      <Text style={styles.teacherAvatarText}>
                        {homeroomTeacher !== 'Not assigned yet'
                          ? homeroomTeacher.charAt(0).toUpperCase()
                          : 'T'}
                      </Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.teacherName}>{homeroomTeacher}</Text>
                      <Text style={styles.teacherDept}>
                        {classGrade
                          ? `${classGrade}${section ? ` - ${section}` : ''} Class Teacher`
                          : 'Class Teacher'}
                      </Text>
                      <Text style={styles.teacherNote}>
                        {homeroomTeacher !== 'Not assigned yet'
                          ? 'Available for academic coordination & student leaves'
                          : 'Homeroom faculty assignment for this section is in progress.'}
                      </Text>
                    </View>
                  </View>

                  {/* Subject Teachers Roster */}
                  <Text style={styles.sectionHeader}>Subject Teachers Roster</Text>
                  {subjectFacultyList.length > 0 ? (
                    <View style={styles.infoTable}>
                      {subjectFacultyList.map((item, index) => (
                        <InfoRow
                          key={`${item.subject}-${index}`}
                          icon={<FileText size={15} color="#0066FF" />}
                          label={item.subject}
                          value={item.teacher}
                          isLast={index === subjectFacultyList.length - 1}
                        />
                      ))}
                    </View>
                  ) : (
                    <View style={styles.emptyCardBox}>
                      <Text style={styles.emptyCardText}>
                        No subject faculty assignments recorded in timetable yet.
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* PILL 3: Campus Details (Separated from Faculty Directory) */}
            <View
              style={[
                styles.pillCard,
                expandedPill === 'campus' && styles.pillCardExpanded,
              ]}
            >
              <Pressable
                onPress={() => togglePill('campus')}
                style={styles.pillHeader}
                accessibilityRole="button"
                accessibilityLabel="Campus Details"
              >
                <View style={styles.iconCircle}>
                  <Building2 size={22} color="#0066FF" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Campus Details</Text>
                  <Text style={styles.pillSubtitle}>
                    School branch, board affiliation & address
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'campus' ? (
                    <ChevronDown size={20} color="#0066FF" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'campus' && (
                <View style={styles.pillBody}>
                  <Text style={styles.sectionHeader}>Campus Administration</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Building2 size={15} color="#64748B" />}
                      label="Institution Name"
                      value={campusName}
                    />
                    <InfoRow
                      icon={<ShieldCheck size={15} color="#64748B" />}
                      label="Institution Status"
                      value={
                        studentBundle?.institution?.status
                          ? String(studentBundle.institution.status).toUpperCase()
                          : campusName !== 'Not assigned yet'
                            ? 'ACTIVE'
                            : 'Not specified'
                      }
                    />
                    <InfoRow
                      icon={<MapPin size={15} color="#64748B" />}
                      label="Campus Address"
                      value={
                        [
                          studentBundle?.institution?.location,
                          studentBundle?.institution?.city,
                          studentBundle?.institution?.state,
                        ]
                          .filter(Boolean)
                          .join(', ') ||
                        student?.address ||
                        '—'
                      }
                    />
                    <InfoRow
                      icon={<Phone size={15} color="#64748B" />}
                      label="Support Desk"
                      value={
                        studentBundle?.institution?.contact_email ||
                        studentBundle?.institution?.contact_phone ||
                        '—'
                      }
                      isLast
                    />
                  </View>
                </View>
              )}
            </View>

            {/* PILL 4: Account & Security */}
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
                  <Settings size={22} color="#0066FF" strokeWidth={2.2} />
                </View>
                <View style={styles.pillTextColumn}>
                  <Text style={styles.pillTitle}>Account & Security</Text>
                  <Text style={styles.pillSubtitle}>
                    Password change, notifications & logout
                  </Text>
                </View>
                <View style={styles.chevronBox}>
                  {expandedPill === 'security' ? (
                    <ChevronDown size={20} color="#0066FF" strokeWidth={2.2} />
                  ) : (
                    <ChevronRight size={20} color="#CBD5E1" strokeWidth={2.2} />
                  )}
                </View>
              </Pressable>

              {expandedPill === 'security' && (
                <View style={styles.pillBody}>
                  {/* Institutional Login ID */}
                  <Text style={styles.sectionHeader}>Login Credentials</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<Mail size={15} color="#64748B" />}
                      label="Student Login Email"
                      value={
                        student?.student_email ||
                        user?.email ||
                        'Not specified'
                      }
                    />
                    <InfoRow
                      icon={<ShieldCheck size={15} color="#64748B" />}
                      label="Account Role"
                      value={user?.role || 'STUDENT'}
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#16A34A" />}
                      label="Session Security"
                      value="Encrypted via SecureStore"
                      isLast
                    />
                  </View>

                  {/* Change Password Trigger */}
                  <Text style={styles.sectionHeader}>Security & Passwords</Text>
                  <View style={{ gap: 8 }}>
                    <View style={styles.changePasswordBtn}>
                      <Fingerprint size={17} color="#0066FF" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.changePasswordText}>Biometric App Lock</Text>
                        <Text style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                          Require Face ID / Fingerprint on resume
                        </Text>
                      </View>
                      <Switch
                        value={biometricLockEnabled}
                        onValueChange={(val) => void handleToggleBiometricLock(val)}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={biometricLockEnabled ? '#0066FF' : '#F8FAFC'}
                      />
                    </View>
                    <Pressable
                      onPress={() => setPasswordModalVisible(true)}
                      style={styles.changePasswordBtn}
                    >
                      <KeyRound size={17} color="#0066FF" />
                      <Text style={styles.changePasswordText}>
                        Change Account Password
                      </Text>
                      <ChevronRight
                        size={16}
                        color="#94A3B8"
                        style={{ marginLeft: 'auto' }}
                      />
                    </Pressable>
                  </View>

                  {/* Legal & Data Governance (Play Store Compliance) */}
                  <Text style={styles.sectionHeader}>Legal &amp; Privacy</Text>
                  <View style={{ gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        void Linking.openURL('https://alphaeduhub.in/privacy-policy');
                      }}
                      style={styles.changePasswordBtn}
                    >
                      <ShieldCheck size={17} color="#0066FF" />
                      <Text style={styles.changePasswordText}>Privacy Policy</Text>
                      <ChevronRight
                        size={16}
                        color="#94A3B8"
                        style={{ marginLeft: 'auto' }}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        void Linking.openURL('https://alphaeduhub.in/terms');
                      }}
                      style={styles.changePasswordBtn}
                    >
                      <FileText size={17} color="#0066FF" />
                      <Text style={styles.changePasswordText}>Terms of Service</Text>
                      <ChevronRight
                        size={16}
                        color="#94A3B8"
                        style={{ marginLeft: 'auto' }}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        const targetEmail =
                          student?.student_email || user?.email || '';
                        Alert.alert(
                          'Request Account Deletion',
                          `Submit a deletion request for ${targetEmail || 'your account'}? Your institution admin will process removal within 7 business days.`,
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Request Deletion',
                              style: 'destructive',
                              onPress: () => {
                                void authService
                                  .requestAccountDeletion({
                                    email: targetEmail,
                                    role: user?.role || 'STUDENT',
                                    reason: 'Requested from Student Mobile App',
                                  })
                                  .then((res) => {
                                    Alert.alert(
                                      'Request Logged',
                                      res.message ||
                                        'Your deletion request has been submitted.'
                                    );
                                  })
                                  .catch(() => {
                                    void Linking.openURL(
                                      'https://alphaeduhub.in/delete-account'
                                    );
                                  });
                              },
                            },
                          ]
                        );
                      }}
                      style={[
                        styles.changePasswordBtn,
                        { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
                      ]}
                    >
                      <Trash2 size={17} color="#DC2626" />
                      <Text
                        style={[styles.changePasswordText, { color: '#DC2626' }]}
                      >
                        Request Account Deletion
                      </Text>
                      <ChevronRight
                        size={16}
                        color="#DC2626"
                        style={{ marginLeft: 'auto' }}
                      />
                    </Pressable>
                  </View>

                  {/* Notification Preferences */}
                  <Text style={styles.sectionHeader}>
                    Push Notification Preferences
                  </Text>
                  <View style={styles.infoTable}>
                    <View style={styles.switchRow}>
                      <Text style={styles.switchLabel}>
                        Examination Alerts
                      </Text>
                      <Switch
                        value={examAlerts}
                        onValueChange={(v) => updateNotifPreference('exam_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={examAlerts ? '#0066FF' : '#F1F5F9'}
                      />
                    </View>
                    <View style={styles.switchRow}>
                      <Text style={styles.switchLabel}>
                        Homework & Assignment Alerts
                      </Text>
                      <Switch
                        value={hwReminders}
                        onValueChange={(v) => updateNotifPreference('homework_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={hwReminders ? '#0066FF' : '#F1F5F9'}
                      />
                    </View>
                    <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                      <Text style={styles.switchLabel}>
                        Campus Notices & Circulars
                      </Text>
                      <Switch
                        value={circularAnnouncements}
                        onValueChange={(v) => updateNotifPreference('circular_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={circularAnnouncements ? '#0066FF' : '#F1F5F9'}
                      />
                    </View>
                  </View>

                  {/* App Version Info */}
                  <View style={styles.versionContainer}>
                    <Text style={styles.versionText}>
                      Alpha Edu Hub Campus Mobile • v1.0.0
                    </Text>
                    <Text style={styles.versionSubtext}>
                      Active session encrypted via SecureStore
                    </Text>
                  </View>

                  {/* Log Out Button */}
                  <AnimatedPressable
                    onPress={logout}
                    disabled={isLoggingOut}
                    scaleTo={0.96}
                    haptic="medium"
                    style={[styles.logoutButton, isLoggingOut && { opacity: 0.75 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Sign Out"
                  >
                    {isLoggingOut ? (
                      <ActivityIndicator size="small" color="#DC2626" />
                    ) : (
                      <LogOut size={18} color="#DC2626" />
                    )}
                    <Text style={styles.logoutButtonText}>
                      {isLoggingOut ? 'Logging out...' : 'Sign Out of Alpha Edu Hub'}
                    </Text>
                  </AnimatedPressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={passwordModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Lock size={20} color="#0066FF" />
              </View>
              <Text style={styles.modalTitle}>Change Password</Text>
              <Pressable
                onPress={() => setPasswordModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            {passwordError && (
              <View style={styles.modalErrorBox}>
                <Text style={styles.modalErrorText}>{passwordError}</Text>
              </View>
            )}

            {passwordSuccess && (
              <View style={styles.modalSuccessBox}>
                <Text style={styles.modalSuccessText}>{passwordSuccess}</Text>
              </View>
            )}

            <View style={styles.modalInputs}>
              <Text style={styles.inputLabel}>Current Password</Text>
              <View style={styles.passwordInputWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter current password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showPassword}
                  value={oldPassword}
                  onChangeText={setOldPassword}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowPassword((p) => !p)}
                  style={styles.eyeBtn}
                >
                  {showPassword ? (
                    <Eye size={18} color="#64748B" />
                  ) : (
                    <EyeOff size={18} color="#64748B" />
                  )}
                </Pressable>
              </View>

              <Text style={styles.inputLabel}>New Password (min 8 characters)</Text>
              <View style={styles.passwordInputWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter new password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showPassword}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.inputLabel}>Confirm New Password</Text>
              <View style={styles.passwordInputWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Re-type new password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showPassword}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <View style={styles.modalActionButtons}>
              <Pressable
                onPress={() => setPasswordModalVisible(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleChangePasswordSubmit}
                disabled={isChangingPassword}
                style={styles.submitBtn}
              >
                {isChangingPassword ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Update Password</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

/**
 * Hanging Lanyard ID Card with continuous slow pendulum swing and live backend values
 */
function LanyardIdCard({
  student,
  campusName,
  studentCode,
  classGrade,
  section,
  rollNo,
  displayName,
  initialLetter,
  academicYear,
}: {
  student: any;
  campusName: string;
  studentCode: string;
  classGrade: string;
  section: string;
  rollNo: string;
  displayName: string;
  initialLetter: string;
  academicYear: string;
}) {
  const [swingAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const settle = Animated.sequence([
      Animated.timing(swingAnim, {
        toValue: 0.7,
        duration: 900,
        easing: Easing.out(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(swingAnim, {
        toValue: -0.35,
        duration: 850,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(swingAnim, {
        toValue: 0,
        duration: 750,
        easing: Easing.out(Easing.sin),
        useNativeDriver: true,
      }),
    ]);
    settle.start();
    return () => settle.stop();
  }, [swingAnim]);

  const rotate = swingAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-3deg', '0deg', '3deg'],
  });

  const translateX = swingAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-6, 0, 6],
  });

  return (
    <View style={styles.lanyardWrapper}>
      {/* Black textured lanyard strap hanging down */}
      <View style={styles.lanyardStrap}>
        <View style={styles.lanyardStripeLeft} />
        <View style={styles.lanyardStripeRight} />
      </View>

      {/* Silver metallic clasp */}
      <View style={styles.claspAssembly}>
        <View style={styles.claspRing} />
        <View style={styles.claspHook} />
      </View>

      {/* Swinging ID Card */}
      <Animated.View
        style={[
          styles.lanyardCard,
          {
            transformOrigin: 'top center',
            transform: [{ translateX }, { rotate }],
          },
        ]}
      >
        {/* Punch slot hole at top of badge */}
        <View style={styles.slotHoleContainer}>
          <View style={styles.slotHole} />
        </View>

        {/* Card Header: Brand & Verified Pill */}
        <View style={styles.cardHeaderRow}>
          <View style={styles.brandRow}>
            <View style={styles.brandIconBox}>
              <Text style={styles.brandIconText}>α</Text>
            </View>
            <View style={{ marginLeft: 8 }}>
              <Text style={styles.brandTitle}>alphaeduhub</Text>
              <Text style={styles.brandSubtitle}>STUDENT CONSOLE</Text>
            </View>
          </View>
          <View style={styles.verifiedPill}>
            <ShieldCheck size={12} color="#4338CA" />
            <Text style={styles.verifiedPillText}>Verified</Text>
          </View>
        </View>

        {/* Big Hero Identity Section */}
        <View style={styles.cardHeroSection}>
          <View style={styles.idAvatarRing}>
            <View style={styles.idAvatar}>
              <Text style={styles.idAvatarLetter}>{initialLetter}</Text>
            </View>
          </View>

          <Text style={styles.idStudentBigName}>{displayName}</Text>
          <Text style={styles.idStudentTagline}>
            enrolled scholar • {campusName}
          </Text>
        </View>

        {/* Key Student Details Badges on Card */}
        <View style={styles.cardDetailsGrid}>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>STUDENT CODE</Text>
            <Text style={styles.cardDetailVal}>{studentCode}</Text>
          </View>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>CLASS & SEC</Text>
            <Text style={styles.cardDetailVal}>
              {classGrade && section
                ? `${classGrade} - ${section}`
                : classGrade || '—'}
            </Text>
          </View>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>ROLL NO</Text>
            <Text style={styles.cardDetailVal}>{rollNo}</Text>
          </View>
        </View>

        <View style={[styles.cardDetailsGrid, { marginTop: 8 }]}>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>BLOOD GROUP</Text>
            <Text style={styles.cardDetailVal}>
              {student?.blood_group || '—'}
            </Text>
          </View>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>DATE OF BIRTH</Text>
            <Text style={styles.cardDetailVal}>
              {student?.dob || '—'}
            </Text>
          </View>
          <View style={styles.cardDetailItem}>
            <Text style={styles.cardDetailLabel}>ACADEMIC YEAR</Text>
            <Text style={styles.cardDetailVal}>{academicYear}</Text>
          </View>
        </View>

        {/* Barcode Strip Simulation */}
        <View style={styles.barcodeSection}>
          <View style={styles.barcodeRow}>
            {BARCODE_BARS.map((width, idx) => (
              <View
                key={idx}
                style={[
                  styles.barcodeBar,
                  { width, opacity: idx % 2 === 0 ? 0.95 : 0.8 },
                ]}
              />
            ))}
          </View>
          <Text style={styles.barcodeText}>*{studentCode}*</Text>
        </View>

        {/* Bottom Row: Domain pill + Purple ERP badge */}
        <View style={styles.cardBottomRow}>
          <View style={styles.urlPill}>
            <Text style={styles.urlPillText}>alphaeduhub.in</Text>
          </View>

          <View style={styles.erpBadge}>
            <GraduationCap size={18} color="#FBBF24" />
            <Text style={styles.erpBadgeText}>ERP</Text>
          </View>
        </View>
      </Animated.View>
    </View>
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
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#DBEAFE',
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
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  codeBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0066FF',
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
    borderColor: '#BFDBFE',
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
    backgroundColor: '#EFF6FF',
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
    backgroundColor: '#FAFCFF',
    paddingHorizontal: 14,
    paddingBottom: 20,
    paddingTop: 8,
  },

  /* Hanging Lanyard and Badge Styles */
  lanyardWrapper: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  lanyardStrap: {
    width: 28,
    height: 44,
    backgroundColor: '#1E293B',
    borderRadius: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 3,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 3,
    zIndex: 10,
  },
  lanyardStripeLeft: {
    width: 2,
    height: '100%',
    backgroundColor: '#334155',
  },
  lanyardStripeRight: {
    width: 2,
    height: '100%',
    backgroundColor: '#334155',
  },
  claspAssembly: {
    alignItems: 'center',
    marginTop: -2,
    zIndex: 11,
  },
  claspRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.2,
    borderColor: '#94A3B8',
    backgroundColor: '#CBD5E1',
  },
  claspHook: {
    width: 8,
    height: 10,
    backgroundColor: '#64748B',
    borderRadius: 2,
    marginTop: -2,
  },
  lanyardCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 18,
    marginTop: -6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  slotHoleContainer: {
    alignItems: 'center',
    marginBottom: 10,
  },
  slotHole: {
    width: 34,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#4338CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  brandTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  brandSubtitle: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 14,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  cardHeroSection: {
    alignItems: 'center',
    marginVertical: 14,
  },
  idAvatarRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    padding: 3,
    backgroundColor: '#EFF6FF',
    borderWidth: 2,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  idAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  idAvatarLetter: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
  },
  idStudentBigName: {
    marginTop: 10,
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  idStudentTagline: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
  },
  cardDetailsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  cardDetailItem: {
    flex: 1,
    alignItems: 'center',
  },
  cardDetailLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  cardDetailVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  barcodeSection: {
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    gap: 1.5,
  },
  barcodeBar: {
    height: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 0.5,
  },
  barcodeText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 1.5,
    marginTop: 3,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  urlPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  urlPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  erpBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#4338CA',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4338CA',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  erpBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },

  /* Categorical Info Sections */
  sectionHeader: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginTop: 14,
    marginBottom: 8,
  },
  infoTable: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    paddingHorizontal: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  infoRowLast: {
    borderBottomWidth: 0,
  },
  infoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  infoRowIcon: {
    marginRight: 8,
  },
  infoRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  infoRowValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    textAlign: 'right',
    maxWidth: '55%',
  },
  teacherSpotlightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  teacherAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0066FF',
  },
  teacherName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  teacherDept: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  teacherNote: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 3,
  },
  emptyCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCardText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  feeSummaryBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 10,
  },
  feeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  feeSummaryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusPaid: {
    backgroundColor: '#ECFDF5',
  },
  statusPaidText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700',
  },
  statusDue: {
    backgroundColor: '#FEF2F2',
  },
  statusDueText: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '700',
  },
  statusTagText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  feeMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  miniLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  receiptsList: {
    gap: 8,
  },
  receiptItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 10,
  },
  receiptIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptNo: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  receiptTerm: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  receiptDate: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  downloadBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePasswordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  changePasswordText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0066FF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  switchLabel: {
    fontSize: 12.5,
    color: '#334155',
    fontWeight: '500',
  },
  versionContainer: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  versionText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
  versionSubtext: {
    fontSize: 10.5,
    color: '#CBD5E1',
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 10,
    gap: 8,
  },
  logoutButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalCloseText: {
    fontSize: 18,
    color: '#94A3B8',
    fontWeight: '700',
  },
  modalErrorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  modalErrorText: {
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '500',
  },
  modalSuccessBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  modalSuccessText: {
    color: '#059669',
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalInputs: {
    marginTop: 14,
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 4,
  },
  passwordInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 14,
    color: '#0F172A',
  },
  eyeBtn: {
    padding: 6,
  },
  modalActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  submitBtn: {
    flex: 2,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#0066FF',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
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
import { useNavigation, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileText,
  Fingerprint,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { authService, teacherService } from '@/services/auth';
import { syncPushTokenAndPreferences } from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showSuccessToast } from '@/store/toastStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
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

export default function TeacherProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const nav = useNavigation();
  const { logout, isLoggingOut } = useLogout();

  // Expanded pill: 'dossier' | 'duties' | 'security' | null
  const [expandedPill, setExpandedPill] = useState<string | null>('dossier');

  // Pendulum swing animation for Faculty ID card
  const swingAnim = useState(() => new Animated.Value(0))[0];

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

  const rotateInterpolation = swingAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-1.8deg', '0deg', '1.8deg'],
  });

  const queryClient = useQueryClient();

  const [isEditDossierModalOpen, setIsEditDossierModalOpen] = useState(false);
  const [biometricLockEnabled, setBiometricLockState] = useState(false);

  useEffect(() => {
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
  const [editBio, setEditBio] = useState('');
  const [editQualifications, setEditQualifications] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editAltPhone, setEditAltPhone] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [editMaxPeriods, setEditMaxPeriods] = useState('30');
  const [prefOverrides, setPrefOverrides] = useState<{
    exam_alerts?: boolean;
    homework_alerts?: boolean;
    circular_alerts?: boolean;
  }>({});

  // Re-tap active navigation tab to collapse pill or close modals
  useEffect(() => {
    const unsubscribe = nav.addListener('tabPress' as any, (e: any) => {
      if (isEditDossierModalOpen) {
        e.preventDefault();
        setIsEditDossierModalOpen(false);
      } else if (expandedPill !== 'dossier') {
        e.preventDefault();
        setExpandedPill('dossier');
      }
    });
    return unsubscribe;
  }, [nav, isEditDossierModalOpen, expandedPill]);

  // Android hardware back button handler
  useEffect(() => {
    const onBackPress = () => {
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
  }, [isEditDossierModalOpen, expandedPill]);

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      !facultyBundleQuery.data?.teacher,
  });

  const notifPrefsQuery = useQuery({
    queryKey: ['notification-prefs', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getUserNotificationPreferences(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const examAlerts = prefOverrides.exam_alerts ?? notifPrefsQuery.data?.exam_alerts ?? true;
  const hwAlerts = prefOverrides.homework_alerts ?? notifPrefsQuery.data?.homework_alerts ?? true;
  const circularAlerts = prefOverrides.circular_alerts ?? notifPrefsQuery.data?.circular_alerts ?? true;

  const updateNotifPreference = (
    key: 'exam_alerts' | 'homework_alerts' | 'circular_alerts',
    val: boolean
  ) => {
    const nextPrefs = {
      exam_alerts: key === 'exam_alerts' ? val : examAlerts,
      homework_alerts: key === 'homework_alerts' ? val : hwAlerts,
      circular_alerts: key === 'circular_alerts' ? val : circularAlerts,
    };
    setPrefOverrides(nextPrefs);
    if (user?.userId) {
      void syncPushTokenAndPreferences({
        userId: user.userId,
        institutionId:
          facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId || null,
        userRole: user.role || 'TEACHER',
        preferences: nextPrefs,
      });
    }
  };

  const institutionNicknameQuery = useQuery({
    queryKey: ['institution-app-display-name', user?.tenantId],
    queryFn: () => supabaseDataService.getInstitutionAppDisplayName(user?.tenantId),
    enabled: Boolean(user?.tenantId),
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (payload: Parameters<typeof teacherService.updateProfile>[0]) => {
      const instId =
        facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId || '';
      if (instId && user?.userId) {
        await supabaseDataService.syncStaffSubjects({
          institutionId: instId,
          staffId: user.userId,
          subjectIds: selectedSubjectIds,
          maxPeriodsPerWeek: Number(editMaxPeriods) || 30,
        });
      }
      return teacherService.updateProfile(payload);
    },
    onSuccess: () => {
      showSuccessToast('Faculty dossier & teaching subjects saved');
      setIsEditDossierModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
    },
    onError: (err: unknown) => {
      Alert.alert(
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to save profile updates right now.'
      );
    },
  });

  const dashboard = dashboardQuery.data;
  const bundle = facultyBundleQuery.data;
  const teacher = (bundle?.teacher as any) || dashboard?.teacher;
  const subjectsCatalog = bundle?.subjects_catalog ?? [];
  const staffSubjects = bundle?.staff_subjects ?? [];

  const handleOpenEditDossier = () => {
    setEditBio(teacher?.bio || '');
    setEditQualifications(teacher?.academic_qualifications || teacher?.qualifications || '');
    setEditAddress(teacher?.address || '');
    setEditAltPhone(teacher?.alt_phone || '');
    setEditEmergencyPhone(teacher?.emergency_contact || '');
    setSelectedSubjectIds(staffSubjects.map((s) => s.subject_id));
    setEditMaxPeriods(String(staffSubjects[0]?.max_periods_per_week || 30));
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

  const togglePill = (key: string) => {
    void haptics.selection();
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
  const campus = institutionNicknameQuery.data || '—';
  const email = teacher?.email || user?.email || '—';
  const phone = teacher?.phone || '—';
  const address = teacher?.address || '—';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={facultyBundleQuery.isRefetching || dashboardQuery.isRefetching}
            onRefresh={() => {
              void facultyBundleQuery.refetch();
              if (!facultyBundleQuery.data?.teacher) {
                void dashboardQuery.refetch();
              }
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
                      value={
                        bundle?.homeroom?.class_label ||
                        dashboard?.assignedHomeroom ||
                        'Not assigned'
                      }
                    />
                    <InfoRow
                      icon={<CheckCircle2 size={15} color="#059669" />}
                      label="Subjects Taught"
                      value={
                        staffSubjects.length > 0
                          ? staffSubjects.map((s) => s.subject_name).filter(Boolean).join(', ')
                          : 'Tap Edit to select'
                      }
                    />
                      <InfoRow
                        icon={<User size={15} color="#059669" />}
                        label="Employment Type"
                        value={teacher?.employment_type || '—'}
                        isLast
                      />
                  </View>

                  {/* Teaching Workload */}
                  <Text style={styles.sectionHeader}>Teaching Workload Metrics</Text>
                  <View style={styles.infoTable}>
                    <InfoRow
                      icon={<GraduationCap size={15} color="#059669" />}
                      label="Assigned Class Sections"
                      value={`${
                        bundle?.assigned_classes?.length ??
                        dashboard?.classes?.length ??
                        0
                      } Sections`}
                    />
                    <InfoRow
                      icon={<CalendarCheck size={15} color="#059669" />}
                      label="Weekly Teaching Slots"
                      value={(() => {
                        const scheduledCount = (bundle?.timetable ?? []).filter(
                          (slot) => !slot.is_break
                        ).length;
                        if (scheduledCount > 0) {
                          return `${scheduledCount} Teaching Periods`;
                        }
                        if (dashboard?.classes?.length) {
                          return `${dashboard.classes.length * 4} Teaching Periods`;
                        }
                        return '0 Teaching Periods';
                      })()}
                    />
                    <InfoRow
                      icon={<User size={15} color="#059669" />}
                      label="Students Under Instruction"
                      value={`${
                        bundle?.roster_students?.length ??
                        dashboard?.students?.length ??
                        0
                      } Students`}
                      isLast
                    />
                  </View>
                </View>
              )}
            </View>

            {/* PILL 3: Account & Security */}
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
                  <View style={{ gap: 8 }}>
                    <View style={styles.changePasswordBtn}>
                      <Fingerprint size={17} color="#059669" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.changePasswordText}>Biometric App Lock</Text>
                        <Text style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                          Require Face ID / Fingerprint on resume
                        </Text>
                      </View>
                      <Switch
                        value={biometricLockEnabled}
                        onValueChange={(val) => void handleToggleBiometricLock(val)}
                        trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                        thumbColor={biometricLockEnabled ? '#059669' : '#F8FAFC'}
                      />
                    </View>
                    <Pressable
                      onPress={() => router.push('/(auth)/change-password')}
                      style={styles.changePasswordBtn}
                    >
                      <KeyRound size={17} color="#059669" />
                      <Text style={styles.changePasswordText}>Change Account Password</Text>
                      <ChevronRight size={16} color="#94A3B8" style={{ marginLeft: 'auto' }} />
                    </Pressable>
                  </View>

                  {/* Legal & Data Governance */}
                  <Text style={styles.sectionHeader}>Legal &amp; Privacy</Text>
                  <View style={{ gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        void Linking.openURL('https://alphaeduhub.in/privacy-policy');
                      }}
                      style={styles.changePasswordBtn}
                    >
                      <ShieldCheck size={17} color="#059669" />
                      <Text style={styles.changePasswordText}>Privacy Policy</Text>
                      <ChevronRight size={16} color="#94A3B8" style={{ marginLeft: 'auto' }} />
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        void Linking.openURL('https://alphaeduhub.in/terms');
                      }}
                      style={styles.changePasswordBtn}
                    >
                      <FileText size={17} color="#059669" />
                      <Text style={styles.changePasswordText}>Terms of Service</Text>
                      <ChevronRight size={16} color="#94A3B8" style={{ marginLeft: 'auto' }} />
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        Alert.alert(
                          'Request Account Deletion',
                          `Submit a deletion request for ${email !== '—' ? email : 'your account'}? Your institution admin will process removal within 7 business days.`,
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Request Deletion',
                              style: 'destructive',
                              onPress: () => {
                                void authService
                                  .requestAccountDeletion({
                                    email: email !== '—' ? email : user?.email,
                                    role: user?.role || 'TEACHER',
                                    reason: 'Requested from Faculty Mobile App',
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
                      <Text style={[styles.changePasswordText, { color: '#DC2626' }]}>
                        Request Account Deletion
                      </Text>
                      <ChevronRight size={16} color="#DC2626" style={{ marginLeft: 'auto' }} />
                    </Pressable>
                  </View>

                  {/* Notification Preferences */}
                  <Text style={styles.sectionHeader}>Push Notification Preferences</Text>
                  <View style={styles.infoTable}>
                    <View style={styles.switchRow}>
                      <Text style={styles.switchLabel}>Exam &amp; Evaluation Alerts</Text>
                      <Switch
                        value={examAlerts}
                        onValueChange={(v) => updateNotifPreference('exam_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                        thumbColor={examAlerts ? '#059669' : '#F1F5F9'}
                      />
                    </View>
                    <View style={styles.switchRow}>
                      <Text style={styles.switchLabel}>Assignment &amp; Class Alerts</Text>
                      <Switch
                        value={hwAlerts}
                        onValueChange={(v) => updateNotifPreference('homework_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                        thumbColor={hwAlerts ? '#059669' : '#F1F5F9'}
                      />
                    </View>
                    <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                      <Text style={styles.switchLabel}>Campus Notices &amp; Circulars</Text>
                      <Switch
                        value={circularAlerts}
                        onValueChange={(v) => updateNotifPreference('circular_alerts', v)}
                        trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                        thumbColor={circularAlerts ? '#059669' : '#F1F5F9'}
                      />
                    </View>
                  </View>

                  {/* App Version Info */}
                  <View style={styles.versionContainer}>
                    <Text style={styles.versionText}>Alpha Edu Hub Faculty Console • v1.0.0</Text>
                    <Text style={styles.versionSubtext}>Active session encrypted via SecureStore</Text>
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
                      {isLoggingOut ? 'Logging out...' : 'Sign Out of Faculty Console'}
                    </Text>
                  </AnimatedPressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Edit Dossier Modal */}
      <Modal visible={isEditDossierModalOpen} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Faculty Dossier</Text>
              <Pressable onPress={() => setIsEditDossierModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Subjects You Teach (Used in Timetable)</Text>
                {subjectsCatalog.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                    {subjectsCatalog.map((sub) => {
                      const active = selectedSubjectIds.includes(sub.id);
                      return (
                        <Pressable
                          key={sub.id}
                          onPress={() => {
                            void haptics.selection();
                            setSelectedSubjectIds((prev) =>
                              prev.includes(sub.id)
                                ? prev.filter((id) => id !== sub.id)
                                : [...prev, sub.id]
                            );
                          }}
                          style={{
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: active ? '#059669' : '#CBD5E1',
                            backgroundColor: active ? '#ECFDF5' : '#F8FAFC',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? '#059669' : '#475569',
                            }}
                          >
                            {sub.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
                    No subjects configured by administration yet.
                  </Text>
                )}

                <Text style={styles.inputLabel}>Max Periods Per Week</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  placeholder="30"
                  value={editMaxPeriods}
                  onChangeText={(txt) => setEditMaxPeriods(txt.replace(/[^0-9]/g, ''))}
                />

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
        </KeyboardAvoidingView>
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
});
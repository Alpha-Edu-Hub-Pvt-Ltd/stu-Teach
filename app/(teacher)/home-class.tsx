import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Lock,
  Megaphone,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { rfidService, RfidPunchLog } from '@/services/rfid';
import {
  dispatchPushNotification,
  formatNotificationDate,
} from '@/services/notifications';
import {
  parseClassGradeSection,
  supabaseDataService,
} from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showSuccessToast } from '@/store/toastStore';
import { getApiErrorMessage } from '@/services/api';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { StudentRegisterModal } from '@/components/teacher/StudentRegisterModal';
import { haptics } from '@/utils/haptics';
import { fetchWithLocalFallback, writeLocalCache } from '@/utils/localCache';
import { enqueueOfflineMutation, isLikelyNetworkError } from '@/utils/offlineQueue';
import { showAppAlert } from '@/store/dialogStore';
import { formatLocalDateYmd } from '@/utils/date';
import { checkNfcAvailability, startNfcTagSession } from '@/utils/nfcReader';

interface RollCallRowProps {
  id: string;
  fullName: string;
  studentCode: string;
  rollNumber?: string | null;
  status: 'present' | 'absent' | 'late';
  isRfidLocked?: boolean;
  onToggle: (id: string, status: 'present' | 'absent' | 'late') => void;
}

const RollCallRow = React.memo(function RollCallRow({
  id,
  fullName,
  studentCode,
  rollNumber,
  status,
  isRfidLocked = false,
  onToggle,
}: RollCallRowProps) {
  return (
    <View style={styles.studentRollCard}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.studentRollName}>{fullName}</Text>
          {isRfidLocked && (
            <View style={styles.rfidLockBadge}>
              <Lock size={10} color="#059669" strokeWidth={2.5} />
              <Text style={styles.rfidLockBadgeText}>RFID</Text>
            </View>
          )}
        </View>
        <Text style={styles.studentRollMeta}>
          {studentCode} • Roll {rollNumber || '—'}
        </Text>
      </View>
      <View style={[styles.toggleGroup, isRfidLocked && { opacity: 0.72 }]}>
        <Pressable
          onPress={() => onToggle(id, 'present')}
          style={[
            styles.toggleBtn,
            status === 'present' && styles.toggleBtnPresent,
          ]}
        >
          <Text
            style={[
              styles.toggleBtnText,
              status === 'present' && styles.toggleBtnTextActive,
            ]}
          >
            P
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onToggle(id, 'absent')}
          style={[
            styles.toggleBtn,
            status === 'absent' && styles.toggleBtnAbsent,
          ]}
        >
          <Text
            style={[
              styles.toggleBtnText,
              status === 'absent' && styles.toggleBtnTextActive,
            ]}
          >
            A
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onToggle(id, 'late')}
          style={[
            styles.toggleBtn,
            status === 'late' && styles.toggleBtnLate,
          ]}
        >
          <Text
            style={[
              styles.toggleBtnText,
              status === 'late' && styles.toggleBtnTextActive,
            ]}
          >
            L
          </Text>
        </Pressable>
      </View>
    </View>
  );
});

export default function TeacherHomeClassScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'ATTENDANCE' | 'TOOLS'>('ATTENDANCE');
  const [isRfidMode, setIsRfidMode] = useState(false);
  const [nfcStatus, setNfcStatus] = useState<{
    supported: boolean;
    enabled: boolean;
    reason?: string;
  }>({
    supported: false,
    enabled: false,
  });
  const [isPunchingCard, setIsPunchingCard] = useState(false);
  const [deletingPunchId, setDeletingPunchId] = useState<string | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [rosterSearch, setRosterSearch] = useState('');
  const debouncedRosterSearch = useDebouncedValue(rosterSearch, 250);
  const [isSaving, setIsSaving] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<
    Record<string, 'present' | 'absent' | 'late'>
  >({});
  const [absenceRemarks, setAbsenceRemarks] = useState<Record<string, string>>({});
  const [notifyGuardians, setNotifyGuardians] = useState<Record<string, boolean>>({});

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 30,
  });

  const hasBundleHomeroom = Boolean(facultyBundleQuery.data?.homeroom);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      !facultyBundleQuery.isLoading &&
      !hasBundleHomeroom,
  });

  const staffQuery = useQuery({
    queryKey: ['teacher-staff-homeroom', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getTeacherStaffRecord({
        staffId: user?.userId,
        institutionId: user?.tenantId,
      }),
    enabled:
      Boolean(user?.userId) &&
      !facultyBundleQuery.isLoading &&
      !hasBundleHomeroom,
  });

  const homeroomClassQuery = useQuery({
    queryKey: ['teacher-canonical-homeroom', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getHomeroomByTeacher(user!.userId, user?.tenantId),
    enabled:
      Boolean(user?.userId) &&
      !facultyBundleQuery.isLoading &&
      !hasBundleHomeroom,
  });

  const dashboard = dashboardQuery.data;
  const resolvedInstitutionId =
    user?.tenantId ||
    facultyBundleQuery.data?.homeroom?.institution_id ||
    homeroomClassQuery.data?.institution_id ||
    staffQuery.data?.institution_id ||
    '';
  const rawHomeroom =
    (facultyBundleQuery.data?.homeroom
      ? `${facultyBundleQuery.data.homeroom.class_grade}-${facultyBundleQuery.data.homeroom.section}`
      : '') ||
    (homeroomClassQuery.data
      ? `${homeroomClassQuery.data.class_grade}-${homeroomClassQuery.data.section}`
      : '') ||
    dashboard?.assignedHomeroom ||
    dashboard?.teacher?.academic_duties?.homeroomClass ||
    staffQuery.data?.academic_duties?.homeroomClass ||
    '';
  const parsedHomeroom = useMemo(
    () => parseClassGradeSection(rawHomeroom),
    [rawHomeroom]
  );
  const hasHomeroom = Boolean(parsedHomeroom.classGrade && parsedHomeroom.section);

  const homeroomStudentsQuery = useQuery({
    queryKey: [
      'homeroom-students',
      resolvedInstitutionId,
      parsedHomeroom.classGrade,
      parsedHomeroom.section,
    ],
    queryFn: () =>
      fetchWithLocalFallback(
        `homeroom-students:${resolvedInstitutionId}:${parsedHomeroom.classGrade}:${parsedHomeroom.section}`,
        () =>
          supabaseDataService.getHomeroomStudents({
            institutionId: resolvedInstitutionId,
            classGrade: parsedHomeroom.classGrade,
            section: parsedHomeroom.section,
          })
      ),
    enabled: Boolean(resolvedInstitutionId && hasHomeroom),
  });

  const students = useMemo(
    () => (hasHomeroom ? (homeroomStudentsQuery.data ?? []) : []),
    [hasHomeroom, homeroomStudentsQuery.data]
  );

  const todayYmd = useMemo(() => formatLocalDateYmd(), []);
  const todayCacheKey = `homeroom-today-attendance:${resolvedInstitutionId}:${parsedHomeroom.classGrade}:${parsedHomeroom.section}:${todayYmd}`;
  const todayStudentCodes = useMemo(
    () => students.map((s) => s.student_code).filter(Boolean),
    [students]
  );

  const todayAttendanceQuery = useQuery({
    queryKey: [
      'homeroom-today-attendance',
      resolvedInstitutionId,
      parsedHomeroom.classGrade,
      parsedHomeroom.section,
      todayYmd,
    ],
    queryFn: () =>
      fetchWithLocalFallback(todayCacheKey, () =>
        supabaseDataService.getHomeroomMonthlyAttendance({
          institutionId: resolvedInstitutionId,
          studentCodes: todayStudentCodes,
          monthStart: todayYmd,
          monthEnd: todayYmd,
        })
      ),
    enabled: Boolean(resolvedInstitutionId && hasHomeroom && todayStudentCodes.length > 0),
    staleTime: 1000 * 60 * 5,
  });

  const savedTodayRecords = useMemo(() => {
    const nextRecords: Record<string, 'present' | 'absent' | 'late'> = {};
    if (!todayAttendanceQuery.data || todayAttendanceQuery.data.length === 0 || students.length === 0) {
      return nextRecords;
    }
    const byCode = new Map(
      todayAttendanceQuery.data.map((r) => [r.student_code, r])
    );
    for (const st of students) {
      const saved = byCode.get(st.student_code);
      if (!saved) continue;
      const upper = (saved.status || '').trim().toUpperCase();
      if (upper === 'ABSENT') {
        nextRecords[st.id] = 'absent';
      } else if (upper === 'LEAVE' || upper === 'LATE') {
        nextRecords[st.id] = 'late';
      } else if (upper === 'PRESENT') {
        nextRecords[st.id] = 'present';
      }
    }
    return nextRecords;
  }, [students, todayAttendanceQuery.data]);

  const rfidPunchesQuery = useQuery({
    queryKey: ['homeroom-rfid-punches', resolvedInstitutionId, todayYmd],
    queryFn: () => rfidService.getTodayPunches(todayYmd),
    enabled: Boolean(hasHomeroom && resolvedInstitutionId),
    staleTime: 10_000,
  });

  const classRfidPunches = useMemo(() => {
    const all = rfidPunchesQuery.data ?? [];
    if (students.length === 0) return all;
    const idSet = new Set(students.map((s) => s.id));
    const codeSet = new Set(students.map((s) => s.student_code));
    return all.filter((p) => idSet.has(p.holder_id) || (p.holder_code ? codeSet.has(p.holder_code) : false));
  }, [rfidPunchesQuery.data, students]);

  const rfidLockedIds = useMemo(() => {
    const locked = new Set<string>();
    const codeToId = new Map(students.map((s) => [s.student_code, s.id]));
    const idSet = new Set(students.map((s) => s.id));
    for (const p of classRfidPunches) {
      if (idSet.has(p.holder_id)) locked.add(p.holder_id);
      else if (p.holder_code && codeToId.has(p.holder_code)) {
        locked.add(codeToId.get(p.holder_code)!);
      }
    }
    return locked;
  }, [classRfidPunches, students]);

  const effectiveAttendanceRecords = useMemo(() => {
    const merged: Record<string, 'present' | 'absent' | 'late'> = {
      ...savedTodayRecords,
      ...attendanceRecords,
    };
    rfidLockedIds.forEach((id) => {
      merged[id] = 'present';
    });
    return merged;
  }, [attendanceRecords, rfidLockedIds, savedTodayRecords]);

  const filteredStudents = useMemo(() => {
    const q = debouncedRosterSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (st) =>
        st.full_name?.toLowerCase().includes(q) ||
        st.roll_number?.toLowerCase().includes(q) ||
        st.student_code?.toLowerCase().includes(q)
    );
  }, [debouncedRosterSearch, students]);

  const homeroom = hasHomeroom
    ? `${parsedHomeroom.classGrade}-${parsedHomeroom.section}`
    : 'Not assigned';
  const facultyName =
    (facultyBundleQuery.data?.teacher as { full_name?: string } | undefined)?.full_name ||
    dashboard?.teacher?.full_name ||
    staffQuery.data?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    'Homeroom Faculty';
  const markingDateLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    []
  );

  const handleBack = useCallback(() => {
    if (step === 2) {
      setStep(1);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, step]);

  useEffect(() => {
    const onBackPress = () => {
      if (step === 2) {
        setStep(1);
        return true;
      }
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, step]);

  const handleToggleAttendance = useCallback(
    (studentId: string, status: 'present' | 'absent' | 'late') => {
      if (rfidLockedIds.has(studentId)) {
        void haptics.warning();
        showSuccessToast('Locked by RFID — delete from RFID log to mark absent');
        return;
      }
      setAttendanceRecords((prev) => ({
        ...prev,
        [studentId]: status,
      }));
    },
    [rfidLockedIds]
  );

  const handleMarkAllPresent = () => {
    void haptics.selection();
    const next: Record<string, 'present' | 'absent' | 'late'> = {};
    students.forEach((s) => {
      next[s.id] = 'present';
    });
    setAttendanceRecords(next);
    showSuccessToast(`Marked all ${students.length} students Present`);
  };

  const handleClearAll = () => {
    const next: Record<string, 'present' | 'absent' | 'late'> = {};
    rfidLockedIds.forEach((id) => {
      next[id] = 'present';
    });
    setAttendanceRecords(next);
  };

  const handleCardPunch = useCallback(
    async (rawUid: string) => {
      const uid = rawUid.trim().toUpperCase();
      if (!uid || isPunchingCard) return;
      setIsPunchingCard(true);
      try {
        const res = await rfidService.punchCard(uid, homeroom);
        void haptics.success();
        if (res.debounced) {
          showSuccessToast(res.message || `${res.holder?.name || uid} already punched`);
        } else {
          showSuccessToast(`${res.holder?.name || uid} marked Present`);
        }
        await queryClient.invalidateQueries({ queryKey: ['homeroom-rfid-punches'] });
        void queryClient.invalidateQueries({ queryKey: ['homeroom-today-attendance'] });
      } catch (err: unknown) {
        void haptics.error();
        showAppAlert('Card Read Failed', err instanceof Error ? err.message : 'Unable to record RFID punch.');
      } finally {
        setIsPunchingCard(false);
      }
    },
    [homeroom, isPunchingCard, queryClient]
  );

  const handleDeleteRfidPunch = useCallback(
    async (punch: RfidPunchLog) => {
      setDeletingPunchId(punch.id);
      try {
        await rfidService.deletePunch(punch.id);
        void haptics.selection();
        const targetStudent = students.find(
          (s) => s.id === punch.holder_id || (punch.holder_code && s.student_code === punch.holder_code)
        );
        if (targetStudent) {
          setAttendanceRecords((prev) => ({ ...prev, [targetStudent.id]: 'absent' }));
        }
        await queryClient.invalidateQueries({ queryKey: ['homeroom-rfid-punches'] });
        void queryClient.invalidateQueries({ queryKey: ['homeroom-today-attendance'] });
        showSuccessToast(`${punch.holder_name || 'Student'} marked Absent`);
      } catch (err: unknown) {
        void haptics.error();
        showAppAlert('Delete Failed', err instanceof Error ? err.message : 'Could not remove punch.');
      } finally {
        setDeletingPunchId(null);
      }
    },
    [queryClient, students]
  );

  useEffect(() => {
    if (!isRfidMode || activeTab !== 'ATTENDANCE' || step !== 1) return;
    let mounted = true;
    let stopNfc: (() => Promise<void>) | null = null;

    void checkNfcAvailability().then(async (status) => {
      if (!mounted) return;
      setNfcStatus(status);
      if (status.supported && status.enabled) {
        stopNfc = await startNfcTagSession((uid) => {
          void handleCardPunch(uid);
        });
      }
    });

    return () => {
      mounted = false;
      if (stopNfc) void stopNfc();
    };
  }, [activeTab, handleCardPunch, isRfidMode, step]);

  const presentCount = useMemo(
    () => students.filter((s) => (effectiveAttendanceRecords[s.id] ?? 'present') === 'present').length,
    [effectiveAttendanceRecords, students]
  );
  const absentCount = useMemo(
    () => students.filter((s) => effectiveAttendanceRecords[s.id] === 'absent').length,
    [effectiveAttendanceRecords, students]
  );
  const lateCount = useMemo(
    () => students.filter((s) => effectiveAttendanceRecords[s.id] === 'late').length,
    [effectiveAttendanceRecords, students]
  );
  const totalMarked = Object.keys(effectiveAttendanceRecords).length;

  const attendanceRate = useMemo(() => {
    if (students.length === 0) return 100;
    const effectivePresent = presentCount + lateCount;
    return Math.round((effectivePresent / students.length) * 100);
  }, [presentCount, lateCount, students.length]);

  const nonPresentStudents = useMemo(() => {
    return students.filter((s) => {
      const st = effectiveAttendanceRecords[s.id];
      return st === 'absent' || st === 'late';
    });
  }, [effectiveAttendanceRecords, students]);

  const handleFinalSave = async () => {
    if (isSaving || !hasHomeroom || !resolvedInstitutionId) return;
    setIsSaving(true);
    try {
      const todayStr = formatLocalDateYmd();
      const entries = students.map((s) => {
        const st = effectiveAttendanceRecords[s.id];
        const isAbs = st === 'absent';
        const customRemark = absenceRemarks[s.id]?.trim();
        return {
          institution_id: resolvedInstitutionId,
          student_id: s.id,
          student_code: s.student_code,
          date: todayStr,
          status: (isAbs ? 'ABSENT' : 'PRESENT') as 'PRESENT' | 'ABSENT',
          remarks: customRemark || (st === 'late' ? 'Late arrival' : ''),
        };
      });
      try {
        await supabaseDataService.saveHomeroomAttendance(entries);
        await writeLocalCache(
          todayCacheKey,
          entries.map((e) => ({
            student_code: e.student_code,
            student_id: e.student_id ?? null,
            date: e.date,
            status: e.status,
          }))
        );
      } catch (saveErr) {
        if (isLikelyNetworkError(saveErr)) {
          await writeLocalCache(
            todayCacheKey,
            entries.map((e) => ({
              student_code: e.student_code,
              student_id: e.student_id ?? null,
              date: e.date,
              status: e.status,
            }))
          );
          await enqueueOfflineMutation({
            type: 'SAVE_HOMEROOM_ATTENDANCE',
            payload: entries,
          });
          showSuccessToast('Attendance saved offline — will sync when online');
          setStep(1);
          router.replace('/(teacher)/(tabs)/home');
          return;
        }
        throw saveErr;
      }
      setAttendanceRecords({});
      if (resolvedInstitutionId) {
        const absentStudentIds = students
          .filter(
            (s) =>
              effectiveAttendanceRecords[s.id] === 'absent' &&
              (notifyGuardians[s.id] ?? true)
          )
          .map((s) => s.id);
        if (absentStudentIds.length > 0) {
          const dateFmt = formatNotificationDate(todayStr);
          void dispatchPushNotification({
            institutionId: resolvedInstitutionId,
            targetUserIds: absentStudentIds,
            title: 'Marked Absent',
            body: `${homeroom} • ${dateFmt || todayStr}`,
            route: '/(student)/attendance',
            category: 'circular',
          }).catch(() => {});
        }
      }
      void queryClient.invalidateQueries({ queryKey: ['student-attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['student-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['homeroom-students'] });
      void queryClient.invalidateQueries({ queryKey: ['homeroom-today-attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['homeroom-monthly-attendance'] });

      showAppAlert(
        'Homeroom Attendance Saved',
        `Daily attendance for ${homeroom} officially synchronized.\nPresent: ${presentCount} • Absent: ${absentCount} • Late: ${lateCount}`,
        [
          {
            text: 'Done',
            onPress: () => {
              setStep(1);
              router.replace('/(teacher)/(tabs)/home');
            },
          },
        ]
      );
    } catch (err: unknown) {
      showAppAlert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save homeroom attendance to Supabase.'
      );
    } finally {
      setIsSaving(false);
    }
  };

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
            <Text style={styles.headerTitle}>
              {activeTab === 'ATTENDANCE' && step === 2 ? 'Attendance Verification' : 'Home Class'}
            </Text>
            <Text style={styles.headerSubtitle}>
              {activeTab === 'ATTENDANCE'
                ? `Step ${step} of 2 • ${step === 1 ? `${totalMarked}/${students.length} Marked` : 'Review & Notification'}`
                : `${homeroom || 'Homeroom'} • Faculty Tools`}
            </Text>
          </View>
        </View>

        {hasHomeroom && activeTab === 'ATTENDANCE' && (step === 1 ? (
          <TouchableOpacity
            onPress={() => setStep(2)}
            style={styles.saveBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.saveBtnText}>Review</Text>
            <ArrowRight size={14} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={handleFinalSave}
            disabled={isSaving}
            style={[styles.saveBtn, isSaving && { opacity: 0.75 }]}
            activeOpacity={0.85}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Check size={14} color="#FFFFFF" strokeWidth={3} />
            )}
            <Text style={styles.saveBtnText}>{isSaving ? 'Saving...' : 'Save'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          <RefreshControl
            refreshing={
              facultyBundleQuery.isRefetching ||
              dashboardQuery.isRefetching ||
              homeroomStudentsQuery.isRefetching
            }
            onRefresh={() => {
              void facultyBundleQuery.refetch();
              if (!hasBundleHomeroom) {
                void dashboardQuery.refetch();
                void staffQuery.refetch();
              }
              void homeroomStudentsQuery.refetch();
            }}
          />
        }
      >
        {/* ================= HOMEROOM GUARD ================= */}
        {!hasHomeroom &&
        !facultyBundleQuery.isLoading &&
        !dashboardQuery.isLoading &&
        !staffQuery.isLoading &&
        !homeroomClassQuery.isLoading ? (
          <View style={styles.restrictedCard}>
            <View style={styles.restrictedIconBox}>
              <ShieldCheck size={28} color="#D97706" />
            </View>
            <Text style={styles.restrictedTitle}>Homeroom Faculty Access Only</Text>
            <Text style={styles.restrictedDesc}>
              Daily homeroom attendance is restricted to each class&apos;s designated Homeroom Faculty. No homeroom class is currently assigned to your staff profile in the database.
            </Text>
          </View>
        ) : null}

        {/* ================= HOMEROOM HEADER CARD + MODE SWITCHER ================= */}
        {hasHomeroom && (
          <View style={styles.stepContainer}>
            {/* Consistent Assigned Homeroom Card */}
            <View style={styles.homeroomCard}>
              <View style={styles.homeroomTop}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.homeroomLabel}>Assigned Homeroom</Text>
                  <Text style={styles.homeroomTitle}>{homeroom || 'Not assigned'}</Text>
                  <Text style={styles.homeroomMeta} numberOfLines={1}>
                    {facultyName} • {markingDateLabel}
                  </Text>
                </View>
                <View style={styles.homeroomIconBox}>
                  <GraduationCap size={24} color="#059669" strokeWidth={2} />
                </View>
              </View>

              {/* Quick Metrics */}
              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{students.length}</Text>
                  <Text style={styles.metricLabel}>Total</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={[styles.metricVal, { color: '#059669' }]}>{presentCount}</Text>
                  <Text style={styles.metricLabel}>Present</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={[styles.metricVal, { color: '#EF4444' }]}>{absentCount}</Text>
                  <Text style={styles.metricLabel}>Absent</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={[styles.metricVal, { color: '#D97706' }]}>{lateCount}</Text>
                  <Text style={styles.metricLabel}>Late</Text>
                </View>
              </View>
            </View>

            {/* Homeroom Mode Switcher (Attendance | Class Tools) */}
            <View style={styles.modeTrack}>
              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setActiveTab('ATTENDANCE');
                }}
                style={[styles.modeBtn, activeTab === 'ATTENDANCE' && styles.modeBtnActive]}
              >
                <CheckCircle2
                  size={14}
                  color={activeTab === 'ATTENDANCE' ? '#059669' : '#64748B'}
                />
                <Text
                  style={[
                    styles.modeBtnText,
                    activeTab === 'ATTENDANCE' && styles.modeBtnTextActive,
                  ]}
                >
                  Attendance
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setActiveTab('TOOLS');
                }}
                style={[styles.modeBtn, activeTab === 'TOOLS' && styles.modeBtnActive]}
              >
                <Wrench
                  size={14}
                  color={activeTab === 'TOOLS' ? '#059669' : '#64748B'}
                />
                <Text
                  style={[
                    styles.modeBtnText,
                    activeTab === 'TOOLS' && styles.modeBtnTextActive,
                  ]}
                >
                  Tools
                </Text>
              </Pressable>
            </View>

            {/* Next line: RFID Punch Toggle */}
            {activeTab === 'ATTENDANCE' && step === 1 && (
              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setIsRfidMode((prev) => !prev);
                }}
                style={[
                  styles.rfidToggleBtn,
                  isRfidMode && styles.rfidToggleBtnActive,
                ]}
              >
                <Radio
                  size={15}
                  color={isRfidMode ? '#FFFFFF' : '#059669'}
                  strokeWidth={2.3}
                />
                <Text
                  style={[
                    styles.rfidToggleText,
                    isRfidMode && styles.rfidToggleTextActive,
                  ]}
                >
                  {isRfidMode ? 'RFID Punch: ON (Tap for Manual)' : 'RFID Punch'}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* ================= STEP 1: ROLL CALL OR RFID PUNCH ================= */}
        {hasHomeroom && activeTab === 'ATTENDANCE' && step === 1 && (
          <View style={[styles.stepContainer, { marginTop: 14 }]}>
            {isRfidMode ? (
              <>
                <View style={styles.rfidScannerCard}>
                  <View style={styles.rfidScannerHeader}>
                    <View style={styles.rfidPulseCircle}>
                      {isPunchingCard ? (
                        <ActivityIndicator size="small" color="#059669" />
                      ) : (
                        <Radio size={22} color="#059669" strokeWidth={2.3} />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rfidScannerTitle}>
                        {nfcStatus.supported && nfcStatus.enabled
                          ? 'Ready for Card Tap'
                          : nfcStatus.supported
                            ? 'Turn On Phone NFC'
                            : nfcStatus.reason || 'NFC Not Supported'}
                      </Text>
                      <Text style={styles.rfidScannerSub}>
                        {classRfidPunches.length} punched today
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.rfidLogSection}>
                  <Text style={styles.rfidLogTitle}>
                    Today&apos;s RFID Log ({classRfidPunches.length})
                  </Text>
                  {rfidPunchesQuery.isLoading ? (
                    <SkeletonList count={2} />
                  ) : classRfidPunches.length === 0 ? (
                    <View style={styles.emptyContainer}>
                      <Radio size={28} color="#94A3B8" />
                      <Text style={styles.emptyTitle}>Waiting for Card Tap</Text>
                    </View>
                  ) : (
                    classRfidPunches.map((log) => {
                      const timeStr = new Date(log.punched_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                      });
                      return (
                        <View key={log.id} style={styles.rfidLogRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentRollName}>
                              {log.holder_name || log.card_uid}
                            </Text>
                            <Text style={styles.studentRollMeta}>
                              {log.holder_code || '—'} • {log.card_uid} • {timeStr}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => void handleDeleteRfidPunch(log)}
                            disabled={deletingPunchId === log.id}
                            hitSlop={8}
                            style={styles.rfidDeleteBtn}
                          >
                            {deletingPunchId === log.id ? (
                              <ActivityIndicator size="small" color="#DC2626" />
                            ) : (
                              <Trash2 size={16} color="#DC2626" strokeWidth={2.2} />
                            )}
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </View>
              </>
            ) : (
              <>
                {/* Quick Actions */}
                <View style={styles.quickActionsRow}>
                  <TouchableOpacity
                    onPress={handleMarkAllPresent}
                    style={styles.quickActionPill}
                  >
                    <Sparkles size={13} color="#059669" />
                    <Text style={styles.quickActionPillText}>Mark All Present</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleClearAll}
                    style={[styles.quickActionPill, { borderColor: '#E2E8F0' }]}
                  >
                    <Text style={[styles.quickActionPillText, { color: '#64748B' }]}>Clear All</Text>
                  </TouchableOpacity>
                  <Text style={[styles.sectionMeta, { marginLeft: 'auto' }]}>
                    {filteredStudents.length === students.length
                      ? `${students.length} Candidates`
                      : `${filteredStudents.length} of ${students.length}`}
                  </Text>
                </View>

                {students.length > 0 && (
                  <View style={styles.searchBarWrap}>
                    <Search size={16} color="#94A3B8" />
                    <TextInput
                      value={rosterSearch}
                      onChangeText={setRosterSearch}
                      placeholder="Search by student name, roll no, or code..."
                      placeholderTextColor="#94A3B8"
                      style={styles.searchBarInput}
                    />
                    {rosterSearch.length > 0 && (
                      <Pressable onPress={() => setRosterSearch('')} hitSlop={8}>
                        <X size={15} color="#64748B" />
                      </Pressable>
                    )}
                  </View>
                )}

                {homeroomStudentsQuery.isError && students.length === 0 && (
                  <QueryErrorBanner
                    message={getApiErrorMessage(
                      homeroomStudentsQuery.error,
                      'Unable to load class roster'
                    )}
                    onRetry={() => void homeroomStudentsQuery.refetch()}
                    isRetrying={homeroomStudentsQuery.isRefetching}
                  />
                )}

                {facultyBundleQuery.isLoading ||
                dashboardQuery.isLoading ||
                homeroomStudentsQuery.isLoading ? (
                  <SkeletonList count={4} />
                ) : filteredStudents.length > 0 ? (
                  <FlatList
                    data={filteredStudents}
                    keyExtractor={(item) => item.id}
                    scrollEnabled={false}
                    initialNumToRender={14}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === 'android'}
                    contentContainerStyle={styles.studentsList}
                    renderItem={({ item: st }) => (
                      <RollCallRow
                        id={st.id}
                        fullName={st.full_name}
                        studentCode={st.student_code}
                        rollNumber={st.roll_number}
                        status={effectiveAttendanceRecords[st.id] || 'present'}
                        isRfidLocked={rfidLockedIds.has(st.id)}
                        onToggle={handleToggleAttendance}
                      />
                    )}
                  />
                ) : students.length > 0 ? (
                  <View style={styles.emptyContainer}>
                    <Search size={32} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Matching Students</Text>
                    <Text style={styles.emptyDesc}>
                      No roll-call entries match &quot;{rosterSearch}&quot;.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Users size={38} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Students Assigned</Text>
                    <Text style={styles.emptyDesc}>
                      Your assigned homeroom does not have student records linked yet.
                    </Text>
                  </View>
                )}
              </>
            )}

            <TouchableOpacity
              onPress={() => setStep(2)}
              style={styles.primaryActionButton}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionText}>Proceed to Verification Summary</Text>
              <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}

        {/* ================= STEP 2: VERIFICATION & NOTIFICATION ================= */}
        {hasHomeroom && activeTab === 'ATTENDANCE' && step === 2 && (
          <View style={styles.stepContainer}>
            {/* Live Attendance Metric Hero */}
            <View style={styles.heroAttendanceCard}>
              <View style={styles.heroAttendanceHeader}>
                <View>
                  <Text style={styles.heroAttendanceSub}>DAILY ATTENDANCE RATE</Text>
                  <Text style={styles.heroAttendanceRate}>{attendanceRate}%</Text>
                  <Text style={styles.heroAttendanceMeta}>
                    {presentCount + lateCount} of {students.length} students in attendance
                  </Text>
                </View>
                <View style={styles.heroAttendanceIconBox}>
                  <CheckCircle2 size={30} color="#059669" strokeWidth={2.2} />
                </View>
              </View>

              <View style={styles.heroStatsRow}>
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: '#059669' }]}>{presentCount}</Text>
                  <Text style={styles.heroStatLabel}>Present</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: '#EF4444' }]}>{absentCount}</Text>
                  <Text style={styles.heroStatLabel}>Absent</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: '#D97706' }]}>{lateCount}</Text>
                  <Text style={styles.heroStatLabel}>Late</Text>
                </View>
              </View>
            </View>

            {/* Absentee & Latecomer Action Section */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Absentee & Latecomer Action Log</Text>
              <Text style={[styles.sectionMeta, { color: '#EF4444' }]}>
                {nonPresentStudents.length} Flagged
              </Text>
            </View>

            {nonPresentStudents.length > 0 ? (
              <View style={styles.flaggedList}>
                {nonPresentStudents.map((st) => {
                  const status = effectiveAttendanceRecords[st.id] || 'absent';
                  const isNotified = notifyGuardians[st.id] ?? true;

                  return (
                    <View key={st.id} style={styles.flaggedCard}>
                      <View style={styles.flaggedTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.flaggedName}>{st.full_name}</Text>
                          <Text style={styles.flaggedMeta}>
                            ID: {st.student_code} • Roll {st.roll_number || '—'}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusBadge,
                            status === 'absent' ? styles.statusBadgeAbsent : styles.statusBadgeLate,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              status === 'absent' ? styles.statusTextAbsent : styles.statusTextLate,
                            ]}
                          >
                            {status.toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      {/* Remark Input */}
                      <TextInput
                        style={styles.flaggedInput}
                        placeholder="Reason or notes for guardian record..."
                        placeholderTextColor="#94A3B8"
                        value={absenceRemarks[st.id] ?? ''}
                        onChangeText={(txt) =>
                          setAbsenceRemarks((prev) => ({ ...prev, [st.id]: txt }))
                        }
                      />

                      {/* Guardian Notification Toggle */}
                      <TouchableOpacity
                        onPress={() =>
                          setNotifyGuardians((prev) => ({ ...prev, [st.id]: !isNotified }))
                        }
                        style={styles.notifyToggleRow}
                      >
                        <View
                          style={[
                            styles.notifyCheck,
                            isNotified && styles.notifyCheckActive,
                          ]}
                        >
                          {isNotified && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                        </View>
                        <Bell size={13} color={isNotified ? '#059669' : '#94A3B8'} />
                        <Text
                          style={[
                            styles.notifyToggleText,
                            isNotified && styles.notifyToggleTextActive,
                          ]}
                        >
                          Dispatch attendance alert to parent / guardian
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.perfectAttendanceCard}>
                <CheckCircle2 size={24} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.perfectTitle}>100% Attendance Recorded</Text>
                  <Text style={styles.perfectSubtitle}>
                    All enrolled homeroom candidates are marked present today.
                  </Text>
                </View>
              </View>
            )}

            {/* Bottom Actions */}
            <View style={styles.step2Actions}>
              <TouchableOpacity
                onPress={() => setStep(1)}
                style={styles.stepBackBtn}
              >
                <ArrowLeft size={16} color="#475569" strokeWidth={2.4} />
                <Text style={styles.stepBackBtnText}>Edit Roll Call</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleFinalSave}
                style={styles.stepSaveFinalBtn}
              >
                <Check size={16} color="#FFFFFF" strokeWidth={3} />
                <Text style={styles.stepSaveFinalText}>Confirm & Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ================= HOMEROOM CLASS TOOLS ================= */}
        {hasHomeroom && activeTab === 'TOOLS' && (
          <View style={[styles.stepContainer, { marginTop: 14 }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Homeroom Faculty Toolkit</Text>
              <Text style={styles.sectionMeta}>{homeroom}</Text>
            </View>

            <View style={styles.studentsList}>
              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setIsRegisterOpen(true);
                }}
                style={styles.toolCard}
              >
                <View style={[styles.toolIconBox, { backgroundColor: '#ECFDF5' }]}>
                  <ClipboardList size={19} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toolTitle}>Student Register</Text>
                  <Text style={styles.toolSub}>Monthly roll-call matrix &amp; attendance ledger for {homeroom}</Text>
                </View>
                <ChevronRight size={17} color="#94A3B8" />
              </Pressable>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  router.push('/(teacher)/enter-marks');
                }}
                style={styles.toolCard}
              >
                <View style={[styles.toolIconBox, { backgroundColor: '#ECFDF5' }]}>
                  <Award size={19} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toolTitle}>Enter Homeroom Marks</Text>
                  <Text style={styles.toolSub}>Grade subjects &amp; publish report cards for {homeroom}</Text>
                </View>
                <ChevronRight size={17} color="#94A3B8" />
              </Pressable>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  router.push('/(teacher)/leave');
                }}
                style={styles.toolCard}
              >
                <View style={[styles.toolIconBox, { backgroundColor: '#FEF3C7' }]}>
                  <CalendarX2 size={19} color="#D97706" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toolTitle}>Student Leave Approvals</Text>
                  <Text style={styles.toolSub}>Approve or reject leave requests from {homeroom}</Text>
                </View>
                <ChevronRight size={17} color="#94A3B8" />
              </Pressable>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  router.push('/(teacher)/students');
                }}
                style={styles.toolCard}
              >
                <View style={[styles.toolIconBox, { backgroundColor: '#EFF6FF' }]}>
                  <Users size={19} color="#0066FF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toolTitle}>Student &amp; Parent Directory</Text>
                  <Text style={styles.toolSub}>View parent phone numbers &amp; academic dossiers</Text>
                </View>
                <ChevronRight size={17} color="#94A3B8" />
              </Pressable>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  router.push('/(teacher)/notices');
                }}
                style={styles.toolCard}
              >
                <View style={[styles.toolIconBox, { backgroundColor: '#F3E8FF' }]}>
                  <Megaphone size={19} color="#7C3AED" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toolTitle}>Campus Circulars &amp; Notices</Text>
                  <Text style={styles.toolSub}>Check announcements &amp; faculty broadcasts</Text>
                </View>
                <ChevronRight size={17} color="#94A3B8" />
              </Pressable>
            </View>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>
      </KeyboardAvoidingView>

      <StudentRegisterModal
        visible={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        homeroom={homeroom}
        institutionId={resolvedInstitutionId}
        students={students}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerBackCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  saveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  stepContainer: {
    gap: 14,
  },
  homeroomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 16,
    gap: 14,
  },
  homeroomTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeroomLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  homeroomTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  homeroomMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 3,
  },
  homeroomIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricLabel: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  quickActionPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 42,
  },
  searchBarInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#0F172A',
  },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: '#ECFDF5',
    borderRadius: 14,
    padding: 3,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 11,
  },
  modeBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  modeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  modeBtnTextActive: {
    color: '#059669',
  },
  rfidToggleBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  rfidToggleBtnActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  rfidToggleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#059669',
  },
  rfidToggleTextActive: {
    color: '#FFFFFF',
  },
  rfidLockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rfidLockBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  rfidScannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 14,
    gap: 12,
  },
  rfidScannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rfidPulseCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rfidScannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  rfidScannerSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
    marginTop: 1,
  },
  rfidLogSection: {
    gap: 8,
  },
  rfidLogTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  rfidLogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  rfidDeleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPill: {
    backgroundColor: '#EF4444',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  privacyBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#065F46',
  },
  dmThreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dmThreadRowUnread: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F7FEFC',
  },
  dmAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dmAvatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#059669',
  },
  dmTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dmName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  dmTime: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  dmPreview: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dmPreviewUnread: {
    color: '#0F172A',
    fontWeight: '700',
  },
  dmUnreadDot: {
    backgroundColor: '#059669',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dmUnreadDotText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  toolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  toolIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  toolSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dmModalSafe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  dmModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dmModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  dmModalSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  dmChatContent: {
    padding: 16,
    gap: 10,
    flexGrow: 1,
  },
  dmEmptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 6,
  },
  dmBubbleWrap: {
    maxWidth: '82%',
  },
  dmBubbleWrapMine: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  dmBubbleWrapTheirs: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  dmBubble: {
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  dmBubbleMine: {
    backgroundColor: '#059669',
    borderBottomRightRadius: 4,
  },
  dmBubbleTheirs: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderBottomLeftRadius: 4,
  },
  dmBubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  dmBubbleTextMine: {
    color: '#FFFFFF',
    fontWeight: '500',
  },
  dmBubbleTextTheirs: {
    color: '#0F172A',
    fontWeight: '500',
  },
  dmBubbleTime: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 3,
  },
  dmComposerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  dmComposerInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0F172A',
  },
  dmSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentsList: {
    gap: 8,
  },
  studentRollCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  studentRollName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  studentRollMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  toggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  toggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnPresent: {
    backgroundColor: '#059669',
  },
  toggleBtnAbsent: {
    backgroundColor: '#EF4444',
  },
  toggleBtnLate: {
    backgroundColor: '#D97706',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  toggleBtnTextActive: {
    color: '#FFFFFF',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  primaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 6,
  },
  primaryActionText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  heroAttendanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 16,
  },
  heroAttendanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroAttendanceSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  heroAttendanceRate: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  heroAttendanceMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  heroAttendanceIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  heroStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  heroStatVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroStatLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  flaggedList: {
    gap: 10,
  },
  flaggedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  flaggedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flaggedName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  flaggedMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeAbsent: {
    backgroundColor: '#FEE2E2',
  },
  statusBadgeLate: {
    backgroundColor: '#FEF3C7',
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  statusTextAbsent: {
    color: '#DC2626',
  },
  statusTextLate: {
    color: '#D97706',
  },
  flaggedInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0F172A',
  },
  notifyToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  notifyCheck: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifyCheckActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  notifyToggleText: {
    fontSize: 12,
    color: '#64748B',
  },
  notifyToggleTextActive: {
    color: '#059669',
    fontWeight: '600',
  },
  perfectAttendanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  perfectTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065F46',
  },
  perfectSubtitle: {
    fontSize: 12,
    color: '#047857',
    marginTop: 2,
  },
  step2Actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  stepBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  stepBackBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  stepSaveFinalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
  },
  stepSaveFinalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  restrictedCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    gap: 8,
  },
  restrictedIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  restrictedTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#92400E',
    textAlign: 'center',
  },
  restrictedDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#B45309',
    textAlign: 'center',
    fontWeight: '500',
  },
});

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Modal,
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarX2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import {
  dispatchPushNotification,
  formatNotificationDate,
  formatNotificationLabel,
} from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { getApiErrorMessage } from '@/services/api';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { showSuccessToast } from '@/store/toastStore';
import { haptics } from '@/utils/haptics';
import {
  enqueueOfflineMutation,
  isLikelyNetworkError,
} from '@/utils/offlineQueue';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { AppDialogPortalHost } from '@/components/ui/AppDialog';
import { showAppAlert } from '@/store/dialogStore';
import { countInclusiveDaysYmd, formatLocalDateYmd } from '@/utils/date';

export default function TeacherLeaveScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [leaveTab, setLeaveTab] = useState<'MY_LEAVE' | 'STUDENT_LEAVES'>('MY_LEAVE');
  const [studentSubTab, setStudentSubTab] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [studentSearch, setStudentSearch] = useState('');
  const debouncedStudentSearch = useDebouncedValue(studentSearch, 250);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyStep, setApplyStep] = useState<1 | 2>(1);
  const [selectedApplication, setSelectedApplication] = useState<any>(null);

  const [leaveType, setLeaveType] = useState('casual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [daysCount, setDaysCount] = useState('1');
  const [reason, setReason] = useState('');
  const [dutyHandover, setDutyHandover] = useState('');

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 30,
  });

  const leaveQuery = useQuery({
    queryKey: ['teacher-leave', user?.userId],
    queryFn: () => teacherService.getLeave(user!.userId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 10,
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      !facultyBundleQuery.isLoading &&
      !facultyBundleQuery.data?.teacher,
  });

  const sbTeacherLeavesQuery = useQuery({
    queryKey: ['teacher-sb-leaves', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getTeacherLeaves('', user?.tenantId, user?.userId),
    enabled: Boolean(user?.userId),
  });

  const leaveData = leaveQuery.data;
  const leaveBalance =
    leaveData?.leave_balance ??
    facultyBundleQuery.data?.teacher?.leave_balance ??
    dashboardQuery.data?.teacher?.leave_balance;
  const resolvedInstitutionId =
    facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId || '';
  const teacherFullName =
    facultyBundleQuery.data?.teacher?.full_name ||
    dashboardQuery.data?.teacher?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    'Faculty';
  const teacherCode =
    facultyBundleQuery.data?.teacher?.staff_code ||
    dashboardQuery.data?.teacher?.staff_code ||
    user?.userId ||
    '';

  const homeroomPendingLeaves = useMemo(
    () => facultyBundleQuery.data?.homeroom_pending_leaves ?? [],
    [facultyBundleQuery.data?.homeroom_pending_leaves]
  );

  const homeroomStudentIds = useMemo(() => {
    const bundle = facultyBundleQuery.data;
    const hr = bundle?.homeroom;
    if (!hr?.class_grade) return [];
    const hrGrade = hr.class_grade.trim().toLowerCase();
    const hrSection = (hr.section || '').trim().toLowerCase();
    return (bundle?.roster_students ?? [])
      .filter((s) => {
        const matchGrade = (s.class_grade || '').trim().toLowerCase() === hrGrade;
        const matchSection = !hrSection || (s.section || '').trim().toLowerCase() === hrSection;
        return matchGrade && matchSection;
      })
      .map((s) => s.id)
      .filter(Boolean);
  }, [facultyBundleQuery.data]);

  const hasHomeroom = Boolean(facultyBundleQuery.data?.homeroom) || homeroomPendingLeaves.length > 0;

  const homeroomAllLeavesQuery = useQuery({
    queryKey: ['homeroom-student-leaves', resolvedInstitutionId, homeroomStudentIds.join(',')],
    queryFn: () =>
      supabaseDataService.getHomeroomStudentLeaves(resolvedInstitutionId, homeroomStudentIds),
    enabled: Boolean(resolvedInstitutionId && homeroomStudentIds.length > 0),
  });

  const allStudentLeaves = useMemo(() => {
    const fetched = homeroomAllLeavesQuery.data ?? [];
    if (fetched.length > 0) return fetched;
    return homeroomPendingLeaves;
  }, [homeroomAllLeavesQuery.data, homeroomPendingLeaves]);

  const pendingStudentLeaves = useMemo(
    () =>
      allStudentLeaves.filter(
        (sl) => String(sl.status || 'PENDING').toUpperCase() === 'PENDING'
      ),
    [allStudentLeaves]
  );

  const historyStudentLeaves = useMemo(
    () =>
      allStudentLeaves.filter((sl) => {
        const st = String(sl.status || '').toUpperCase();
        return st === 'APPROVED' || st === 'REJECTED';
      }),
    [allStudentLeaves]
  );

  const visibleStudentLeaves = useMemo(() => {
    const base = studentSubTab === 'PENDING' ? pendingStudentLeaves : historyStudentLeaves;
    const q = debouncedStudentSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (sl) =>
        sl.applicant_name?.toLowerCase().includes(q) ||
        sl.applicant_code?.toLowerCase().includes(q) ||
        sl.reason?.toLowerCase().includes(q) ||
        sl.leave_type?.toLowerCase().includes(q)
    );
  }, [debouncedStudentSearch, historyStudentLeaves, pendingStudentLeaves, studentSubTab]);

  const leaveApplicationsList = useMemo(() => {
    const sbRows =
      (sbTeacherLeavesQuery.data?.length
        ? sbTeacherLeavesQuery.data
        : facultyBundleQuery.data?.leaves) ?? [];
    if (sbRows.length > 0) {
      return sbRows.map((row) => ({
        id: row.id,
        leave_type: row.leave_type,
        start_date: row.start_date,
        end_date: row.end_date,
        days_count: row.days_count,
        reason: row.reason,
        status: row.status,
        applied_at: row.applied_at,
        reviewed_by: row.reviewed_by,
        remarks: row.remarks,
      }));
    }
    return leaveData?.applications ?? [];
  }, [
    facultyBundleQuery.data?.leaves,
    leaveData?.applications,
    sbTeacherLeavesQuery.data,
  ]);

  const computedQuota = useMemo(() => {
    if (leaveData?.quota) return leaveData.quota;
    const approvedDays = (matcher: (t: string) => boolean) =>
      leaveApplicationsList
        .filter(
          (a) =>
            String(a.status || '').toUpperCase() === 'APPROVED' &&
            matcher(String(a.leave_type || '').toLowerCase())
        )
        .reduce((sum, a) => sum + (Number(a.days_count) || 0), 0);

    const casualTaken = approvedDays((t) => t.includes('casual') || t === 'cl');
    const earnedTaken = approvedDays((t) => t.includes('earned') || t === 'el');
    const medicalTaken = approvedDays(
      (t) => t.includes('medical') || t.includes('sick') || t === 'ml'
    );
    const casualBalance = Math.max(0, 12 - casualTaken);
    const earnedBalance = Math.max(0, 15 - earnedTaken);
    const medicalBalance = Math.max(0, 10 - medicalTaken);

    return {
      casual_leave_quota: 12,
      casual_leave_taken: casualTaken,
      casual_leave_balance: casualBalance,
      earned_leave_quota: 15,
      earned_leave_taken: earnedTaken,
      earned_leave_balance: earnedBalance,
      medical_leave_quota: 10,
      medical_leave_taken: medicalTaken,
      medical_leave_balance: medicalBalance,
      total_remaining_days:
        leaveBalance !== undefined
          ? Number(leaveBalance)
          : casualBalance + earnedBalance + medicalBalance,
    };
  }, [leaveApplicationsList, leaveBalance, leaveData?.quota]);

  const teacherApplications = leaveApplicationsList;

  const applyLeaveMutation = useMutation({
    mutationFn: async (payload: {
      staff_id: string;
      leave_type: string;
      start_date: string;
      end_date: string;
      days_count: number;
      reason: string;
    }) => {
      if (resolvedInstitutionId) {
        const sbPayload = {
          institution_id: resolvedInstitutionId,
          applicant_id: user?.userId,
          applicant_code: teacherCode,
          applicant_name: teacherFullName,
          leave_type: payload.leave_type,
          start_date: payload.start_date,
          end_date: payload.end_date,
          days_count: payload.days_count,
          reason: payload.reason,
        };
        try {
          await supabaseDataService.applyTeacherLeave(sbPayload);
          return { queuedOffline: false };
        } catch (err) {
          if (isLikelyNetworkError(err)) {
            await enqueueOfflineMutation({
              type: 'APPLY_TEACHER_LEAVE',
              payload: sbPayload,
            });
            return { queuedOffline: true };
          }
          throw err;
        }
      }
      await teacherService.applyLeave(payload);
      return { queuedOffline: false };
    },
    onSuccess: (res) => {
      showSuccessToast(
        res?.queuedOffline
          ? 'Leave application saved offline — will sync when online'
          : 'Leave application submitted to administration'
      );
      setIsApplyModalOpen(false);
      setApplyStep(1);
      setReason('');
      setStartDate('');
      setEndDate('');
      setDutyHandover('');
      if (!res?.queuedOffline) {
        void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-sb-leaves'] });
        void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      }
    },
    onError: (err: unknown) => {
      showAppAlert(
        'Submission Error',
        err instanceof Error ? err.message : 'Unable to submit leave request.'
      );
    },
  });

  const revokeOwnLeaveMutation = useMutation({
    mutationFn: (leaveId: string) =>
      supabaseDataService.revokeLeaveApplication({
        leaveId,
        institutionId: user?.tenantId,
        applicantId: user?.userId,
      }),
    onSuccess: (deleted) => {
      if (!deleted) {
        showAppAlert(
          'Cannot Revoke',
          'This leave request was already reviewed or could not be removed.'
        );
        return;
      }
      void haptics.success();
      showSuccessToast('Leave request revoked');
      setSelectedApplication(null);
      void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-sb-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert(
        'Revoke Failed',
        err instanceof Error ? err.message : 'Unable to revoke leave request right now.'
      );
    },
  });

  const confirmRevokeOwnLeave = (leaveId: string) => {
    void haptics.selection();
    showAppAlert(
      'Revoke Leave Request?',
      'This pending leave application will be permanently deleted.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: () => revokeOwnLeaveMutation.mutate(leaveId),
        },
      ]
    );
  };

  const [reviewRemarksMap, setReviewRemarksMap] = useState<Record<string, string>>({});

  const reviewStudentLeaveMutation = useMutation({
    mutationFn: (params: {
      leaveId: string;
      status: 'APPROVED' | 'REJECTED';
      remarks?: string;
    }) =>
      supabaseDataService.reviewLeaveApplication({
        leaveId: params.leaveId,
        institutionId: user?.tenantId,
        status: params.status,
        reviewedBy: teacherFullName,
        remarks: params.remarks,
      }),
    onSuccess: (updatedLeave, variables) => {
      setReviewRemarksMap((prev) => {
        const next = { ...prev };
        delete next[variables.leaveId];
        return next;
      });
      showSuccessToast(
        `Student leave ${variables.status.toLowerCase()}`
      );
      if (updatedLeave?.applicant_id) {
        const isApproved = variables.status === 'APPROVED';
        const startFmt = formatNotificationDate(updatedLeave.start_date);
        const endFmt = formatNotificationDate(updatedLeave.end_date);
        const dateRange = startFmt && endFmt && startFmt !== endFmt ? `${startFmt} – ${endFmt}` : startFmt || endFmt;
        const leaveLabel = formatNotificationLabel(updatedLeave.leave_type, 'Leave');
        void dispatchPushNotification({
          institutionId: user?.tenantId,
          targetRoles: ['STUDENT'],
          targetUserIds: [updatedLeave.applicant_id],
          title: isApproved ? 'Leave Approved' : 'Leave Rejected',
          body: `Your ${leaveLabel} leave (${dateRange}) was ${variables.status.toLowerCase()}.`,
          category: 'circular',
          route: '/(student)/leave',
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['student-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['homeroom-student-leaves'] });
    },
    onError: (err: unknown) => {
      showAppAlert(
        'Action Failed',
        err instanceof Error ? err.message : 'Could not update leave status.'
      );
    },
  });

  const handleBack = useCallback(() => {
    if (selectedApplication) {
      setSelectedApplication(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, selectedApplication]);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedApplication) {
        setSelectedApplication(null);
        return true;
      }
      if (isApplyModalOpen) {
        if (applyStep === 2) {
          setApplyStep(1);
          return true;
        }
        setIsApplyModalOpen(false);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [applyStep, handleBack, isApplyModalOpen, selectedApplication]);

  const validateLeaveDates = () => {
    if (!startDate.trim() || !endDate.trim()) {
      showAppAlert('Required Fields', 'Please specify both start and end dates.');
      return false;
    }
    const sDate = new Date(`${startDate.trim()}T00:00:00`);
    const eDate = new Date(`${endDate.trim()}T00:00:00`);
    if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
      showAppAlert('Invalid Dates', 'Please select valid start and end dates.');
      return false;
    }
    if (eDate < sDate) {
      showAppAlert('Invalid Date Range', 'End date cannot be earlier than start date.');
      return false;
    }
    return true;
  };

  const handleApply = () => {
    if (!validateLeaveDates()) return;
    if (!reason.trim()) {
      showAppAlert('Reason Required', 'Please enter a clear reason for your leave request.');
      return;
    }
    const baseReason = reason.trim();
    const fullReason = dutyHandover.trim()
      ? `${baseReason} (Handover: ${dutyHandover.trim()})`
      : baseReason;
    applyLeaveMutation.mutate({
      staff_id: user?.userId || '',
      leave_type: leaveType,
      start_date: startDate.trim(),
      end_date: endDate.trim(),
      days_count: Number(daysCount) || 1,
      reason: fullReason,
    });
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
            <Text style={styles.headerTitle}>Leave Portal</Text>
            <Text style={styles.headerSubtitle}>
              {facultyBundleQuery.data?.homeroom?.class_label
                ? `${facultyBundleQuery.data.homeroom.class_label} • Faculty & Student Leaves`
                : 'Admin Requests & Student Approvals'}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            void haptics.selection();
            setIsApplyModalOpen(true);
          }}
          style={styles.headerActionBtn}
        >
          <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.headerActionBtnText}>Apply</Text>
        </Pressable>
      </View>

      {/* Primary Containerized Toggle: My Leave (Admin) | Student Leaves */}
      <View style={styles.primaryTabContainer}>
        <Pressable
          onPress={() => {
            void haptics.selection();
            setLeaveTab('MY_LEAVE');
          }}
          style={[styles.primaryTabBtn, leaveTab === 'MY_LEAVE' && styles.primaryTabBtnActive]}
        >
          <CalendarCheck
            size={15}
            color={leaveTab === 'MY_LEAVE' ? '#059669' : '#64748B'}
          />
          <Text
            style={[
              styles.primaryTabText,
              leaveTab === 'MY_LEAVE' && styles.primaryTabTextActive,
            ]}
          >
            My Leave (Admin)
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void haptics.selection();
            setLeaveTab('STUDENT_LEAVES');
          }}
          style={[
            styles.primaryTabBtn,
            leaveTab === 'STUDENT_LEAVES' && styles.primaryTabBtnActive,
          ]}
        >
          <Users
            size={15}
            color={leaveTab === 'STUDENT_LEAVES' ? '#059669' : '#64748B'}
          />
          <Text
            style={[
              styles.primaryTabText,
              leaveTab === 'STUDENT_LEAVES' && styles.primaryTabTextActive,
            ]}
          >
            Student Leaves
          </Text>
          {pendingStudentLeaves.length > 0 && (
            <View style={styles.primaryTabBadge}>
              <Text style={styles.primaryTabBadgeText}>{pendingStudentLeaves.length}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              leaveQuery.isRefetching ||
              facultyBundleQuery.isRefetching ||
              sbTeacherLeavesQuery.isRefetching ||
              homeroomAllLeavesQuery.isRefetching
            }
            onRefresh={() => {
              void leaveQuery.refetch();
              void facultyBundleQuery.refetch();
              void sbTeacherLeavesQuery.refetch();
              void homeroomAllLeavesQuery.refetch();
            }}
          />
        }
      >
        {sbTeacherLeavesQuery.isError &&
          facultyBundleQuery.isError &&
          teacherApplications.length === 0 && (
          <QueryErrorBanner
            message={getApiErrorMessage(
              sbTeacherLeavesQuery.error || facultyBundleQuery.error,
              'Unable to load leave requests'
            )}
            onRetry={() => {
              void sbTeacherLeavesQuery.refetch();
              void facultyBundleQuery.refetch();
              if (leaveQuery.isEnabled) {
                void leaveQuery.refetch();
              }
            }}
            isRetrying={sbTeacherLeavesQuery.isRefetching || facultyBundleQuery.isRefetching}
          />
        )}

        {leaveTab === 'MY_LEAVE' ? (
          <>
            {/* Leave Balance Overview Hero */}
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View>
                  <Text style={styles.heroLabel}>Total Remaining Balance</Text>
                  <Text style={styles.heroValue}>
                    {`${computedQuota.total_remaining_days} Days`}
                  </Text>
                </View>
                <View style={styles.heroIconCircle}>
                  <CalendarCheck size={28} color="#059669" strokeWidth={2} />
                </View>
              </View>
            </View>

            {/* Quota Allocations */}
            <Text style={styles.sectionTitle}>Official Quota Allocation</Text>
            <View style={styles.quotaGrid}>
              <View style={styles.quotaCard}>
                <Text style={styles.quotaType}>Casual (CL)</Text>
                <Text style={styles.quotaCount}>
                  {`${computedQuota.casual_leave_balance} / ${computedQuota.casual_leave_quota}`}
                </Text>
                <Text style={styles.quotaSub}>Days remaining</Text>
              </View>

              <View style={styles.quotaCard}>
                <Text style={styles.quotaType}>Earned (EL)</Text>
                <Text style={styles.quotaCount}>
                  {`${computedQuota.earned_leave_balance} / ${computedQuota.earned_leave_quota}`}
                </Text>
                <Text style={styles.quotaSub}>Days remaining</Text>
              </View>

              <View style={styles.quotaCard}>
                <Text style={styles.quotaType}>Medical (ML)</Text>
                <Text style={styles.quotaCount}>
                  {`${computedQuota.medical_leave_balance} / ${computedQuota.medical_leave_quota}`}
                </Text>
                <Text style={styles.quotaSub}>Days remaining</Text>
              </View>
            </View>

            {/* Apply to Admin Shortcut */}
            <Pressable
              onPress={() => {
                void haptics.selection();
                setIsApplyModalOpen(true);
              }}
              style={styles.applyBannerBtn}
            >
              <View style={styles.applyBannerIcon}>
                <Send size={16} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.applyBannerTitle}>Request Leave from Institution Admin</Text>
                <Text style={styles.applyBannerSub}>
                  Submit Casual, Earned, or Medical leave for admin approval
                </Text>
              </View>
              <ChevronRight size={18} color="#059669" />
            </Pressable>

            {/* Recent Applications */}
            <Text style={styles.sectionTitle}>My Leave History ({teacherApplications.length})</Text>
            {leaveQuery.isLoading && sbTeacherLeavesQuery.isLoading ? (
              <SkeletonList count={3} />
            ) : teacherApplications.length > 0 ? (
              <FlatList
                data={teacherApplications}
                keyExtractor={(app, idx) => app.id || `leave-${idx}`}
                scrollEnabled={false}
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews={Platform.OS === 'android'}
                contentContainerStyle={styles.appsList}
                renderItem={({ item: app }) => {
                  const normalizedStatus = String(app.status || 'PENDING').toUpperCase();
                  const isApproved = normalizedStatus === 'APPROVED';
                  const isRejected = normalizedStatus === 'REJECTED';
                  return (
                    <TouchableOpacity
                      style={styles.appCard}
                      activeOpacity={0.75}
                      onPress={() => setSelectedApplication(app)}
                    >
                      <View style={styles.appCardTop}>
                        <View style={styles.appBadge}>
                          <Text style={styles.appBadgeText}>
                            {String(app.leave_type || 'LEAVE').toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View
                            style={[
                              styles.statusPill,
                              isApproved
                                ? styles.statusApproved
                                : isRejected
                                  ? styles.statusRejected
                                  : styles.statusPending,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                isApproved
                                  ? styles.statusTextApproved
                                  : isRejected
                                    ? styles.statusTextRejected
                                    : styles.statusTextPending,
                              ]}
                            >
                              {app.status}
                            </Text>
                          </View>
                          <ChevronRight size={14} color="#94A3B8" />
                        </View>
                      </View>
                      <Text style={styles.appDates}>
                        {app.start_date} to {app.end_date} • {app.days_count} day
                        {app.days_count === 1 ? '' : 's'}
                      </Text>
                      {Boolean(app.reason) && (
                        <Text style={styles.appReason} numberOfLines={2}>
                          {app.reason}
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            ) : (
              <View style={styles.emptyCardBox}>
                <CalendarX2 size={32} color="#94A3B8" />
                <Text style={styles.emptyCardTitle}>No Leave Applications</Text>
                <Text style={styles.emptyCardText}>
                  You have not submitted any leave requests yet. Tap &quot;Apply&quot; at the top to submit one.
                </Text>
              </View>
            )}
          </>
        ) : (
          /* ================= TAB 2: CONTAINERIZED STUDENT LEAVES ================= */
          <View style={styles.studentLeavesContainer}>
            {!hasHomeroom ? (
              <View style={styles.emptyCardBox}>
                <Users size={34} color="#94A3B8" />
                <Text style={styles.emptyCardTitle}>Homeroom Faculty Access</Text>
                <Text style={styles.emptyCardText}>
                  Student leave approvals and history are linked to your assigned homeroom class.
                </Text>
              </View>
            ) : (
              <>
                {/* Sub-Containerized Toggle: Pending vs History */}
                <View style={styles.studentSubToggleRow}>
                  <Pressable
                    onPress={() => {
                      void haptics.selection();
                      setStudentSubTab('PENDING');
                    }}
                    style={[
                      styles.studentSubTabBtn,
                      studentSubTab === 'PENDING' && styles.studentSubTabBtnActive,
                    ]}
                  >
                    <Clock
                      size={14}
                      color={studentSubTab === 'PENDING' ? '#059669' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.studentSubTabText,
                        studentSubTab === 'PENDING' && styles.studentSubTabTextActive,
                      ]}
                    >
                      Pending ({pendingStudentLeaves.length})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      void haptics.selection();
                      setStudentSubTab('HISTORY');
                    }}
                    style={[
                      styles.studentSubTabBtn,
                      studentSubTab === 'HISTORY' && styles.studentSubTabBtnActive,
                    ]}
                  >
                    <CheckCircle2
                      size={14}
                      color={studentSubTab === 'HISTORY' ? '#059669' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.studentSubTabText,
                        studentSubTab === 'HISTORY' && styles.studentSubTabTextActive,
                      ]}
                    >
                      History ({historyStudentLeaves.length})
                    </Text>
                  </Pressable>
                </View>

                {/* Search Bar */}
                <View style={styles.searchBarWrap}>
                  <Search size={15} color="#94A3B8" />
                  <TextInput
                    value={studentSearch}
                    onChangeText={setStudentSearch}
                    placeholder="Search student name, code, or reason..."
                    placeholderTextColor="#94A3B8"
                    style={styles.searchBarInput}
                  />
                  {studentSearch.length > 0 && (
                    <Pressable onPress={() => setStudentSearch('')} hitSlop={8}>
                      <X size={15} color="#64748B" />
                    </Pressable>
                  )}
                </View>

                {homeroomAllLeavesQuery.isLoading && facultyBundleQuery.isLoading ? (
                  <SkeletonList count={3} />
                ) : visibleStudentLeaves.length > 0 ? (
                  <FlatList
                    data={visibleStudentLeaves}
                    keyExtractor={(sl) => sl.id}
                    scrollEnabled={false}
                    initialNumToRender={10}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === 'android'}
                    contentContainerStyle={styles.appsList}
                    renderItem={({ item: sl }) => {
                      const normalized = String(sl.status || 'PENDING').toUpperCase();
                      const isPending = normalized === 'PENDING';
                      const isApproved = normalized === 'APPROVED';
                      return (
                        <View style={styles.approvalCard}>
                          <View style={styles.approvalHeaderRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.approvalStudentName}>
                                {sl.applicant_name || 'Student'}
                              </Text>
                              <Text style={styles.approvalMeta}>
                                {sl.applicant_code || '—'} • {sl.leave_type}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View style={styles.appBadge}>
                                <Text style={styles.appBadgeText}>
                                  {sl.days_count} Day{sl.days_count === 1 ? '' : 's'}
                                </Text>
                              </View>
                              {!isPending && (
                                <View
                                  style={[
                                    styles.statusPill,
                                    isApproved ? styles.statusApproved : styles.statusRejected,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.statusPillText,
                                      isApproved
                                        ? styles.statusTextApproved
                                        : styles.statusTextRejected,
                                    ]}
                                  >
                                    {normalized}
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>

                          <Text style={styles.appDates}>
                            {sl.start_date} to {sl.end_date}
                          </Text>
                          {Boolean(sl.reason) && (
                            <Text style={styles.appReason} numberOfLines={3}>
                              {sl.reason}
                            </Text>
                          )}
                          {!isPending && Boolean(sl.reviewed_by) && (
                            <Text style={styles.reviewedByText}>
                              Reviewed by {sl.reviewed_by}
                            </Text>
                          )}

                          {isPending && (
                            <View style={{ gap: 8, marginTop: 6 }}>
                              <TextInput
                                value={reviewRemarksMap[sl.id] ?? ''}
                                onChangeText={(val) =>
                                  setReviewRemarksMap((prev) => ({
                                    ...prev,
                                    [sl.id]: val,
                                  }))
                                }
                                placeholder="Optional review note for student..."
                                placeholderTextColor="#94A3B8"
                                style={{
                                  borderWidth: 1,
                                  borderColor: '#E2E8F0',
                                  borderRadius: 10,
                                  paddingHorizontal: 12,
                                  paddingVertical: 8,
                                  fontSize: 13,
                                  color: '#0F172A',
                                  backgroundColor: '#F8FAFC',
                                }}
                              />
                              <View style={styles.approvalActionsRow}>
                                <Pressable
                                  disabled={reviewStudentLeaveMutation.isPending}
                                  onPress={() =>
                                    reviewStudentLeaveMutation.mutate({
                                      leaveId: sl.id,
                                      status: 'REJECTED',
                                      remarks: reviewRemarksMap[sl.id]?.trim() || undefined,
                                    })
                                  }
                                  style={styles.rejectBtn}
                                >
                                  <XCircle size={14} color="#DC2626" />
                                  <Text style={styles.rejectBtnText}>Reject</Text>
                                </Pressable>
                                <Pressable
                                  disabled={reviewStudentLeaveMutation.isPending}
                                  onPress={() =>
                                    reviewStudentLeaveMutation.mutate({
                                      leaveId: sl.id,
                                      status: 'APPROVED',
                                      remarks: reviewRemarksMap[sl.id]?.trim() || undefined,
                                    })
                                  }
                                  style={styles.approveBtn}
                                >
                                  <CheckCircle2 size={14} color="#FFFFFF" />
                                  <Text style={styles.approveBtnText}>Approve</Text>
                                </Pressable>
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    }}
                  />
                ) : (
                  <View style={styles.emptyCardBox}>
                    <CheckCircle2 size={32} color="#059669" />
                    <Text style={styles.emptyCardTitle}>
                      {studentSubTab === 'PENDING'
                        ? 'All Caught Up'
                        : 'No Student Leave History'}
                    </Text>
                    <Text style={styles.emptyCardText}>
                      {studentSubTab === 'PENDING'
                        ? 'No pending student leave requests for your homeroom.'
                        : 'Approved and rejected student leave requests will appear here.'}
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* 2-Step Apply Leave Modal */}
      {isApplyModalOpen && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsApplyModalOpen(false);
          setApplyStep(1);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Apply for Leave</Text>
                <Text style={styles.modalSubtitle}>
                  Step {applyStep} of 2: {applyStep === 1 ? 'Leave Schedule' : 'Reason & Confirm'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setIsApplyModalOpen(false);
                  setApplyStep(1);
                }}
              >
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              style={{ maxHeight: 460 }}
            >
            {applyStep === 1 ? (
              <View style={styles.modalForm}>
                <View style={styles.formSection}>
                  <Text style={styles.inputLabel}>Leave Classification</Text>
                  <View style={styles.leaveTypeToggleRow}>
                    {([
                      { key: 'casual', label: 'Casual' },
                      { key: 'earned', label: 'Earned' },
                      { key: 'medical', label: 'Medical' },
                    ] as const).map((item) => (
                      <Pressable
                        key={item.key}
                        onPress={() => setLeaveType(item.key)}
                        style={[
                          styles.leaveTypeBtn,
                          leaveType === item.key && styles.leaveTypeBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.leaveTypeBtnText,
                            leaveType === item.key && styles.leaveTypeBtnTextActive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.formSection}>
                  <Text style={styles.inputLabel}>Quick Duration</Text>
                  <View style={styles.presetChipsRow}>
                    {[
                      { label: 'Today', offset: 0, len: 1 },
                      { label: 'Tomorrow', offset: 1, len: 1 },
                      { label: '2 Days', offset: 0, len: 2 },
                      { label: '3 Days', offset: 0, len: 3 },
                    ].map((preset) => (
                      <Pressable
                        key={preset.label}
                        onPress={() => {
                          const s = new Date();
                          s.setDate(s.getDate() + preset.offset);
                          const e = new Date(s);
                          e.setDate(e.getDate() + preset.len - 1);
                          setStartDate(formatLocalDateYmd(s));
                          setEndDate(formatLocalDateYmd(e));
                          setDaysCount(String(preset.len));
                        }}
                        style={styles.presetChipBtn}
                      >
                        <Text style={styles.presetChipText}>{preset.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.dateSplitRow}>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      label="Start Date"
                      value={startDate}
                      onChange={(nextStart) => {
                        setStartDate(nextStart);
                        const computed = countInclusiveDaysYmd(nextStart, endDate);
                        if (computed !== null) {
                          setDaysCount(String(computed));
                        }
                      }}
                      accentColor="#059669"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      label="End Date"
                      value={endDate}
                      onChange={(nextEnd) => {
                        setEndDate(nextEnd);
                        const computed = countInclusiveDaysYmd(startDate, nextEnd);
                        if (computed !== null) {
                          setDaysCount(String(computed));
                        }
                      }}
                      accentColor="#059669"
                    />
                  </View>
                </View>

                <View style={styles.formSection}>
                  <Text style={styles.inputLabel}>Total Leave Days</Text>
                  <TextInput
                    style={styles.textInput}
                    keyboardType="numeric"
                    placeholder="1"
                    placeholderTextColor="#94A3B8"
                    value={daysCount}
                    onChangeText={setDaysCount}
                  />
                </View>

                <Pressable
                  onPress={() => {
                    if (!validateLeaveDates()) return;
                    setApplyStep(2);
                  }}
                  style={styles.modalNextBtn}
                >
                  <Text style={styles.modalNextBtnText}>Next: Reason &amp; Review</Text>
                  <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.4} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Reason for Leave *</Text>
                <TextInput
                  style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                  placeholder="Reason for requesting institutional leave..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  value={reason}
                  onChangeText={setReason}
                />

                <Text style={styles.inputLabel}>Duty Handover / Coverage Notes</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Handover notes for substitute faculty"
                  placeholderTextColor="#94A3B8"
                  value={dutyHandover}
                  onChangeText={setDutyHandover}
                />

                <View style={styles.reviewCard}>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Category:</Text>
                    <Text style={styles.reviewVal}>{leaveType.toUpperCase()} LEAVE</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Duration:</Text>
                    <Text style={styles.reviewVal}>{startDate} to {endDate} ({daysCount}d)</Text>
                  </View>
                </View>

                <View style={styles.step2Actions}>
                  <Pressable
                    onPress={() => setApplyStep(1)}
                    style={styles.stepBackBtn}
                  >
                    <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                    <Text style={styles.stepBackBtnText}>Back</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleApply}
                    disabled={applyLeaveMutation.isPending}
                    style={styles.stepSubmitBtn}
                  >
                    {applyLeaveMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Send size={15} color="#FFFFFF" strokeWidth={2.2} />
                        <Text style={styles.stepSubmitBtnText}>Submit Request</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
        <AppDialogPortalHost />
      </Modal>
      )}

      {/* Leave Application Detail & Status Timeline Modal */}
      {Boolean(selectedApplication) && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedApplication(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedApplication(null)}
          />
          <View style={[styles.modalSheetContainer, { paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
            <View style={styles.modalHandle} />

            <View style={styles.dossierHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>
                  {selectedApplication?.leave_type?.toUpperCase()} Leave Application
                </Text>
                <Text style={styles.dossierSubtitle}>
                  Institutional Staff Ref: {teacherCode || user?.userId || '—'}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedApplication(null)}
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Metrics */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>DAYS</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedApplication?.days_count ?? 1}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>START</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedApplication?.start_date || '—'}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>END</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedApplication?.end_date || '—'}
                  </Text>
                </View>
              </View>

              {/* Stated Reason */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Stated Reason</Text>
                <Text style={styles.dossierBodyText}>
                  {selectedApplication?.reason || 'Leave requested for personal/family commitments.'}
                </Text>
              </View>

              {/* Administrative Timeline */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Approval Workflow Stages</Text>

                <View style={styles.timelineRow}>
                  <View style={styles.timelineNodeActive}>
                    <CheckCircle2 size={14} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.timelineTitle}>1. Request Submitted</Text>
                    <Text style={styles.timelineMeta}>Logged into faculty attendance registry</Text>
                  </View>
                </View>

                <View style={styles.timelineRow}>
                  <View style={styles.timelineNodeActive}>
                    <CheckCircle2 size={14} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.timelineTitle}>2. Academic Quota Verification</Text>
                    <Text style={styles.timelineMeta}>Eligible within institutional quota</Text>
                  </View>
                </View>

                <View style={[styles.timelineRow, { borderBottomWidth: 0 }]}>
                  {(() => {
                    const normalizedStatus = (selectedApplication?.status || 'PENDING').toUpperCase();
                    return (
                      <>
                        <View
                          style={[
                            styles.timelineNodeActive,
                            normalizedStatus === 'PENDING' && { backgroundColor: '#FEF3C7' },
                            normalizedStatus === 'REJECTED' && { backgroundColor: '#FEE2E2' },
                          ]}
                        >
                          <Clock
                            size={14}
                            color={
                              normalizedStatus === 'APPROVED'
                                ? '#059669'
                                : normalizedStatus === 'REJECTED'
                                  ? '#DC2626'
                                  : '#D97706'
                            }
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.timelineTitle}>
                            3. Principal Approval: {normalizedStatus}
                          </Text>
                          <Text style={styles.timelineMeta}>Final administrative sign-off</Text>
                        </View>
                      </>
                    );
                  })()}
                </View>
              </View>
            </ScrollView>

            {String(selectedApplication?.status || 'PENDING').toUpperCase() === 'PENDING' &&
              selectedApplication?.id && (
                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={revokeOwnLeaveMutation.isPending}
                  onPress={() => confirmRevokeOwnLeave(selectedApplication.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    marginBottom: 10,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: '#FEF2F2',
                    borderWidth: 1,
                    borderColor: '#FECACA',
                  }}
                >
                  {revokeOwnLeaveMutation.isPending ? (
                    <ActivityIndicator size="small" color="#DC2626" />
                  ) : (
                    <Trash2 size={15} color="#DC2626" strokeWidth={2.2} />
                  )}
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#DC2626' }}>
                    {revokeOwnLeaveMutation.isPending
                      ? 'Revoking...'
                      : 'Revoke Leave Request'}
                  </Text>
                </TouchableOpacity>
              )}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setSelectedApplication(null)}
              style={styles.dossierPrimaryBtn}
            >
              <Text style={styles.dossierPrimaryBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
        <AppDialogPortalHost />
      </Modal>
      )}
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
  primaryTabContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 14,
    padding: 3,
    gap: 4,
  },
  primaryTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
  },
  primaryTabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  primaryTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  primaryTabTextActive: {
    color: '#059669',
  },
  primaryTabBadge: {
    backgroundColor: '#059669',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTabBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  applyBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  applyBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065F46',
  },
  applyBannerSub: {
    fontSize: 11.5,
    color: '#047857',
    marginTop: 2,
  },
  studentLeavesContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  studentSubToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  studentSubTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  studentSubTabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  studentSubTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  studentSubTabTextActive: {
    color: '#059669',
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 40,
  },
  searchBarInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  reviewedByText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 4,
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  headerActionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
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
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  heroValue: {
    fontSize: 28,
    fontWeight: '800',
    color: '#059669',
    marginTop: 4,
  },
  heroIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  quotaGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quotaCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
  },
  quotaType: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  quotaCount: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 6,
  },
  quotaSub: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  appsList: {
    gap: 10,
  },
  appCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    gap: 6,
  },
  appCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  appBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  appBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusPending: {
    backgroundColor: '#FEF3C7',
  },
  statusApproved: {
    backgroundColor: '#ECFDF5',
  },
  statusRejected: {
    backgroundColor: '#FEE2E2',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTextPending: {
    color: '#D97706',
  },
  statusTextApproved: {
    color: '#059669',
  },
  statusTextRejected: {
    color: '#DC2626',
  },
  appDates: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  appReason: {
    fontSize: 12,
    color: '#64748B',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalForm: {
    gap: 14,
  },
  formSection: {
    gap: 6,
  },
  presetChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  dateSplitRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  leaveTypeToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  leaveTypeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  leaveTypeBtnActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  leaveTypeBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  leaveTypeBtnTextActive: {
    color: '#FFFFFF',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 6,
  },
  modalSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 6,
  },
  modalNextBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reviewCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 4,
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  reviewLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  reviewVal: {
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '700',
  },
  step2Actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  stepBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepBackBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  stepSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
  },
  stepSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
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
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dossierCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierScroll: {
    marginTop: 16,
    marginBottom: 12,
  },
  dossierMetricsCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  dossierMetricItem: {
    alignItems: 'center',
    flex: 1,
  },
  dossierMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  dossierMetricVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  dossierSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  dossierSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  dossierBodyText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 20,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  timelineNodeActive: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  timelineMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  dossierPrimaryBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  dossierPrimaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  approvalsSection: {
    gap: 10,
    marginBottom: 8,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pendingCountBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pendingCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  approvalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  approvalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  approvalStudentName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  approvalMeta: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 1,
  },
  approvalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  approveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#059669',
  },
  approveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  compactEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  compactEmptyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065F46',
    flex: 1,
  },
});

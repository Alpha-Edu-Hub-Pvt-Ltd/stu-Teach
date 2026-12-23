import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  DoorOpen,
  PlusCircle,
  RotateCcw,
  Send,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import {
  dispatchPushNotification,
  formatNotificationDate,
  formatNotificationLabel,
} from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showSuccessToast } from '@/store/toastStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useBrandTheme } from '@/components/ui/BrandTheme';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { haptics } from '@/utils/haptics';
import {
  enqueueOfflineMutation,
  isLikelyNetworkError,
} from '@/utils/offlineQueue';
import { showAppAlert } from '@/store/dialogStore';
import { formatLocalDateYmd } from '@/utils/date';

const LEAVE_TYPES = ['Medical Leave', 'Family Function', 'Personal Leave', 'Sports & Events'] as const;

export default function StudentLeaveScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 30,
  });

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId) && !studentBundleQuery.data?.student,
  });

  const studentProfile = studentBundleQuery.data?.student ?? profileQuery.data;
  const resolvedStudentId =
    studentProfile?.id ||
    (user?.userId && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(user.userId)
      ? user.userId
      : undefined);
  const studentCode =
    studentProfile?.student_code ||
    (user?.userId && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(user.userId) ? user.userId : null) ||
    '';
  const studentName =
    studentProfile?.full_name ||
    (user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '') ||
    'Student';

  const [showApplyForm, setShowApplyForm] = useState(false);
  const [selectedType, setSelectedType] = useState<(typeof LEAVE_TYPES)[number]>('Medical Leave');
  const [startDate, setStartDate] = useState(() => formatLocalDateYmd());
  const [endDate, setEndDate] = useState(() => formatLocalDateYmd());
  const [reason, setReason] = useState('');

  const resolvedInstitutionId =
    studentProfile?.institution_id || user?.tenantId || '';

  const leavesQuery = useQuery({
    queryKey: ['student-leaves', studentCode, resolvedInstitutionId, resolvedStudentId],
    queryFn: () =>
      supabaseDataService.getStudentLeaves(
        studentCode,
        resolvedInstitutionId,
        resolvedStudentId
      ),
    enabled: Boolean(studentCode || resolvedStudentId),
  });

  const { data: leaves = [], isLoading, isRefetching, refetch } = leavesQuery;

  const applyMutation = useMutation({
    mutationFn: async (payload: {
      applicant_code: string;
      applicant_name: string;
      leave_type: string;
      start_date: string;
      end_date: string;
      days_count: number;
      reason: string;
    }) => {
      const sbPayload = {
        ...payload,
        institution_id: resolvedInstitutionId || undefined,
        applicant_id: resolvedStudentId,
      };
      try {
        await supabaseDataService.applyStudentLeave(sbPayload);
        return { queuedOffline: false };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineMutation({
            type: 'APPLY_STUDENT_LEAVE',
            payload: sbPayload,
          });
          return { queuedOffline: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      void haptics.success();
      setReason('');
      setShowApplyForm(false);
      if (res?.queuedOffline) {
        showSuccessToast('Leave request saved offline — will sync when online');
        return;
      }
      const homeroomTeacherId = studentBundleQuery.data?.homeroom?.homeroom_teacher_id;
      if (homeroomTeacherId) {
        const startFmt = formatNotificationDate(startDate);
        const endFmt = formatNotificationDate(endDate);
        const dateRange = startFmt && endFmt && startFmt !== endFmt ? `${startFmt} – ${endFmt}` : startFmt || endFmt;
        const leaveLabel = formatNotificationLabel(selectedType, 'Leave');
        void dispatchPushNotification({
          institutionId: resolvedInstitutionId,
          targetRoles: ['TEACHER'],
          targetUserIds: [homeroomTeacherId],
          title: 'Student Leave Request',
          body: `${studentName} requested ${leaveLabel} leave (${dateRange}).`,
          category: 'circular',
          route: '/(teacher)/leave',
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['student-leaves', studentCode] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
      showSuccessToast('Leave application sent to your class teacher');
    },
    onError: (err: any) => {
      void haptics.error();
      showAppAlert('Submission Error', err?.message || 'Failed to submit leave. Please try again.');
    },
  });

  const revokeLeaveMutation = useMutation({
    mutationFn: (leaveId: string) =>
      supabaseDataService.revokeLeaveApplication({
        leaveId,
        institutionId: resolvedInstitutionId || undefined,
        applicantId: studentProfile?.id || user?.userId || undefined,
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
      void queryClient.invalidateQueries({ queryKey: ['student-leaves', studentCode] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert(
        'Revoke Failed',
        err instanceof Error ? err.message : 'Unable to revoke leave request right now.'
      );
    },
  });

  const confirmRevokeLeave = (leaveId: string) => {
    void haptics.selection();
    showAppAlert(
      'Revoke Leave Request?',
      'This pending leave application will be permanently deleted.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: () => revokeLeaveMutation.mutate(leaveId),
        },
      ]
    );
  };

  const handleSubmit = () => {
    if (!reason.trim()) {
      void haptics.warning();
      showAppAlert('Reason Required', 'Please enter a clear explanation for the leave request.');
      return;
    }
    const sDate = new Date(`${startDate.trim()}T00:00:00`);
    const eDate = new Date(`${endDate.trim()}T00:00:00`);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())) {
      void haptics.warning();
      showAppAlert('Invalid Dates', 'Please select valid start and end dates.');
      return;
    }
    if (eDate < sDate) {
      void haptics.warning();
      showAppAlert('Invalid Date Range', 'End date cannot be earlier than start date.');
      return;
    }
    void haptics.impact('light');
    const computedDays = Math.max(
      1,
      Math.round((eDate.getTime() - sDate.getTime()) / 86400000) + 1
    );
    applyMutation.mutate({
      applicant_code: studentCode,
      applicant_name: studentName,
      leave_type: selectedType,
      start_date: startDate,
      end_date: endDate,
      days_count: computedDays,
      reason: reason.trim(),
    });
  };

  const theme = useBrandTheme();
  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  return (
    <View style={styles.screen}>
      <BrandScreenBackground role="STUDENT" />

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
          <Text style={styles.headerTitle}>Leave Applications</Text>
          <Text style={styles.headerSubtitle}>Student absence records & requests</Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void refetch();
          }}
          style={styles.refreshButton}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <RotateCcw size={18} color={theme.primary} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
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
        {/* Toggle Form / Action Banner */}
        <View style={styles.actionBanner}>
          <View style={styles.actionBannerTextWrap}>
            <Text style={styles.actionBannerTitle}>Need time off from campus?</Text>
            <Text style={styles.actionBannerSubtitle}>
              Submit legitimate medical or domestic leave for official record
            </Text>
          </View>

          <Pressable
            onPress={() => {
              void haptics.selection();
              setShowApplyForm(!showApplyForm);
            }}
            style={[styles.applyToggleBtn, showApplyForm && styles.applyToggleBtnActive]}
          >
            <PlusCircle size={16} color={showApplyForm ? '#FFFFFF' : '#0066FF'} strokeWidth={2.2} />
            <Text style={[styles.applyToggleBtnText, showApplyForm && styles.applyToggleBtnTextActive]}>
              {showApplyForm ? 'Close Form' : 'Apply Leave'}
            </Text>
          </Pressable>
        </View>

        {/* Apply Form Card */}
        {showApplyForm && (
          <View style={styles.formCard}>
            <Text style={styles.formHeading}>New Absence Intimation</Text>

            {/* Leave Type selector chips */}
            <View style={styles.formSection}>
              <Text style={styles.inputLabel}>Leave Classification</Text>
              <View style={styles.typeChipsRow}>
                {LEAVE_TYPES.map((lt) => {
                  const isSelected = selectedType === lt;
                  return (
                    <Pressable
                      key={lt}
                      onPress={() => {
                        void haptics.selection();
                        setSelectedType(lt);
                      }}
                      style={[styles.typeChip, isSelected && styles.typeChipSelected]}
                    >
                      <Text style={[styles.typeChipText, isSelected && styles.typeChipTextSelected]}>
                        {lt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Quick Date Presets */}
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
                      void haptics.selection();
                      const s = new Date();
                      s.setDate(s.getDate() + preset.offset);
                      const e = new Date(s);
                      e.setDate(e.getDate() + preset.len - 1);
                      setStartDate(formatLocalDateYmd(s));
                      setEndDate(formatLocalDateYmd(e));
                    }}
                    style={styles.presetChip}
                  >
                    <Text style={styles.presetChipText}>{preset.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Date Inputs */}
            <View style={styles.dateInputsRow}>
              <View style={styles.dateInputWrap}>
                <DatePickerField
                  label="Start Date"
                  value={startDate}
                  onChange={setStartDate}
                  accentColor="#0066FF"
                />
              </View>

              <View style={styles.dateInputWrap}>
                <DatePickerField
                  label="End Date"
                  value={endDate}
                  onChange={setEndDate}
                  accentColor="#0066FF"
                />
              </View>
            </View>

            {/* Reason */}
            <View style={styles.formSection}>
              <Text style={styles.inputLabel}>Reason for Absence</Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                style={[styles.textInput, styles.textAreaInput]}
                placeholder="Provide a brief explanation..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Submit Button */}
            <Pressable
              onPress={handleSubmit}
              disabled={applyMutation.isPending}
              style={[styles.submitBtn, applyMutation.isPending && { opacity: 0.7 }]}
            >
              {applyMutation.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Send size={16} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={styles.submitBtnText}>Submit to Class Teacher</Text>
                </>
              )}
            </Pressable>
          </View>
        )}

        {/* Leave Records List */}
        <View style={styles.historySection}>
          <Text style={styles.historyTitle}>Leave Application History</Text>

          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color="#0066FF" />
              <Text style={styles.loadingText}>Fetching database leave ledger...</Text>
            </View>
          ) : leaves.length === 0 ? (
            <View style={styles.emptyWrap}>
              <DoorOpen size={34} color="#94A3B8" strokeWidth={1.8} />
              <Text style={styles.emptyTitle}>No leave applications filed</Text>
              <Text style={styles.emptySubtitle}>
                Your past leave records will appear here once submitted and logged.
              </Text>
            </View>
          ) : (
            leaves.map((leave) => {
              const isApproved = leave.status === 'APPROVED';
              const isPending = leave.status === 'PENDING';
              const isRejected = leave.status === 'REJECTED';

              return (
                <View key={leave.id} style={styles.leaveCard}>
                  <View style={styles.leaveTopRow}>
                    <View>
                      <Text style={styles.leaveType}>{leave.leave_type}</Text>
                      <View style={styles.leaveDateRow}>
                        <Calendar size={12} color="#64748B" strokeWidth={2} />
                        <Text style={styles.leaveDateText}>
                          {leave.start_date === leave.end_date
                            ? `${leave.start_date} (${leave.days_count} Day)`
                            : `${leave.start_date} to ${leave.end_date} (${leave.days_count} Days)`}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        isApproved && styles.badgeApproved,
                        isPending && styles.badgePending,
                        isRejected && styles.badgeRejected,
                      ]}
                    >
                      {isApproved && <CheckCircle2 size={12} color="#059669" strokeWidth={2.5} />}
                      {isPending && <Clock size={12} color="#D97706" strokeWidth={2.5} />}
                      {isRejected && <AlertCircle size={12} color="#DC2626" strokeWidth={2.5} />}
                      <Text
                        style={[
                          styles.statusBadgeText,
                          isApproved && { color: '#059669' },
                          isPending && { color: '#D97706' },
                          isRejected && { color: '#DC2626' },
                        ]}
                      >
                        {leave.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.leaveReasonText}>
                    <Text style={{ fontWeight: '600' }}>Reason: </Text>
                    {leave.reason}
                  </Text>

                  {leave.reviewed_by && (
                    <View style={styles.reviewBox}>
                      <View style={styles.reviewerRow}>
                        <UserCheck size={13} color="#475569" strokeWidth={2} />
                        <Text style={styles.reviewerName}>{leave.reviewed_by}</Text>
                      </View>
                      {leave.remarks && <Text style={styles.reviewerRemarks}>&quot;{leave.remarks}&quot;</Text>}
                    </View>
                  )}

                  {isPending && (
                    <AnimatedPressable
                      scaleTo={0.97}
                      haptic="selection"
                      enableHaptics
                      disabled={
                        revokeLeaveMutation.isPending &&
                        revokeLeaveMutation.variables === leave.id
                      }
                      onPress={() => confirmRevokeLeave(leave.id)}
                      style={styles.revokeBtn}
                    >
                      {revokeLeaveMutation.isPending &&
                      revokeLeaveMutation.variables === leave.id ? (
                        <ActivityIndicator size="small" color="#DC2626" />
                      ) : (
                        <Trash2 size={13} color="#DC2626" strokeWidth={2.2} />
                      )}
                      <Text style={styles.revokeBtnText}>
                        {revokeLeaveMutation.isPending &&
                        revokeLeaveMutation.variables === leave.id
                          ? 'Revoking...'
                          : 'Revoke Request'}
                      </Text>
                    </AnimatedPressable>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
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
  actionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  actionBannerTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  actionBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionBannerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  applyToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  applyToggleBtnActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  applyToggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  applyToggleBtnTextActive: {
    color: '#FFFFFF',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  formSection: {
    gap: 6,
  },
  formHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  typeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChipSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0066FF',
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  typeChipTextSelected: {
    color: '#0066FF',
  },
  dateInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateInputWrap: {
    flex: 1,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  textAreaInput: {
    height: 70,
    textAlignVertical: 'top',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0066FF',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 14,
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  historySection: {
    marginTop: 4,
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
  },
  emptyWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 240,
  },
  leaveCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  leaveTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  leaveType: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  leaveDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  leaveDateText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeApproved: {
    backgroundColor: '#ECFDF5',
  },
  badgePending: {
    backgroundColor: '#FFFBEB',
  },
  badgeRejected: {
    backgroundColor: '#FEF2F2',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  leaveReasonText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
  },
  reviewBox: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  reviewerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewerName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  reviewerRemarks: {
    fontSize: 11,
    fontStyle: 'italic',
    color: '#64748B',
    marginTop: 2,
  },
  revokeBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  revokeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
});

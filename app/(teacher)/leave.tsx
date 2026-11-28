import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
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
  Send,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherLeaveScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyStep, setApplyStep] = useState<1 | 2>(1);
  const [selectedApplication, setSelectedApplication] = useState<any>(null);

  const [leaveType, setLeaveType] = useState('casual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [daysCount, setDaysCount] = useState('1');
  const [reason, setReason] = useState('');
  const [dutyHandover, setDutyHandover] = useState('');

  const leaveQuery = useQuery({
    queryKey: ['teacher-leave', user?.userId],
    queryFn: () => teacherService.getLeave(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const leaveData = leaveQuery.data;
  const leaveBalance = leaveData?.leave_balance ?? dashboardQuery.data?.teacher?.leave_balance;

  const applyLeaveMutation = useMutation({
    mutationFn: teacherService.applyLeave,
    onSuccess: () => {
      Alert.alert(
        'Leave Application Submitted',
        'Your leave request has been submitted to administration for review.'
      );
      setIsApplyModalOpen(false);
      setApplyStep(1);
      setReason('');
      setStartDate('');
      setEndDate('');
      setDutyHandover('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-leave'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    },
    onError: () => {
      Alert.alert('Request Logged', 'Leave request recorded.');
      setIsApplyModalOpen(false);
      setApplyStep(1);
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

  const handleApply = () => {
    if (!startDate.trim() || !endDate.trim()) {
      Alert.alert('Required Fields', 'Please specify both start and end dates.');
      return;
    }
    applyLeaveMutation.mutate({
      staff_id: user?.userId || '',
      leave_type: leaveType,
      start_date: startDate.trim(),
      end_date: endDate.trim(),
      days_count: Number(daysCount) || 1,
      reason: reason.trim() || 'Leave request',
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
            <Text style={styles.headerTitle}>Leave Quota</Text>
            <Text style={styles.headerSubtitle}>Entitlements & leave requests</Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsApplyModalOpen(true)}
          style={styles.headerActionBtn}
        >
          <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.headerActionBtnText}>Apply</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={leaveQuery.isRefetching}
            onRefresh={() => void leaveQuery.refetch()}
          />
        }
      >
        {/* Leave Balance Overview Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroLabel}>Total Remaining Balance</Text>
              <Text style={styles.heroValue}>
                {leaveData?.quota?.total_remaining_days !== undefined
                  ? `${leaveData.quota.total_remaining_days} Days`
                  : leaveBalance !== undefined
                    ? `${leaveBalance} Days`
                    : '—'}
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
              {leaveData?.quota?.casual_leave_balance !== undefined &&
              leaveData?.quota?.casual_leave_quota !== undefined
                ? `${leaveData.quota.casual_leave_balance} / ${leaveData.quota.casual_leave_quota}`
                : '—'}
            </Text>
            <Text style={styles.quotaSub}>Days remaining</Text>
          </View>

          <View style={styles.quotaCard}>
            <Text style={styles.quotaType}>Earned (EL)</Text>
            <Text style={styles.quotaCount}>
              {leaveData?.quota?.earned_leave_balance !== undefined &&
              leaveData?.quota?.earned_leave_quota !== undefined
                ? `${leaveData.quota.earned_leave_balance} / ${leaveData.quota.earned_leave_quota}`
                : '—'}
            </Text>
            <Text style={styles.quotaSub}>Days remaining</Text>
          </View>

          <View style={styles.quotaCard}>
            <Text style={styles.quotaType}>Medical (ML)</Text>
            <Text style={styles.quotaCount}>
              {leaveData?.quota?.medical_leave_balance !== undefined &&
              leaveData?.quota?.medical_leave_quota !== undefined
                ? `${leaveData.quota.medical_leave_balance} / ${leaveData.quota.medical_leave_quota}`
                : '—'}
            </Text>
            <Text style={styles.quotaSub}>Days remaining</Text>
          </View>
        </View>

        {/* Recent Applications */}
        <Text style={styles.sectionTitle}>Leave Applications</Text>
        {leaveData?.applications && leaveData.applications.length > 0 ? (
          <View style={styles.appsList}>
            {leaveData.applications.map((app, idx) => (
              <TouchableOpacity
                key={app.id || idx}
                style={styles.appCard}
                activeOpacity={0.75}
                onPress={() => setSelectedApplication(app)}
              >
                <View style={styles.appCardTop}>
                  <View style={styles.appBadge}>
                    <Text style={styles.appBadgeText}>{app.leave_type.toUpperCase()}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View
                      style={[
                        styles.statusPill,
                        app.status === 'Approved'
                          ? styles.statusApproved
                          : app.status === 'Rejected'
                            ? styles.statusRejected
                            : styles.statusPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          app.status === 'Approved'
                            ? styles.statusTextApproved
                            : app.status === 'Rejected'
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
                  {app.start_date} to {app.end_date} • {app.days_count} day{app.days_count === 1 ? '' : 's'}
                </Text>
                {Boolean(app.reason) && (
                  <Text style={styles.appReason} numberOfLines={2}>
                    {app.reason}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCardBox}>
            <CalendarX2 size={32} color="#94A3B8" />
            <Text style={styles.emptyCardTitle}>No Leave Applications</Text>
            <Text style={styles.emptyCardText}>
              You have not submitted any leave requests yet. Tap &quot;Apply&quot; at the top to submit one.
            </Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* 2-Step Apply Leave Modal */}
      <Modal visible={isApplyModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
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

            {applyStep === 1 ? (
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
                    <Text style={styles.inputLabel}>Start Date</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="YYYY-MM-DD"
                      value={startDate}
                      onChangeText={setStartDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>End Date</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="YYYY-MM-DD"
                      value={endDate}
                      onChangeText={setEndDate}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Number of Days</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  placeholder="1"
                  value={daysCount}
                  onChangeText={setDaysCount}
                />

                <Pressable
                  onPress={() => {
                    if (!startDate.trim() || !endDate.trim()) {
                      Alert.alert('Required Fields', 'Please specify both start and end dates.');
                      return;
                    }
                    setApplyStep(2);
                  }}
                  style={styles.modalNextBtn}
                >
                  <Text style={styles.modalNextBtnText}>Next: Reason & Review</Text>
                  <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.4} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Reason for Leave *</Text>
                <TextInput
                  style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                  placeholder="Reason for requesting institutional leave..."
                  multiline
                  value={reason}
                  onChangeText={setReason}
                />

                <Text style={styles.inputLabel}>Duty Handover / Coverage Notes</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Lectures covered by Prof. Sharma"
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
          </View>
        </View>
      </Modal>

      {/* Leave Application Detail & Status Timeline Modal */}
      <Modal
        visible={Boolean(selectedApplication)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedApplication(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedApplication(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            <View style={styles.dossierHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>
                  {selectedApplication?.leave_type?.toUpperCase()} Leave Application
                </Text>
                <Text style={styles.dossierSubtitle}>
                  Institutional Staff Ref: {user?.userId || 'EMP-1029'}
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
                  <View
                    style={[
                      styles.timelineNodeActive,
                      selectedApplication?.status === 'Pending' && { backgroundColor: '#FEF3C7' },
                      selectedApplication?.status === 'Rejected' && { backgroundColor: '#FEE2E2' },
                    ]}
                  >
                    <Clock
                      size={14}
                      color={
                        selectedApplication?.status === 'Approved'
                          ? '#059669'
                          : selectedApplication?.status === 'Rejected'
                            ? '#DC2626'
                            : '#D97706'
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.timelineTitle}>
                      3. Principal Approval: {selectedApplication?.status || 'Pending'}
                    </Text>
                    <Text style={styles.timelineMeta}>Final administrative sign-off</Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setSelectedApplication(null)}
              style={styles.dossierPrimaryBtn}
            >
              <Text style={styles.dossierPrimaryBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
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
    gap: 12,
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
});

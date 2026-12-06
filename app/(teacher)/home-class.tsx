import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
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
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  GraduationCap,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import {
  parseClassGradeSection,
  supabaseDataService,
} from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showSuccessToast } from '@/store/toastStore';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { haptics } from '@/utils/haptics';
import { fetchWithLocalFallback } from '@/utils/localCache';

interface RollCallRowProps {
  id: string;
  fullName: string;
  studentCode: string;
  rollNumber?: string | null;
  status: 'present' | 'absent' | 'late';
  onToggle: (id: string, status: 'present' | 'absent' | 'late') => void;
}

const RollCallRow = React.memo(function RollCallRow({
  id,
  fullName,
  studentCode,
  rollNumber,
  status,
  onToggle,
}: RollCallRowProps) {
  return (
    <View style={styles.studentRollCard}>
      <View style={{ flex: 1 }}>
        <Text style={styles.studentRollName}>{fullName}</Text>
        <Text style={styles.studentRollMeta}>
          {studentCode} • Roll {rollNumber || '—'}
        </Text>
      </View>
      <View style={styles.toggleGroup}>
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

  const [step, setStep] = useState<1 | 2>(1);
  const [rosterSearch, setRosterSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<
    Record<string, 'present' | 'absent' | 'late'>
  >({});
  const [absenceRemarks, setAbsenceRemarks] = useState<Record<string, string>>({});
  const [notifyGuardians, setNotifyGuardians] = useState<Record<string, boolean>>({});

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const staffQuery = useQuery({
    queryKey: ['teacher-staff-homeroom', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getTeacherStaffRecord({
        staffId: user?.userId,
        institutionId: user?.tenantId,
      }),
    enabled: Boolean(user?.userId),
  });

  const homeroomClassQuery = useQuery({
    queryKey: ['teacher-canonical-homeroom', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getHomeroomByTeacher(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const resolvedInstitutionId =
    user?.tenantId ||
    homeroomClassQuery.data?.institution_id ||
    staffQuery.data?.institution_id ||
    '';
  const rawHomeroom =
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

  const filteredStudents = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (st) =>
        st.full_name?.toLowerCase().includes(q) ||
        st.roll_number?.toLowerCase().includes(q) ||
        st.student_code?.toLowerCase().includes(q)
    );
  }, [rosterSearch, students]);
  const homeroom = hasHomeroom
    ? `${parsedHomeroom.classGrade}-${parsedHomeroom.section}`
    : 'Not assigned';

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
      setAttendanceRecords((prev) => ({
        ...prev,
        [studentId]: status,
      }));
    },
    []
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
    setAttendanceRecords({});
  };

  const presentCount = Object.values(attendanceRecords).filter((s) => s === 'present').length;
  const absentCount = Object.values(attendanceRecords).filter((s) => s === 'absent').length;
  const lateCount = Object.values(attendanceRecords).filter((s) => s === 'late').length;
  const totalMarked = Object.keys(attendanceRecords).length;

  const attendanceRate = useMemo(() => {
    if (students.length === 0) return 100;
    const effectivePresent = presentCount + lateCount;
    return Math.round((effectivePresent / students.length) * 100);
  }, [presentCount, lateCount, students.length]);

  const nonPresentStudents = useMemo(() => {
    return students.filter((s) => {
      const st = attendanceRecords[s.id];
      return st === 'absent' || st === 'late';
    });
  }, [attendanceRecords, students]);

  const handleFinalSave = async () => {
    if (isSaving || !hasHomeroom || !resolvedInstitutionId) return;
    setIsSaving(true);
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const entries = students.map((s) => {
        const st = attendanceRecords[s.id];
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
      await supabaseDataService.saveHomeroomAttendance(entries);
      void queryClient.invalidateQueries({ queryKey: ['student-attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['student-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['homeroom-students'] });

      Alert.alert(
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
      Alert.alert(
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
              {step === 1 ? 'Home Class' : 'Attendance Verification'}
            </Text>
            <Text style={styles.headerSubtitle}>
              Step {step} of 2 • {step === 1 ? `${totalMarked}/${students.length} Marked` : 'Review & Notification'}
            </Text>
          </View>
        </View>

        {hasHomeroom && (step === 1 ? (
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

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching || homeroomStudentsQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              void staffQuery.refetch();
              void homeroomStudentsQuery.refetch();
            }}
          />
        }
      >
        {/* ================= HOMEROOM GUARD ================= */}
        {!hasHomeroom &&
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

        {/* ================= STEP 1: ROLL CALL REGISTRY ================= */}
        {hasHomeroom && step === 1 && (
          <View style={styles.stepContainer}>
            {/* Homeroom Info Card */}
            <View style={styles.homeroomCard}>
              <View style={styles.homeroomTop}>
                <View>
                  <Text style={styles.homeroomLabel}>Assigned Homeroom</Text>
                  <Text style={styles.homeroomTitle}>{homeroom || 'Not assigned'}</Text>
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
            </View>

            {/* Student List */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Daily Roll Call Roster</Text>
              <Text style={styles.sectionMeta}>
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

            {homeroomStudentsQuery.isError && (
              <QueryErrorBanner
                onRetry={() => void homeroomStudentsQuery.refetch()}
                isRetrying={homeroomStudentsQuery.isRefetching}
              />
            )}

            {dashboardQuery.isLoading || homeroomStudentsQuery.isLoading ? (
              <SkeletonList count={4} />
            ) : filteredStudents.length > 0 ? (
              <View style={styles.studentsList}>
                {filteredStudents.map((st) => (
                  <RollCallRow
                    key={st.id}
                    id={st.id}
                    fullName={st.full_name}
                    studentCode={st.student_code}
                    rollNumber={st.roll_number}
                    status={attendanceRecords[st.id] || 'present'}
                    onToggle={handleToggleAttendance}
                  />
                ))}
              </View>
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
        {step === 2 && (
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
                  const status = attendanceRecords[st.id] || 'absent';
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

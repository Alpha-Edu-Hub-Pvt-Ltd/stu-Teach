import React, { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { HomeroomMarksEntry } from '@/components/teacher/HomeroomMarksEntry';
import { teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { formatRosterFeeStatus } from '@/utils/feeStatus';

type EvalOperation = 'marks' | 'exams' | 'pending' | 'directory';

interface OperationCardConfig {
  id: EvalOperation;
  title: string;
  subtitle: string;
  badge: string;
  badgeBg: string;
  badgeColor: string;
  actionText: string;
}

export default function TeacherEvaluationScreen() {
  const user = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{ op?: string }>();
  const nav = useNavigation();
  const router = useRouter();

  const [selectedOperationOverride, setSelectedOperationOverride] = useState<
    EvalOperation | null | 'HUB'
  >(null);
  const [lastParamOp, setLastParamOp] = useState<string | undefined>(params.op);

  if (params.op !== lastParamOp) {
    setLastParamOp(params.op);
    setSelectedOperationOverride(null);
  }

  const selectedOperation: EvalOperation | null =
    selectedOperationOverride === 'HUB'
      ? null
      : selectedOperationOverride ??
        (params.op && ['marks', 'exams', 'pending', 'directory'].includes(params.op)
          ? (params.op as EvalOperation)
          : null);

  // Re-tap active navigation tab to return to hub
  useEffect(() => {
    const unsubscribe = nav.addListener('tabPress' as any, (e: any) => {
      if (selectedOperation !== null) {
        e.preventDefault();
        setSelectedOperationOverride('HUB');
      }
    });
    return unsubscribe;
  }, [nav, selectedOperation]);

  // Android hardware back button handler
  useEffect(() => {
    const onBackPress = () => {
      if (selectedOperation !== null) {
        setSelectedOperationOverride('HUB');
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [selectedOperation]);

  const [searchQuery, setSearchQuery] = useState('');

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

  const pendingQueueQuery = useQuery({
    queryKey: ['teacher-pending-evaluations', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getPendingEvaluationQueue(
        user!.userId,
        user?.tenantId
      ),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const bundle = facultyBundleQuery.data;
  const examDuties = useMemo(() => bundle?.exam_duties ?? [], [bundle]);
  const pendingQueue = useMemo(
    () => pendingQueueQuery.data ?? [],
    [pendingQueueQuery.data]
  );

  const students = useMemo(() => {
    if (bundle?.roster_students && bundle.roster_students.length > 0) {
      return bundle.roster_students as unknown as NonNullable<
        typeof dashboard
      >['students'];
    }
    return dashboard?.students ?? [];
  }, [bundle, dashboard]);

  const q = (searchQuery || '').trim().toLowerCase();
  const filteredStudents = students.filter(
    (s) =>
      !q ||
      (s.full_name || '').toLowerCase().includes(q) ||
      (s.student_code || '').toLowerCase().includes(q)
  );

  const OPERATION_CARDS: OperationCardConfig[] = [
    {
      id: 'marks',
      title: 'Enter Marks',
      subtitle: 'Submit exam & test scores',
      badge: 'GRADEBOOK',
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      actionText: 'Open score register',
    },
    {
      id: 'exams',
      title: 'Exam Duties',
      subtitle: 'Set invigilation & duty rosters',
      badge: `${examDuties.length} DUTIES`,
      badgeBg: '#EFF6FF',
      badgeColor: '#2563EB',
      actionText: 'View duty schedule',
    },
    {
      id: 'pending',
      title: 'Pending Reviews',
      subtitle: 'Review evaluations & checks',
      badge: `${pendingQueue.length} QUEUED`,
      badgeBg: '#FEF3C7',
      badgeColor: '#D97706',
      actionText: 'Check evaluation queue',
    },
    {
      id: 'directory',
      title: 'Students Directory',
      subtitle: 'View enrolled students',
      badge: `${students.length} ENROLLED`,
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      actionText: 'Browse student records',
    },
  ];

  const getOperationTitle = () => {
    switch (selectedOperation) {
      case 'marks':
        return 'Enter Marks';
      case 'exams':
        return 'Exam Duties';
      case 'pending':
        return 'Pending Reviews';
      case 'directory':
        return 'Students Directory';
      default:
        return 'Evaluation & Grading';
    }
  };

  const getOperationSubtitle = () => {
    switch (selectedOperation) {
      case 'marks':
        return 'Student Score Register & Gradebook Submission';
      case 'exams':
        return 'Invigilation Roster & Examination Hall Schedule';
      case 'pending':
        return 'Evaluation Queue & Unreviewed Submissions';
      case 'directory':
        return 'Enrolled Student Records & Attendance Rates';
      default:
        return 'Assessment Registry & Examination Operations';
    }
  };

  const renderOperationIcon = (op: EvalOperation) => {
    switch (op) {
      case 'marks':
        return <Award size={24} color="#059669" strokeWidth={2.2} />;
      case 'exams':
        return <Calendar size={24} color="#2563EB" strokeWidth={2.2} />;
      case 'pending':
        return <Clock size={24} color="#D97706" strokeWidth={2.2} />;
      case 'directory':
        return <Users size={24} color="#059669" strokeWidth={2.2} />;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          {selectedOperation !== null ? (
            <View style={styles.headerTitleRowWithBack}>
              <Pressable
                onPress={() => setSelectedOperationOverride('HUB')}
                style={styles.headerBackCircle}
                accessibilityLabel="Back to operations"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
              </Pressable>
              <View style={styles.headerTitleTextGroup}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {getOperationTitle()}
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {getOperationSubtitle()}
                </Text>
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.headerTitle}>{getOperationTitle()}</Text>
              <Text style={styles.headerSubtitle}>{getOperationSubtitle()}</Text>
            </View>
          )}
        </View>

        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>
            {selectedOperation ? selectedOperation.toUpperCase() : 'ASSESSMENT'}
          </Text>
        </View>
      </View>

      {/* Main Content Area */}
      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              dashboardQuery.isRefetching ||
              facultyBundleQuery.isRefetching ||
              pendingQueueQuery.isRefetching
            }
            onRefresh={() => {
              void dashboardQuery.refetch();
              void facultyBundleQuery.refetch();
              void pendingQueueQuery.refetch();
            }}
          />
        }
      >
        {/* VIEW A: OPERATIONS HUB (When no operation is selected) */}
        {selectedOperation === null ? (
          <View style={styles.hubContainer}>
            {/* Overview / Briefing Hero Card */}
            <View style={styles.heroOverviewCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroIconBox}>
                  <Sparkles size={20} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.heroTextCol}>
                  <Text style={styles.heroTitle}>Assessment Operations Hub</Text>
                  <Text style={styles.heroSubtitle}>
                    Manage marks, schedules & student records
                  </Text>
                </View>
                <View style={styles.arrowCircle}>
                  <ChevronRight size={14} color="#059669" strokeWidth={2.5} />
                </View>
              </View>

              {/* Quick Summary Chips Row */}
              <View style={styles.heroStatsRow}>
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatVal}>{students.length}</Text>
                  <Text style={styles.heroStatLabel}>Students</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatVal}>
                    {pendingQueue.length}
                  </Text>
                  <Text style={styles.heroStatLabel}>Backlog</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatVal}>{examDuties.length}</Text>
                  <Text style={styles.heroStatLabel}>Exam Duties</Text>
                </View>
              </View>
            </View>

            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Operations</Text>
              <Text style={styles.sectionMeta}>{OPERATION_CARDS.length} Tools</Text>
            </View>

            {/* Sleek Horizontal Operations Cards on Body */}
            <View style={styles.operationsList}>
              {OPERATION_CARDS.map((op) => (
                <View key={op.id} style={styles.operationCard}>
                  <Pressable
                    onPress={() => setSelectedOperationOverride(op.id)}
                    style={styles.operationPressable}
                    accessibilityRole="button"
                    accessibilityLabel={op.title}
                    android_ripple={{ color: '#F1F5F9' }}
                  >
                    <View
                      style={[
                        styles.operationIconBox,
                        { backgroundColor: op.badgeBg },
                      ]}
                    >
                      {renderOperationIcon(op.id)}
                    </View>
                    <View style={styles.opTextCol}>
                      <Text style={styles.operationTitle}>{op.title}</Text>
                      <Text style={styles.operationSubtitle}>{op.subtitle}</Text>
                    </View>
                    <View style={styles.opRightCol}>
                      <View
                        style={[
                          styles.opBadge,
                          { backgroundColor: op.badgeBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.opBadgeText,
                            { color: op.badgeColor },
                          ]}
                        >
                          {op.badge}
                        </Text>
                      </View>
                      <View style={styles.arrowCircle}>
                        <ChevronRight size={14} color="#059669" strokeWidth={2.5} />
                      </View>
                    </View>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : (
          /* VIEW B: DEDICATED OPERATION VIEW */
          <View style={styles.operationDetailContainer}>
            {/* OPERATION 1: ENTER MARKS */}
            {selectedOperation === 'marks' && (
              <HomeroomMarksEntry
                userId={user?.userId}
                institutionId={user?.tenantId}
                evaluatorName={
                  user ? `${user.firstName} ${user.lastName}`.trim() : dashboard?.teacher?.full_name
                }
                dashboard={dashboard}
              />
            )}

            {/* OPERATION 2: EXAM DUTIES */}
            {selectedOperation === 'exams' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Invigilation & Duties</Text>
                  <Text style={styles.sectionMeta}>
                    {examDuties.length} Assigned {examDuties.length === 1 ? 'Duty' : 'Duties'}
                  </Text>
                </View>

                {examDuties.length > 0 ? (
                  <View style={styles.directoryList}>
                    {examDuties.map((duty) => (
                      <View key={duty.id} style={styles.directoryCard}>
                        <View style={[styles.dirAvatar, { backgroundColor: '#EFF6FF' }]}>
                          <Calendar size={18} color="#2563EB" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dirName}>
                            {duty.role || '—'} • {duty.room_number ? `Room ${duty.room_number}` : '—'}
                          </Text>
                          <Text style={styles.dirMeta}>
                            {duty.exam_date} • {duty.start_time} – {duty.end_time}
                          </Text>
                        </View>
                        <View style={[styles.attendanceRateBadge, { backgroundColor: '#ECFDF5' }]}>
                          <Text style={[styles.attendanceRateText, { color: '#059669' }]}>
                            {duty.status || '—'}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Calendar size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Examination Duties Assigned</Text>
                    <Text style={styles.emptyDesc}>
                      You have no scheduled invigilation, practical examination, or paper evaluation duties in the institutional roster.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* OPERATION 3: PENDING REVIEWS */}
            {selectedOperation === 'pending' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Evaluation Queue</Text>
                  <Text style={styles.sectionMeta}>{pendingQueue.length} Queued</Text>
                </View>

                {pendingQueue.length > 0 ? (
                  <View style={styles.directoryList}>
                    {pendingQueue.map((item) => (
                      <Pressable
                        key={item.submission_id}
                        onPress={() =>
                          router.push(
                            `/(teacher)/assignment-report?assignmentId=${encodeURIComponent(item.assignment_id)}`
                          )
                        }
                        style={styles.directoryCard}
                      >
                        <View style={[styles.dirAvatar, { backgroundColor: '#FEF3C7' }]}>
                          <Clock size={18} color="#D97706" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dirName}>{item.student_name}</Text>
                          <Text style={styles.dirMeta}>
                            {item.assignment_title} • {item.class_target || item.subject}
                          </Text>
                          <Text style={styles.dirRoll}>
                            {item.student_code} • Max {item.max_marks} Marks
                          </Text>
                        </View>
                        <ChevronRight size={16} color="#94A3B8" />
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <CheckCircle2 size={36} color="#059669" />
                    <Text style={styles.emptyTitle}>All Caught Up!</Text>
                    <Text style={styles.emptyDesc}>
                      There are no pending assignment submissions or test evaluations waiting in your backlog.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* OPERATION 4: STUDENTS DIRECTORY */}
            {selectedOperation === 'directory' && (
              <View style={styles.cardSection}>
                <View style={styles.searchBarContainer}>
                  <Search size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search by student name or code..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Enrolled Students</Text>
                  <Text style={styles.sectionMeta}>{filteredStudents.length} Found</Text>
                </View>

                {filteredStudents.length > 0 ? (
                  <View style={styles.directoryList}>
                    {filteredStudents.map((student) => (
                      <View key={student.id} style={styles.directoryCard}>
                        <View style={styles.dirAvatar}>
                          <Text style={styles.dirAvatarText}>
                            {(student.full_name || 'S').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dirName}>{student.full_name}</Text>
                          <Text style={styles.dirMeta}>
                            {student.student_code}
                            {student.class_grade ? ` • Class ${student.class_grade}` : ''}
                            {student.section ? ` - ${student.section}` : ''}
                          </Text>
                          <Text style={styles.dirRoll}>Roll No: {student.roll_number ?? '—'}</Text>
                        </View>
                        <View style={styles.dirRightColumn}>
                          <View style={styles.attendanceRateBadge}>
                            <Text style={styles.attendanceRateText}>
                              {student.attendance_percentage !== undefined ? `${student.attendance_percentage}%` : '—'}
                            </Text>
                          </View>
                          <Text style={styles.feeStatusText}>
                            {
                              formatRosterFeeStatus(
                                (student as { fee_status?: string | null }).fee_status,
                                (student as { fee_amount_paid?: number | null }).fee_amount_paid,
                                (student as { fee_amount_due?: number | null }).fee_amount_due
                              ).label
                            }
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <UserCheck size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Students Match Query</Text>
                    <Text style={styles.emptyDesc}>
                      Try searching with a different name or admission code.
                    </Text>
                  </View>
                )}
              </View>
            )}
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
    paddingRight: 10,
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
  headerTitleRowWithBack: {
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
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  roleBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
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
  hubContainer: {
    gap: 14,
  },
  heroOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  heroStatVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#059669',
  },
  heroStatLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 3,
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  operationsList: {
    gap: 12,
  },
  operationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
    overflow: 'hidden',
  },
  operationPressable: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  operationIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opTextCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  operationTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  operationSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  opRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  opBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  opBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  arrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  operationDetailContainer: {
    gap: 12,
  },
  cardSection: {
    gap: 12,
  },
  examSelectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  examSelectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  examSelectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  examSelectionMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  saveMarksBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  saveMarksBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scoreList: {
    gap: 8,
  },
  scoreRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  scoreStudentName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  scoreStudentMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  scoreInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scoreInput: {
    width: 48,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  scoreMaxText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  directoryList: {
    gap: 8,
  },
  directoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 12,
  },
  dirAvatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dirAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  dirName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  dirMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  dirRoll: {
    fontSize: 10.5,
    color: '#94A3B8',
    marginTop: 1,
  },
  dirRightColumn: {
    alignItems: 'flex-end',
    gap: 4,
  },
  attendanceRateBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  attendanceRateText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  feeStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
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
});
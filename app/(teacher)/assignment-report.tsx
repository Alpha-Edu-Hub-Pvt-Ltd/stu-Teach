import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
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
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  PenTool,
  RotateCcw,
  Search,
  Send,
  TrendingUp,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { dispatchPushNotification } from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showSuccessToast } from '@/store/toastStore';
import { StudentSubmission } from '@/features/assignments';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

type ReportTab = 'OVERVIEW' | 'STUDENTS' | 'KEY';
type RosterFilter = 'ALL' | 'EVALUATED' | 'PENDING' | 'NOT_SUBMITTED';
type SortMode = 'ROLL' | 'HIGH_SCORE' | 'LOW_SCORE';

export default function AssignmentResultReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { assignmentId } = useLocalSearchParams<{ assignmentId: string }>();

  const [activeTab, setActiveTab] = useState<ReportTab>('OVERVIEW');
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('ROLL');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);

  // Evaluation / Inspection Drawer
  const [inspectSubmission, setInspectSubmission] = useState<StudentSubmission | null>(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  // Queries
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

  const assignmentsQuery = useQuery({
    queryKey: ['teacher-assignments', user?.userId, user?.tenantId],
    queryFn: () => teacherService.getAssignments(user?.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const submissionsQuery = useQuery({
    queryKey: ['assignment-submissions', assignmentId],
    queryFn: () => teacherService.getSubmissions(assignmentId),
    enabled: Boolean(assignmentId),
  });

  const assignment = useMemo(
    () => (assignmentsQuery.data ?? []).find((a) => a.id === assignmentId) ?? null,
    [assignmentsQuery.data, assignmentId]
  );

  const bundle = facultyBundleQuery.data;
  const dashboard = dashboardQuery.data;
  const teacherClasses = useMemo(() => {
    if (bundle?.assigned_classes && bundle.assigned_classes.length > 0) {
      const roster = bundle.roster_students ?? [];
      return bundle.assigned_classes.map((c) => ({
        name: c.class_label || `${c.class_grade}-${c.section}`,
        class_grade: c.class_grade,
        section: c.section,
        studentCount: roster.filter(
          (s) =>
            s.class_grade?.toLowerCase() === c.class_grade?.toLowerCase() &&
            s.section?.toUpperCase() === c.section?.toUpperCase()
        ).length,
      }));
    }
    return dashboard?.classes ?? [];
  }, [bundle, dashboard?.classes]);
  const dbStudents = useMemo(() => {
    if (bundle?.roster_students && bundle.roster_students.length > 0) {
      return bundle.roster_students as unknown as NonNullable<typeof dashboard>['students'];
    }
    return dashboard?.students ?? [];
  }, [bundle?.roster_students, dashboard?.students]);
  const submissions = useMemo(() => submissionsQuery.data ?? [], [submissionsQuery.data]);

  // Mutations
  const gradeMutation = useMutation({
    mutationFn: teacherService.gradeSubmission,
    onSuccess: () => {
      void haptics.success();
      showSuccessToast('Marks and faculty feedback recorded');
      setInspectSubmission(null);
      setGradeMarks('');
      setGradeFeedback('');
      void queryClient.invalidateQueries({ queryKey: ['assignment-submissions', assignmentId] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-pending-evaluations'] });
      void queryClient.invalidateQueries({ queryKey: ['student-submissions'] });
    },
    onError: () => {
      void haptics.error();
      Alert.alert('Update Failed', 'Unable to save grade right now. Please try again.');
    },
  });

  const extendMutation = useMutation({
    mutationFn: (newDate: string) => teacherService.extendAssignmentDueDate(assignmentId!, newDate),
    onSuccess: () => {
      void haptics.success();
      showSuccessToast('Due date extended by 3 calendar days');
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
    },
  });

  const remindStudentsMutation = useMutation({
    mutationFn: async (params: { studentIds?: string[]; label: string }) => {
      if (!assignment) throw new Error('Assignment details not loaded.');
      const instId = bundle?.teacher?.institution_id || user?.tenantId || '';
      const res = await dispatchPushNotification({
        institutionId: instId,
        title: `Submission Reminder: ${assignment.title}`,
        body: `Please submit your ${assignment.subject} task before ${assignment.dueDate}.`,
        category: 'homework',
        targetRoles: ['STUDENT'],
        targetUserIds: params.studentIds && params.studentIds.length > 0 ? params.studentIds : undefined,
        route: '/(student)/(tabs)/academic?tab=assignments',
        data: { assignmentId: assignment.id },
      });
      return { ...res, label: params.label };
    },
    onSuccess: (res) => {
      void haptics.success();
      showSuccessToast(
        res.sent > 0
          ? `Push reminder sent to ${res.sent} device(s)`
          : `Reminder logged for ${res.label}`
      );
    },
    onError: (err: any) => {
      void haptics.error();
      Alert.alert('Reminder Failed', err?.message || 'Unable to send notification.');
    },
  });

  const syncGradebookMutation = useMutation({
    mutationFn: async () => {
      if (!assignmentId) throw new Error('Missing assignment identifier.');
      return supabaseDataService.syncAssignmentGradebook(assignmentId, user?.tenantId);
    },
    onSuccess: (res) => {
      void haptics.success();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
      showSuccessToast(`${res.evaluatedCount} evaluated score(s) synchronized`);
    },
    onError: (err: any) => {
      void haptics.error();
      Alert.alert('Sync Failed', err?.message || 'Unable to synchronize gradebook right now.');
    },
  });

  // Merge class students from DB with submissions
  const classRoster = useMemo(() => {
    if (!assignment) return [];

    const matchedStudents = dbStudents.filter((st) => {
      const matchGrade =
        !assignment.classGrade ||
        st.class_grade.trim().toUpperCase() === assignment.classGrade.trim().toUpperCase();
      const matchSec =
        !assignment.section ||
        st.section.trim().toUpperCase() === assignment.section.trim().toUpperCase();
      return matchGrade && matchSec;
    });

    const baseRows =
      matchedStudents.length > 0
        ? matchedStudents.map((st) => {
            const sub = submissions.find(
              (s) => s.studentId === st.id || s.studentCode === st.student_code
            );
            return {
              id: st.id,
              studentName: st.full_name,
              studentCode: st.student_code,
              rollNumber: st.roll_number || '—',
              submission: sub ?? null,
            };
          })
        : submissions.map((s) => ({
            id: s.studentId,
            studentName: s.studentName,
            studentCode: s.studentCode,
            rollNumber: s.rollNumber || '—',
            submission: s,
          }));

    // Compute rank map among evaluated submissions
    const scoredSorted = [...baseRows]
      .filter((r) => r.submission?.obtainedMarks !== undefined)
      .sort((a, b) => (b.submission?.obtainedMarks ?? 0) - (a.submission?.obtainedMarks ?? 0));

    const rankMap = new Map<string, number>();
    scoredSorted.forEach((row, idx) => {
      rankMap.set(row.id, idx + 1);
    });

    return baseRows.map((row) => {
      const score = row.submission?.obtainedMarks;
      const max = row.submission?.maxMarks || assignment.totalMarks || 20;
      const pct = score !== undefined && max > 0 ? Math.round((score / max) * 100) : null;
      return {
        ...row,
        rank: rankMap.get(row.id) ?? null,
        percentage: pct,
      };
    });
  }, [assignment, dbStudents, submissions]);

  // Analytics metrics
  const analytics = useMemo(() => {
    const maxMarks = assignment?.totalMarks || 20;
    const targetClassObj = teacherClasses.find(
      (c) => c.name.toLowerCase() === assignment?.targetClass?.toLowerCase()
    );
    const totalStudents = Math.max(
      targetClassObj?.studentCount || 0,
      classRoster.length,
      submissions.length
    );
    const submittedCount = submissions.length;
    const evaluatedSubs = submissions.filter(
      (s) => s.status === 'EVALUATED' && s.obtainedMarks !== undefined
    );
    const pendingReviewCount = submissions.filter((s) => s.status !== 'EVALUATED').length;
    const notSubmittedCount = Math.max(totalStudents - submittedCount, 0);
    const completionRate =
      totalStudents > 0 ? Math.min(100, Math.round((submittedCount / totalStudents) * 100)) : 0;

    let avgScore = 0;
    let avgPct = 0;
    let highestScore = 0;
    let lowestScore = 0;
    let topPerformer = '—';
    let passRate = 0;

    if (evaluatedSubs.length > 0) {
      const scores = evaluatedSubs.map((s) => s.obtainedMarks ?? 0);
      const sum = scores.reduce((acc, v) => acc + v, 0);
      avgScore = Math.round((sum / evaluatedSubs.length) * 10) / 10;
      avgPct = maxMarks > 0 ? Math.round((avgScore / maxMarks) * 100) : 0;
      highestScore = Math.max(...scores);
      lowestScore = Math.min(...scores);
      const topSub = evaluatedSubs.find((s) => (s.obtainedMarks ?? 0) === highestScore);
      topPerformer = topSub?.studentName || '—';
      const passedCount = evaluatedSubs.filter((s) => ((s.obtainedMarks ?? 0) / maxMarks) * 100 >= 40).length;
      passRate = Math.round((passedCount / evaluatedSubs.length) * 100);
    }

    // Score Distribution Bands
    const bands = [
      { label: 'Excellent (90–100%)', color: '#059669', bg: '#ECFDF5', count: 0 },
      { label: 'Proficient (75–89%)', color: '#0066FF', bg: '#EFF6FF', count: 0 },
      { label: 'Developing (50–74%)', color: '#D97706', bg: '#FFFBEB', count: 0 },
      { label: 'Needs Support (< 50%)', color: '#DC2626', bg: '#FEF2F2', count: 0 },
    ];

    evaluatedSubs.forEach((s) => {
      const pct = maxMarks > 0 ? ((s.obtainedMarks ?? 0) / maxMarks) * 100 : 0;
      if (pct >= 90) bands[0].count += 1;
      else if (pct >= 75) bands[1].count += 1;
      else if (pct >= 50) bands[2].count += 1;
      else bands[3].count += 1;
    });

    // Question-level item analysis (for ONLINE_TEST)
    const questionStats = (assignment?.questions ?? []).map((q, idx) => {
      const attemptsWithKey = submissions.filter(
        (s) => s.selectedAnswers && s.selectedAnswers[q.id] !== undefined
      );
      const correctCount = attemptsWithKey.filter(
        (s) => s.selectedAnswers?.[q.id] === q.correctOptionIndex
      ).length;
      const accuracyPct =
        attemptsWithKey.length > 0
          ? Math.round((correctCount / attemptsWithKey.length) * 100)
          : null;

      return {
        index: idx + 1,
        question: q,
        attemptCount: attemptsWithKey.length,
        correctCount,
        accuracyPct,
      };
    });

    return {
      totalStudents,
      submittedCount,
      evaluatedCount: evaluatedSubs.length,
      pendingReviewCount,
      notSubmittedCount,
      completionRate,
      avgScore,
      avgPct,
      highestScore,
      lowestScore,
      topPerformer,
      passRate,
      bands,
      questionStats,
    };
  }, [assignment, classRoster.length, submissions, teacherClasses]);

  // Filtered and sorted roster
  const visibleRoster = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    const filtered = classRoster.filter((row) => {
      const matchesSearch =
        !q ||
        row.studentName.toLowerCase().includes(q) ||
        row.studentCode.toLowerCase().includes(q) ||
        row.rollNumber.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (rosterFilter === 'EVALUATED') return row.submission?.status === 'EVALUATED';
      if (rosterFilter === 'PENDING') {
        return Boolean(row.submission) && row.submission?.status !== 'EVALUATED';
      }
      if (rosterFilter === 'NOT_SUBMITTED') return !row.submission;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'HIGH_SCORE') {
        return (b.submission?.obtainedMarks ?? -1) - (a.submission?.obtainedMarks ?? -1);
      }
      if (sortMode === 'LOW_SCORE') {
        return (a.submission?.obtainedMarks ?? 9999) - (b.submission?.obtainedMarks ?? 9999);
      }
      const rA = parseInt(a.rollNumber, 10);
      const rB = parseInt(b.rollNumber, 10);
      if (!isNaN(rA) && !isNaN(rB)) return rA - rB;
      return a.studentName.localeCompare(b.studentName);
    });
  }, [classRoster, debouncedSearchQuery, rosterFilter, sortMode]);

  const openInspectModal = (sub: StudentSubmission) => {
    void haptics.selection();
    setInspectSubmission(sub);
    setGradeMarks(sub.obtainedMarks !== undefined ? String(sub.obtainedMarks) : '');
    setGradeFeedback(sub.feedback || '');
  };

  const handleSaveGrade = () => {
    if (!inspectSubmission) return;
    const marksNum = Number(gradeMarks);
    if (isNaN(marksNum) || marksNum < 0 || marksNum > inspectSubmission.maxMarks) {
      void haptics.warning();
      Alert.alert(
        'Invalid Marks',
        `Enter a numeric score between 0 and ${inspectSubmission.maxMarks}.`
      );
      return;
    }

    gradeMutation.mutate({
      submissionId: inspectSubmission.id,
      obtainedMarks: marksNum,
      feedback: gradeFeedback.trim() || 'Reviewed and verified by subject faculty.',
      gradedBy: `${user?.firstName ?? 'Faculty'} ${user?.lastName ?? ''}`.trim(),
    });
  };

  const handleExtendDueDate = () => {
    if (!assignment) return;
    const base = new Date(assignment.dueDate);
    const nextDate = isNaN(base.getTime()) ? new Date() : base;
    nextDate.setDate(nextDate.getDate() + 3);
    const formatted = nextDate.toISOString().split('T')[0];

    Alert.alert(
      'Extend Deadline',
      `Extend due date from ${assignment.dueDate} to ${formatted} (+3 days)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Extend Deadline',
          onPress: () => extendMutation.mutate(formatted),
        },
      ]
    );
  };

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const isLoading = assignmentsQuery.isLoading || submissionsQuery.isLoading;
  const isRefetching = assignmentsQuery.isRefetching || submissionsQuery.isRefetching;
  const isTest = assignment?.type === 'ONLINE_TEST';

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#ECFDF5', '#F8FAFC', '#FFFFFF']}
        locations={[0, 0.28, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Top Navigation Header */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            router.back();
          }}
          style={styles.headerCircleBtn}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Result Report
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {assignment ? `${assignment.targetClass} • ${assignment.subject}` : 'Detailed Class Analytics'}
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void assignmentsQuery.refetch();
            void submissionsQuery.refetch();
          }}
          style={styles.headerCircleBtn}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color="#059669" />
          ) : (
            <RotateCcw size={18} color="#059669" strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      {isLoading && !assignment ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color="#059669" />
          <Text style={styles.centerStateText}>Generating class performance report...</Text>
        </View>
      ) : !assignment ? (
        <View style={styles.centerState}>
          <BookOpen size={40} color="#94A3B8" />
          <Text style={styles.emptyTitle}>Assignment Not Found</Text>
          <Text style={styles.centerStateText}>
            This assignment record may have been removed or is still syncing.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void haptics.impact('light');
                void assignmentsQuery.refetch();
                void submissionsQuery.refetch();
              }}
              tintColor="#059669"
            />
          }
        >
          {/* Assignment Meta & Executive Summary Card */}
          <View style={styles.heroCard}>
            <LinearGradient
              colors={['#FFFFFF', '#F0FDF4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroBadgesRow}>
                <View
                  style={[
                    styles.typeBadge,
                    isTest ? { backgroundColor: '#EFF6FF' } : { backgroundColor: '#ECFDF5' },
                  ]}
                >
                  {isTest ? (
                    <PenTool size={11} color="#0066FF" strokeWidth={2.4} />
                  ) : (
                    <FileText size={11} color="#059669" strokeWidth={2.4} />
                  )}
                  <Text
                    style={[
                      styles.typeBadgeText,
                      isTest ? { color: '#0066FF' } : { color: '#059669' },
                    ]}
                  >
                    {isTest ? 'ONLINE TEST' : 'HOMEWORK'}
                  </Text>
                </View>

                <View style={styles.classBadge}>
                  <GraduationCap size={12} color="#334155" />
                  <Text style={styles.classBadgeText}>{assignment.targetClass}</Text>
                </View>

                <View style={styles.dueBadge}>
                  <Calendar size={12} color="#64748B" />
                  <Text style={styles.dueBadgeText}>Due {assignment.dueDate}</Text>
                </View>
              </View>

              <Text style={styles.assignmentTitle}>{assignment.title}</Text>
              <Text style={styles.assignmentDesc}>{assignment.description}</Text>

              {/* Submission Progress Bar */}
              <View style={styles.completionWrap}>
                <View style={styles.completionHeader}>
                  <Text style={styles.completionLabel}>Class Submission Rate</Text>
                  <Text style={styles.completionValue}>
                    {analytics.submittedCount} of {analytics.totalStudents} Students ({analytics.completionRate}%)
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: `${analytics.completionRate}%` }]}
                  />
                </View>
              </View>

              {/* 4 KPI Summary Tiles */}
              <View style={styles.kpiGrid}>
                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Class Average</Text>
                  <Text style={[styles.kpiValue, { color: '#059669' }]}>
                    {analytics.avgScore}/{assignment.totalMarks}
                  </Text>
                  <Text style={styles.kpiSub}>{analytics.avgPct}% avg</Text>
                </View>

                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Highest Score</Text>
                  <Text style={[styles.kpiValue, { color: '#7C3AED' }]}>
                    {analytics.highestScore}/{assignment.totalMarks}
                  </Text>
                  <Text style={styles.kpiSub} numberOfLines={1}>
                    {analytics.topPerformer}
                  </Text>
                </View>

                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Pass Rate</Text>
                  <Text style={[styles.kpiValue, { color: '#0066FF' }]}>
                    {analytics.passRate}%
                  </Text>
                  <Text style={styles.kpiSub}>≥ 40% benchmark</Text>
                </View>

                <View style={styles.kpiTile}>
                  <Text style={styles.kpiLabel}>Pending</Text>
                  <Text style={[styles.kpiValue, { color: '#D97706' }]}>
                    {analytics.pendingReviewCount}
                  </Text>
                  <Text style={styles.kpiSub}>Needs review</Text>
                </View>
              </View>
            </LinearGradient>
          </View>

          {/* Segmented Report Tabs */}
          <View style={styles.tabBar}>
            <Pressable
              onPress={() => {
                void haptics.selection();
                setActiveTab('OVERVIEW');
              }}
              style={[styles.tabPill, activeTab === 'OVERVIEW' && styles.tabPillActive]}
            >
              <BarChart3
                size={14}
                color={activeTab === 'OVERVIEW' ? '#FFFFFF' : '#64748B'}
                strokeWidth={2.3}
              />
              <Text style={[styles.tabPillText, activeTab === 'OVERVIEW' && styles.tabPillTextActive]}>
                Analytics
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void haptics.selection();
                setActiveTab('STUDENTS');
              }}
              style={[styles.tabPill, activeTab === 'STUDENTS' && styles.tabPillActive]}
            >
              <Users
                size={14}
                color={activeTab === 'STUDENTS' ? '#FFFFFF' : '#64748B'}
                strokeWidth={2.3}
              />
              <Text style={[styles.tabPillText, activeTab === 'STUDENTS' && styles.tabPillTextActive]}>
                Students ({classRoster.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void haptics.selection();
                setActiveTab('KEY');
              }}
              style={[styles.tabPill, activeTab === 'KEY' && styles.tabPillActive]}
            >
              <HelpCircle
                size={14}
                color={activeTab === 'KEY' ? '#FFFFFF' : '#64748B'}
                strokeWidth={2.3}
              />
              <Text style={[styles.tabPillText, activeTab === 'KEY' && styles.tabPillTextActive]}>
                {isTest ? `Key (${assignment.questions?.length ?? 0})` : 'Brief'}
              </Text>
            </Pressable>
          </View>

          {/* ============================================================== */}
          {/* TAB 1: OVERVIEW & ANALYTICS                                    */}
          {/* ============================================================== */}
          {activeTab === 'OVERVIEW' && (
            <View style={{ gap: 16 }}>
              {/* Pending Evaluation Callout */}
              {analytics.pendingReviewCount > 0 && (
                <Pressable
                  onPress={() => {
                    void haptics.selection();
                    setActiveTab('STUDENTS');
                    setRosterFilter('PENDING');
                  }}
                  style={styles.alertBanner}
                >
                  <Clock size={18} color="#D97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertTitle}>
                      {analytics.pendingReviewCount} Submission(s) Awaiting Review
                    </Text>
                    <Text style={styles.alertSub}>
                      Tap here to open pending submissions and award marks.
                    </Text>
                  </View>
                </Pressable>
              )}

              {/* Score Distribution Breakdown */}
              <View style={styles.sectionCard}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <TrendingUp size={18} color="#059669" strokeWidth={2.2} />
                    <Text style={styles.cardTitle}>Score Distribution Bands</Text>
                  </View>
                  <Text style={styles.cardHint}>{analytics.evaluatedCount} Evaluated</Text>
                </View>

                {analytics.evaluatedCount === 0 ? (
                  <View style={styles.emptyMiniBox}>
                    <Text style={styles.emptyMiniText}>
                      Distribution bars will populate as soon as student submissions are graded or auto-evaluated.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 12 }}>
                    {analytics.bands.map((band) => {
                      const pct =
                        analytics.evaluatedCount > 0
                          ? Math.round((band.count / analytics.evaluatedCount) * 100)
                          : 0;
                      return (
                        <View key={band.label} style={{ gap: 5 }}>
                          <View style={styles.bandLabelRow}>
                            <Text style={styles.bandLabel}>{band.label}</Text>
                            <Text style={[styles.bandCount, { color: band.color }]}>
                              {band.count} students ({pct}%)
                            </Text>
                          </View>
                          <View style={styles.bandTrack}>
                            <View
                              style={[
                                styles.bandFill,
                                { width: `${pct}%`, backgroundColor: band.color },
                              ]}
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Question-by-Question Item Analysis (for Online Tests) */}
              {isTest && analytics.questionStats.length > 0 && (
                <View style={styles.sectionCard}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardHeaderLeft}>
                      <Trophy size={18} color="#0066FF" strokeWidth={2.2} />
                      <Text style={styles.cardTitle}>Question Accuracy Breakdown</Text>
                    </View>
                    <Text style={styles.cardHint}>{analytics.questionStats.length} Questions</Text>
                  </View>

                  <View style={{ gap: 10 }}>
                    {analytics.questionStats.map((qs) => {
                      const needsRevision = qs.accuracyPct !== null && qs.accuracyPct < 50;
                      return (
                        <View key={qs.question.id} style={styles.qAnalysisCard}>
                          <View style={styles.qAnalysisTop}>
                            <Text style={styles.qAnalysisNum}>Q{qs.index}</Text>
                            {qs.accuracyPct !== null ? (
                              <View
                                style={[
                                  styles.qAccuracyPill,
                                  needsRevision
                                    ? { backgroundColor: '#FEF2F2' }
                                    : { backgroundColor: '#ECFDF5' },
                                ]}
                              >
                                {needsRevision && <AlertTriangle size={11} color="#DC2626" />}
                                <Text
                                  style={[
                                    styles.qAccuracyText,
                                    needsRevision ? { color: '#DC2626' } : { color: '#059669' },
                                  ]}
                                >
                                  {qs.accuracyPct}% Correct ({qs.correctCount}/{qs.attemptCount})
                                </Text>
                              </View>
                            ) : (
                              <Text style={styles.qNoAttemptText}>Awaiting responses</Text>
                            )}
                          </View>

                          <Text style={styles.qAnalysisPrompt} numberOfLines={2}>
                            {qs.question.question}
                          </Text>

                          {qs.accuracyPct !== null && (
                            <View style={styles.bandTrack}>
                              <View
                                style={[
                                  styles.bandFill,
                                  {
                                    width: `${qs.accuracyPct}%`,
                                    backgroundColor: needsRevision ? '#EF4444' : '#10B981',
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Faculty Class Actions */}
              <View style={styles.sectionCard}>
                <Text style={[styles.cardTitle, { marginBottom: 12 }]}>Faculty Actions</Text>
                <View style={{ gap: 10 }}>
                  <View style={styles.toolActionRow}>
                    <View style={styles.toolActionLeft}>
                      <View style={[styles.toolIconCircle, { backgroundColor: '#ECFDF5' }]}>
                        <Send size={16} color="#059669" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.toolActionTitle}>Remind Non-Submitters</Text>
                        <Text style={styles.toolActionSub}>
                          Notify {analytics.notSubmittedCount} pending student(s) in {assignment.targetClass}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      disabled={remindStudentsMutation.isPending}
                      onPress={() => {
                        const pendingIds = classRoster
                          .filter((r) => !r.submission)
                          .map((r) => r.id)
                          .filter(Boolean);
                        remindStudentsMutation.mutate({
                          studentIds: pendingIds,
                          label: `${analytics.notSubmittedCount} pending student(s)`,
                        });
                      }}
                      style={[styles.toolBtn, remindStudentsMutation.isPending && { opacity: 0.7 }]}
                    >
                      <Text style={styles.toolBtnText}>
                        {remindStudentsMutation.isPending ? '...' : 'Notify'}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.toolActionRow}>
                    <View style={styles.toolActionLeft}>
                      <View style={[styles.toolIconCircle, { backgroundColor: '#EFF6FF' }]}>
                        <Calendar size={16} color="#0066FF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.toolActionTitle}>Extend Deadline (+3 Days)</Text>
                        <Text style={styles.toolActionSub}>
                          Current due date: {assignment.dueDate}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={handleExtendDueDate}
                      disabled={extendMutation.isPending}
                      style={[styles.toolBtn, { backgroundColor: '#0066FF' }]}
                    >
                      <Text style={styles.toolBtnText}>
                        {extendMutation.isPending ? '...' : 'Extend'}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.toolActionRow}>
                    <View style={styles.toolActionLeft}>
                      <View style={[styles.toolIconCircle, { backgroundColor: '#F5F3FF' }]}>
                        <CheckCircle2 size={16} color="#7C3AED" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.toolActionTitle}>Sync to Master Gradebook</Text>
                        <Text style={styles.toolActionSub}>
                          Lock {analytics.evaluatedCount} evaluated scores in institutional ledger
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      disabled={syncGradebookMutation.isPending}
                      onPress={() => syncGradebookMutation.mutate()}
                      style={[
                        styles.toolBtn,
                        { backgroundColor: '#7C3AED' },
                        syncGradebookMutation.isPending && { opacity: 0.7 },
                      ]}
                    >
                      <Text style={styles.toolBtnText}>
                        {syncGradebookMutation.isPending ? '...' : 'Publish'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 2: STUDENT RESULTS ROSTER                                  */}
          {/* ============================================================== */}
          {activeTab === 'STUDENTS' && (
            <View style={{ gap: 12 }}>
              {/* Search & Sort Controls */}
              <View style={styles.rosterControlsWrap}>
                <View style={styles.searchBar}>
                  <Search size={16} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search student name, roll no, code..."
                    placeholderTextColor="#94A3B8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                </View>

                <Pressable
                  onPress={() => {
                    void haptics.selection();
                    setSortMode((prev) =>
                      prev === 'ROLL' ? 'HIGH_SCORE' : prev === 'HIGH_SCORE' ? 'LOW_SCORE' : 'ROLL'
                    );
                  }}
                  style={styles.sortBtn}
                >
                  <ArrowDownUp size={15} color="#0F172A" />
                  <Text style={styles.sortBtnText}>
                    {sortMode === 'ROLL' ? 'Roll' : sortMode === 'HIGH_SCORE' ? 'Top' : 'Low'}
                  </Text>
                </Pressable>
              </View>

              {/* Filter Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
              >
                {(
                  [
                    { key: 'ALL', label: `All (${classRoster.length})` },
                    { key: 'EVALUATED', label: `Evaluated (${analytics.evaluatedCount})` },
                    { key: 'PENDING', label: `Pending (${analytics.pendingReviewCount})` },
                    { key: 'NOT_SUBMITTED', label: `Missing (${analytics.notSubmittedCount})` },
                  ] as { key: RosterFilter; label: string }[]
                ).map((chip) => {
                  const active = rosterFilter === chip.key;
                  return (
                    <Pressable
                      key={chip.key}
                      onPress={() => {
                        void haptics.selection();
                        setRosterFilter(chip.key);
                      }}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                    >
                      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Student Roster Cards */}
              {visibleRoster.length === 0 ? (
                <View style={styles.sectionCard}>
                  <View style={styles.emptyMiniBox}>
                    <Users size={30} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Matching Students</Text>
                    <Text style={styles.emptyMiniText}>
                      No student entries match the current search or status filter.
                    </Text>
                  </View>
                </View>
              ) : (
                <FlatList
                  data={visibleRoster}
                  keyExtractor={(item) => item.id}
                  scrollEnabled={false}
                  initialNumToRender={12}
                  maxToRenderPerBatch={10}
                  windowSize={5}
                  removeClippedSubviews={Platform.OS === 'android'}
                  ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
                  renderItem={({ item: row }) => {
                    const sub = row.submission;
                    const hasSubmitted = Boolean(sub);
                    const isGraded = sub?.status === 'EVALUATED';

                    return (
                      <View style={styles.studentCard}>
                        <View style={styles.studentCardTop}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                            <View
                              style={[
                                styles.rankBadge,
                                row.rank === 1 && { backgroundColor: '#FEF3C7' },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.rankBadgeText,
                                  row.rank === 1 && { color: '#D97706' },
                                ]}
                              >
                                {row.rank ? `#${row.rank}` : row.rollNumber}
                              </Text>
                            </View>

                            <View style={{ flex: 1 }}>
                              <Text style={styles.studentName}>{row.studentName}</Text>
                              <Text style={styles.studentMeta}>
                                Roll {row.rollNumber} • {row.studentCode}
                              </Text>
                            </View>
                          </View>

                          <View
                            style={[
                              styles.statusBadge,
                              isGraded
                                ? { backgroundColor: '#ECFDF5' }
                                : hasSubmitted
                                ? { backgroundColor: '#FEF3C7' }
                                : { backgroundColor: '#F1F5F9' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusBadgeText,
                                isGraded
                                  ? { color: '#059669' }
                                  : hasSubmitted
                                  ? { color: '#D97706' }
                                  : { color: '#64748B' },
                              ]}
                            >
                              {isGraded
                                ? `${sub?.obtainedMarks}/${sub?.maxMarks} (${row.percentage}%)`
                                : hasSubmitted
                                ? 'Pending Grade'
                                : 'Not Submitted'}
                            </Text>
                          </View>
                        </View>

                        {row.percentage !== null && (
                          <View style={styles.studentScoreTrack}>
                            <View
                              style={[
                                styles.studentScoreFill,
                                {
                                  width: `${Math.min(100, row.percentage)}%`,
                                  backgroundColor:
                                    row.percentage >= 75
                                      ? '#059669'
                                      : row.percentage >= 40
                                      ? '#0066FF'
                                      : '#EF4444',
                                },
                              ]}
                            />
                          </View>
                        )}

                        {Boolean(sub?.writtenAnswer) && (
                          <Text style={styles.writtenPreview} numberOfLines={2}>
                            &quot;{sub?.writtenAnswer}&quot;
                          </Text>
                        )}

                        {Boolean(sub?.attachedFileName) && (
                          <View style={styles.fileChip}>
                            <FileText size={12} color="#0066FF" />
                            <Text style={styles.fileChipText}>
                              {sub?.attachedFileName} ({sub?.attachedFileSize || 'Document'})
                            </Text>
                          </View>
                        )}

                        {Boolean(sub?.feedback) && (
                          <View style={styles.feedbackRow}>
                            <MessageSquare size={12} color="#059669" />
                            <Text style={styles.feedbackText} numberOfLines={2}>
                              {sub?.feedback}
                            </Text>
                          </View>
                        )}

                        <View style={styles.studentCardBottom}>
                          <Text style={styles.timestampText}>
                            {hasSubmitted && sub?.submittedAt
                              ? `Submitted ${new Date(sub.submittedAt).toLocaleDateString()}`
                              : 'Awaiting submission'}
                          </Text>

                          {hasSubmitted ? (
                            <Pressable
                              onPress={() => openInspectModal(sub!)}
                              style={styles.inspectBtn}
                            >
                              <Award size={13} color="#FFFFFF" />
                              <Text style={styles.inspectBtnText}>
                                {isGraded ? 'Inspect & Edit' : 'Grade Submission'}
                              </Text>
                            </Pressable>
                          ) : (
                            <Pressable
                              disabled={remindStudentsMutation.isPending}
                              onPress={() => {
                                remindStudentsMutation.mutate({
                                  studentIds: row.id ? [row.id] : undefined,
                                  label: row.studentName,
                                });
                              }}
                              style={[styles.inspectBtn, { backgroundColor: '#0066FF' }]}
                            >
                              <Send size={12} color="#FFFFFF" />
                              <Text style={styles.inspectBtnText}>Remind</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    );
                  }}
                />
              )}
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 3: QUESTION KEY / ASSIGNMENT BRIEF                         */}
          {/* ============================================================== */}
          {activeTab === 'KEY' && (
            <View style={{ gap: 12 }}>
              {isTest && (assignment.questions?.length ?? 0) > 0 ? (
                assignment.questions!.map((q, idx) => (
                  <View key={q.id} style={styles.keyCard}>
                    <View style={styles.keyHeader}>
                      <Text style={styles.keyNum}>Question {idx + 1}</Text>
                      <Text style={styles.keyMarks}>{q.marks} Marks</Text>
                    </View>

                    <Text style={styles.keyPrompt}>{q.question}</Text>

                    <View style={{ gap: 6, marginTop: 8 }}>
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctOptionIndex;
                        return (
                          <View
                            key={`${q.id}-opt-${optIdx}`}
                            style={[styles.keyOptRow, isCorrect && styles.keyOptRowCorrect]}
                          >
                            <View
                              style={[styles.keyRadio, isCorrect && styles.keyRadioCorrect]}
                            >
                              {isCorrect && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                            </View>
                            <Text
                              style={[styles.keyOptText, isCorrect && styles.keyOptTextCorrect]}
                            >
                              {opt}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {Boolean(q.explanation) && (
                      <View style={styles.rationaleBox}>
                        <Text style={styles.rationaleLabel}>Solution Rationale</Text>
                        <Text style={styles.rationaleText}>{q.explanation}</Text>
                      </View>
                    )}
                  </View>
                ))
              ) : (
                <View style={styles.sectionCard}>
                  <Text style={styles.cardTitle}>Assignment Brief & Parameters</Text>
                  <Text style={[styles.assignmentDesc, { marginTop: 8 }]}>
                    {assignment.description}
                  </Text>
                  <View style={styles.briefMetaGrid}>
                    <View style={styles.briefMetaRow}>
                      <Text style={styles.briefMetaLabel}>Subject</Text>
                      <Text style={styles.briefMetaVal}>{assignment.subject}</Text>
                    </View>
                    <View style={styles.briefMetaRow}>
                      <Text style={styles.briefMetaLabel}>Target Class</Text>
                      <Text style={styles.briefMetaVal}>{assignment.targetClass}</Text>
                    </View>
                    <View style={styles.briefMetaRow}>
                      <Text style={styles.briefMetaLabel}>Maximum Marks</Text>
                      <Text style={styles.briefMetaVal}>{assignment.totalMarks}</Text>
                    </View>
                    <View style={styles.briefMetaRow}>
                      <Text style={styles.briefMetaLabel}>Due Date</Text>
                      <Text style={styles.briefMetaVal}>{assignment.dueDate}</Text>
                    </View>
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* ================================================================== */}
      {/* STUDENT RESPONSE INSPECTION & GRADING SHEET                        */}
      {/* ================================================================== */}
      {Boolean(inspectSubmission) && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setInspectSubmission(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.gradingSheet}>
            <View style={styles.gradingHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.gradingTitle}>Evaluate & Inspect Response</Text>
                <Text style={styles.gradingSubtitle}>
                  {inspectSubmission?.studentName} • Roll {inspectSubmission?.rollNumber}
                </Text>
              </View>
              <Pressable
                onPress={() => setInspectSubmission(null)}
                style={styles.closeCircleBtn}
                hitSlop={10}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
              <View style={{ gap: 14, paddingVertical: 10 }}>
                {/* Written Answer */}
                {Boolean(inspectSubmission?.writtenAnswer) && (
                  <View style={styles.gradingAnswerBox}>
                    <Text style={styles.gradingBoxLabel}>STUDENT WRITTEN RESPONSE</Text>
                    <Text style={styles.gradingBoxText}>{inspectSubmission?.writtenAnswer}</Text>
                  </View>
                )}

                {/* Attached File */}
                {Boolean(inspectSubmission?.attachedFileName) && (
                  <Pressable
                    onPress={() => {
                      if (!inspectSubmission?.attachedFileUrl) {
                        Alert.alert('Attachment Metadata', `File "${inspectSubmission?.attachedFileName}" has no hosted link.`);
                        return;
                      }
                      void Linking.openURL(inspectSubmission.attachedFileUrl).catch(() =>
                        Alert.alert('Cannot Open Attachment', 'Unable to open the submitted file.')
                      );
                    }}
                    style={styles.fileChip}
                  >
                    <FileText size={13} color="#0066FF" />
                    <Text style={[styles.fileChipText, { flex: 1 }]} numberOfLines={1}>
                      {inspectSubmission?.attachedFileUrl
                        ? `Open Attachment: ${inspectSubmission.attachedFileName}`
                        : `Attachment: ${inspectSubmission?.attachedFileName}`}
                    </Text>
                  </Pressable>
                )}

                {/* Question-by-Question Student MCQ Breakdown (for ONLINE_TEST) */}
                {isTest &&
                  (assignment?.questions?.length ?? 0) > 0 &&
                  inspectSubmission?.selectedAnswers && (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.gradingBoxLabel}>QUESTION-BY-QUESTION BREAKDOWN</Text>
                      {assignment!.questions!.map((q, idx) => {
                        const chosenIdx = inspectSubmission.selectedAnswers?.[q.id];
                        const isRight = chosenIdx === q.correctOptionIndex;
                        return (
                          <View
                            key={q.id}
                            style={[
                              styles.mcqInspectRow,
                              isRight
                                ? { borderColor: '#A7F3D0', backgroundColor: '#F0FDF4' }
                                : { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
                            ]}
                          >
                            <View style={styles.mcqInspectTop}>
                              <Text style={styles.mcqInspectNum}>
                                Q{idx + 1} ({isRight ? `+${q.marks}` : '0'}/{q.marks} Marks)
                              </Text>
                              {isRight ? (
                                <CheckCircle2 size={14} color="#059669" />
                              ) : (
                                <XCircle size={14} color="#DC2626" />
                              )}
                            </View>
                            <Text style={styles.mcqInspectPrompt}>{q.question}</Text>
                            <Text style={styles.mcqInspectMeta}>
                              Student Selected:{' '}
                              <Text style={{ fontWeight: '700' }}>
                                {chosenIdx !== undefined
                                  ? q.options[chosenIdx] ?? 'Unknown'
                                  : 'Skipped'}
                              </Text>
                            </Text>
                            {!isRight && (
                              <Text style={[styles.mcqInspectMeta, { color: '#059669' }]}>
                                Correct Answer:{' '}
                                <Text style={{ fontWeight: '700' }}>
                                  {q.options[q.correctOptionIndex]}
                                </Text>
                              </Text>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}

                {/* Marks Input */}
                <View style={{ gap: 4 }}>
                  <Text style={styles.inputLabel}>
                    Score Obtained (Max: {inspectSubmission?.maxMarks}) *
                  </Text>
                  <TextInput
                    style={styles.inputField}
                    keyboardType="numeric"
                    placeholder={`0 - ${inspectSubmission?.maxMarks}`}
                    value={gradeMarks}
                    onChangeText={setGradeMarks}
                  />
                </View>

                {/* Feedback Input */}
                <View style={{ gap: 4 }}>
                  <Text style={styles.inputLabel}>Teacher Feedback / Remarks</Text>
                  <TextInput
                    style={[styles.inputField, { height: 78, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Enter constructive academic remarks..."
                    value={gradeFeedback}
                    onChangeText={setGradeFeedback}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.gradingActionsRow}>
              <Pressable
                onPress={() => setInspectSubmission(null)}
                style={styles.gradingCancelBtn}
              >
                <Text style={styles.gradingCancelBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={handleSaveGrade}
                disabled={gradeMutation.isPending}
                style={styles.gradingSaveBtn}
              >
                {gradeMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                    <Text style={styles.gradingSaveBtnText}>Save Grade</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      )}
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
    paddingBottom: 12,
  },
  headerCircleBtn: {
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
    marginHorizontal: 12,
  },
  headerTitle: {
    fontSize: 19,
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
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  centerStateText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },
  heroCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
    overflow: 'hidden',
  },
  heroGradient: {
    padding: 16,
  },
  heroBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  classBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  classBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  dueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
  },
  dueBadgeText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  assignmentTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  assignmentDesc: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginTop: 4,
  },
  completionWrap: {
    marginTop: 14,
    gap: 6,
  },
  completionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  completionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  completionValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  kpiTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 3,
  },
  kpiSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  tabPillActive: {
    backgroundColor: '#059669',
  },
  tabPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 14,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  alertSub: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 1,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  emptyMiniBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 6,
  },
  emptyMiniText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  bandLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bandLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  bandCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  bandTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  bandFill: {
    height: '100%',
    borderRadius: 4,
  },
  qAnalysisCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  qAnalysisTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  qAnalysisNum: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  qAccuracyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  qAccuracyText: {
    fontSize: 11,
    fontWeight: '700',
  },
  qNoAttemptText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  qAnalysisPrompt: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  toolActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  toolActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  toolIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolActionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  toolActionSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  toolBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  toolBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  rosterControlsWrap: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 42,
  },
  sortBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  studentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  studentCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  studentName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  studentMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  studentScoreTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  studentScoreFill: {
    height: '100%',
    borderRadius: 3,
  },
  writtenPreview: {
    fontSize: 12,
    color: '#334155',
    fontStyle: 'italic',
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  fileChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0066FF',
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  feedbackText: {
    fontSize: 12,
    color: '#059669',
    flex: 1,
  },
  studentCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  timestampText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  inspectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  inspectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  keyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  keyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  keyNum: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  keyMarks: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  keyPrompt: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 20,
  },
  keyOptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  keyOptRowCorrect: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  keyRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyRadioCorrect: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  keyOptText: {
    fontSize: 13,
    color: '#334155',
    flex: 1,
  },
  keyOptTextCorrect: {
    fontWeight: '700',
    color: '#065F46',
  },
  rationaleBox: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
  },
  rationaleLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 2,
  },
  rationaleText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  briefMetaGrid: {
    marginTop: 14,
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
  },
  briefMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  briefMetaLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  briefMetaVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  gradingSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  gradingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  gradingTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  gradingSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradingAnswerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  gradingBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  gradingBoxText: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 19,
  },
  mcqInspectRow: {
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    gap: 4,
  },
  mcqInspectTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mcqInspectNum: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  mcqInspectPrompt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  mcqInspectMeta: {
    fontSize: 11,
    color: '#475569',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  inputField: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  gradingActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  gradingCancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  gradingCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  gradingSaveBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradingSaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

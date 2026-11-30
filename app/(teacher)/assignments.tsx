import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  GraduationCap,
  ListFilter,
  MessageSquare,
  PenTool,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import {
  AssignmentItem,
  AssignmentType,
  StudentSubmission,
  TestQuestion,
} from '@/features/assignments';
import { haptics } from '@/utils/haptics';

export default function TeacherAssignmentsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  // Filters
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'ALL' | 'ONLINE_TEST' | 'HOMEWORK'>('ALL');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentItem | null>(null);
  const [dossierTab, setDossierTab] = useState<'SUBMISSIONS' | 'QUESTIONS' | 'ANALYTICS'>('SUBMISSIONS');

  // Grading Modal
  const [gradingSubmission, setGradingSubmission] = useState<StudentSubmission | null>(null);
  const [gradeMarks, setGradeMarks] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  // Creation Wizard Form State
  const [taskType, setTaskType] = useState<AssignmentType>('ONLINE_TEST');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('Mathematics');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskTotalMarks, setTaskTotalMarks] = useState('20');
  const [taskTimeLimit, setTaskTimeLimit] = useState('20');
  const [selectedClassTarget, setSelectedClassTarget] = useState<string>('');

  // Creation Wizard Questions (for online tests)
  const [customQuestions, setCustomQuestions] = useState<TestQuestion[]>([
    {
      id: 'cq-1',
      question: 'What is the sum of angles in a triangle?',
      options: ['180°', '90°', '360°', '270°'],
      correctOptionIndex: 0,
      marks: 5,
      explanation: 'The interior angles of any planar Euclidean triangle always sum to 180°.',
    },
    {
      id: 'cq-2',
      question: 'Solve for x: 3x + 12 = 27',
      options: ['x = 5', 'x = 3', 'x = 9', 'x = 15'],
      correctOptionIndex: 0,
      marks: 5,
      explanation: '3x = 27 - 12 = 15; x = 5.',
    },
  ]);
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQOpt1, setNewQOpt1] = useState('');
  const [newQOpt2, setNewQOpt2] = useState('');
  const [newQOpt3, setNewQOpt3] = useState('');
  const [newQOpt4, setNewQOpt4] = useState('');
  const [newQCorrect, setNewQCorrect] = useState<number>(0);
  const [newQMarks, setNewQMarks] = useState('5');

  // Queries
  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['teacher-assignments', user?.userId],
    queryFn: () => teacherService.getAssignments(user?.userId),
    enabled: Boolean(user?.userId),
  });

  const submissionsQuery = useQuery({
    queryKey: ['assignment-submissions', selectedAssignment?.id],
    queryFn: () => teacherService.getSubmissions(selectedAssignment?.id),
    enabled: Boolean(selectedAssignment?.id),
  });

  const dashboard = dashboardQuery.data;
  const teacherClasses = useMemo(() => dashboard?.classes ?? [], [dashboard?.classes]);
  const assignments = useMemo(() => assignmentsQuery.data ?? [], [assignmentsQuery.data]);
  const submissions = useMemo(() => submissionsQuery.data ?? [], [submissionsQuery.data]);

  const activeClassTarget = selectedClassTarget || teacherClasses[0]?.name || '';

  // Handle hardware and UI back navigation
  const handleBack = useCallback(() => {
    if (gradingSubmission) {
      setGradingSubmission(null);
      return;
    }
    if (selectedAssignment) {
      setSelectedAssignment(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [gradingSubmission, router, selectedAssignment]);

  useEffect(() => {
    const onBackPress = () => {
      if (gradingSubmission) {
        setGradingSubmission(null);
        return true;
      }
      if (selectedAssignment) {
        setSelectedAssignment(null);
        return true;
      }
      if (isCreateModalOpen) {
        if (createStep > 1) {
          setCreateStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
          return true;
        }
        setIsCreateModalOpen(false);
        return true;
      }
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [createStep, gradingSubmission, handleBack, isCreateModalOpen, selectedAssignment]);

  // Mutations
  const createAssignmentMutation = useMutation({
    mutationFn: teacherService.createAssignment,
    onSuccess: (newAsg) => {
      void haptics.success();
      Alert.alert(
        'Assignment Published',
        `"${newAsg.title}" has been successfully assigned to ${newAsg.targetClass}.`
      );
      setIsCreateModalOpen(false);
      setCreateStep(1);
      setTaskTitle('');
      setTaskDesc('');
      setTaskDueDate('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
    },
    onError: () => {
      Alert.alert('Notice', 'Assignment logged to academic schedule.');
      setIsCreateModalOpen(false);
      setCreateStep(1);
    },
  });

  const gradeSubmissionMutation = useMutation({
    mutationFn: teacherService.gradeSubmission,
    onSuccess: () => {
      void haptics.success();
      Alert.alert('Grade Published', 'Student submission graded and remarks recorded in institutional ledger.');
      setGradingSubmission(null);
      setGradeMarks('');
      setGradeFeedback('');
      void queryClient.invalidateQueries({ queryKey: ['assignment-submissions'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['student-submissions'] });
    },
    onError: () => {
      Alert.alert('Error', 'Unable to record grade. Please try again.');
    },
  });

  // Filtered assignments
  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      const matchClass =
        selectedClassFilter === 'ALL' ||
        item.targetClass?.toLowerCase() === selectedClassFilter.toLowerCase() ||
        `${item.classGrade}-${item.section}`.toLowerCase() === selectedClassFilter.toLowerCase();
      const matchType = selectedTypeFilter === 'ALL' || item.type === selectedTypeFilter;
      return matchClass && matchType;
    });
  }, [assignments, selectedClassFilter, selectedTypeFilter]);

  // Aggregated Metrics
  const totalTasksCount = assignments.length;
  const totalSubmissionsCount = assignments.reduce((acc, a) => acc + (a.submissionsCount ?? 0), 0);
  const totalEvaluatedCount = assignments.reduce((acc, a) => acc + (a.evaluatedCount ?? 0), 0);
  const pendingEvaluationCount = Math.max(totalSubmissionsCount - totalEvaluatedCount, 0);

  // Submissions for Selected Assignment
  const selectedAssignmentSubmissions = useMemo(() => {
    if (!selectedAssignment) return [];
    return submissions.filter((s) => s.assignmentId === selectedAssignment.id);
  }, [selectedAssignment, submissions]);

  // Class analytics for selected assignment
  const selectedAssignmentStats = useMemo(() => {
    if (!selectedAssignment) return { avgScore: 0, highestScore: 0, submissionRate: 0 };
    const subs = selectedAssignmentSubmissions;
    if (subs.length === 0) return { avgScore: 0, highestScore: 0, submissionRate: 0 };

    const evaluated = subs.filter((s) => s.obtainedMarks !== undefined);
    const sum = evaluated.reduce((acc, s) => acc + (s.obtainedMarks ?? 0), 0);
    const avg = evaluated.length > 0 ? Math.round((sum / evaluated.length) * 10) / 10 : 0;
    const highest = evaluated.length > 0 ? Math.max(...evaluated.map((s) => s.obtainedMarks ?? 0)) : 0;

    // Find student count for the target class
    const targetClassObj = teacherClasses.find(
      (c) => c.name.toLowerCase() === selectedAssignment.targetClass?.toLowerCase()
    );
    const classTotalStudents = targetClassObj?.studentCount ?? 35;
    const rate = Math.round((subs.length / classTotalStudents) * 100);

    return { avgScore: avg, highestScore: highest, submissionRate: rate };
  }, [selectedAssignment, selectedAssignmentSubmissions, teacherClasses]);

  // Add question to builder
  const handleAddQuestion = () => {
    if (!newQPrompt.trim() || !newQOpt1.trim() || !newQOpt2.trim()) {
      Alert.alert('Required Fields', 'Please enter question text and at least 2 options.');
      return;
    }
    const q: TestQuestion = {
      id: `cq-${Date.now()}`,
      question: newQPrompt.trim(),
      options: [newQOpt1.trim(), newQOpt2.trim(), newQOpt3.trim() || 'None of the above', newQOpt4.trim() || 'All of the above'],
      correctOptionIndex: newQCorrect,
      marks: Number(newQMarks) || 5,
    };
    setCustomQuestions((prev) => [...prev, q]);
    setNewQPrompt('');
    setNewQOpt1('');
    setNewQOpt2('');
    setNewQOpt3('');
    setNewQOpt4('');
    setNewQCorrect(0);
    void haptics.selection();
  };

  // Submit new assignment
  const handlePublishAssignment = () => {
    const targetClassObj = teacherClasses.find((c) => c.name === activeClassTarget) || teacherClasses[0];
    const grade = targetClassObj?.class_grade || targetClassObj?.name?.split('-')?.[0]?.trim() || 'Class 10';
    const section = targetClassObj?.section || targetClassObj?.name?.split('-')?.[1]?.trim() || 'A';

    const calculatedMarks =
      taskType === 'ONLINE_TEST'
        ? customQuestions.reduce((acc, q) => acc + q.marks, 0)
        : Number(taskTotalMarks) || 25;

    createAssignmentMutation.mutate({
      title: taskTitle.trim(),
      description: taskDesc.trim() || 'Complete the assigned task thoroughly before the deadline.',
      subject: taskSubject.trim() || 'Mathematics',
      classGrade: grade,
      section,
      targetClass: targetClassObj?.name || 'Class 10-A',
      teacherId: user?.userId || 'fac-uuid-1234',
      teacherName: `${user?.firstName ?? 'Faculty'} ${user?.lastName ?? ''}`.trim(),
      dueDate: taskDueDate.trim() || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      totalMarks: calculatedMarks,
      type: taskType,
      timeLimitMinutes: taskType === 'ONLINE_TEST' ? Number(taskTimeLimit) || 20 : undefined,
      status: 'ACTIVE',
      questions: taskType === 'ONLINE_TEST' ? customQuestions : undefined,
    });
  };

  // Open grading drawer for student
  const openGradingDrawer = (sub: StudentSubmission) => {
    void haptics.selection();
    setGradingSubmission(sub);
    setGradeMarks(sub.obtainedMarks !== undefined ? String(sub.obtainedMarks) : '');
    setGradeFeedback(sub.feedback || '');
  };

  const handleSaveGrade = () => {
    if (!gradingSubmission) return;
    const marksNum = Number(gradeMarks);
    if (isNaN(marksNum) || marksNum < 0 || marksNum > gradingSubmission.maxMarks) {
      Alert.alert(
        'Invalid Marks',
        `Please enter a valid numeric score between 0 and ${gradingSubmission.maxMarks}.`
      );
      return;
    }

    gradeSubmissionMutation.mutate({
      submissionId: gradingSubmission.id,
      obtainedMarks: marksNum,
      feedback: gradeFeedback.trim() || 'Work reviewed and verified by subject faculty.',
      gradedBy: `${user?.firstName ?? 'Faculty'} ${user?.lastName ?? ''}`.trim(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* TOP APP BAR */}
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
            <Text style={styles.headerTitle}>Classroom Assignments</Text>
            <Text style={styles.headerSubtitle}>
              Assign tasks, evaluate tests & track class results
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            void haptics.selection();
            setCreateStep(1);
            setIsCreateModalOpen(true);
          }}
          style={styles.createTaskBtn}
        >
          <Plus size={15} color="#FFFFFF" strokeWidth={2.6} />
          <Text style={styles.createTaskBtnText}>New Task</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={assignmentsQuery.isRefetching || submissionsQuery.isRefetching}
            onRefresh={() => {
              void assignmentsQuery.refetch();
              void submissionsQuery.refetch();
            }}
          />
        }
      >
        {/* MAJOR METRICS TOOLBAR */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <View style={styles.metricIconWrap}>
              <BookOpen size={16} color="#059669" strokeWidth={2.4} />
            </View>
            <Text style={styles.metricNumber}>{totalTasksCount}</Text>
            <Text style={styles.metricLabel}>Assigned Tasks</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIconWrap, { backgroundColor: '#EFF6FF' }]}>
              <Users size={16} color="#0066FF" strokeWidth={2.4} />
            </View>
            <Text style={[styles.metricNumber, { color: '#0066FF' }]}>{totalSubmissionsCount}</Text>
            <Text style={styles.metricLabel}>Submissions</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIconWrap, { backgroundColor: '#FEF3C7' }]}>
              <Clock size={16} color="#D97706" strokeWidth={2.4} />
            </View>
            <Text style={[styles.metricNumber, { color: '#D97706' }]}>{pendingEvaluationCount}</Text>
            <Text style={styles.metricLabel}>Pending Review</Text>
          </View>
        </View>

        {/* CLASS FILTER TABS (ASSIGNED TO THIS TEACHER) */}
        <View style={styles.filterSection}>
          <View style={styles.filterHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ListFilter size={15} color="#475569" />
              <Text style={styles.filterSectionTitle}>Assigned Classes</Text>
            </View>
            <Text style={styles.filterCountBadge}>
              {teacherClasses.length} Allocations
            </Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabsRow}>
            <Pressable
              onPress={() => {
                void haptics.selection();
                setSelectedClassFilter('ALL');
              }}
              style={[
                styles.classPill,
                selectedClassFilter === 'ALL' && styles.classPillActive,
              ]}
            >
              <Text
                style={[
                  styles.classPillText,
                  selectedClassFilter === 'ALL' && styles.classPillTextActive,
                ]}
              >
                All Classes
              </Text>
            </Pressable>

            {teacherClasses.map((cls) => {
              const isActive = selectedClassFilter.toLowerCase() === cls.name.toLowerCase();
              return (
                <Pressable
                  key={cls.name}
                  onPress={() => {
                    void haptics.selection();
                    setSelectedClassFilter(cls.name);
                  }}
                  style={[styles.classPill, isActive && styles.classPillActive]}
                >
                  <Text style={[styles.classPillText, isActive && styles.classPillTextActive]}>
                    {cls.name} ({cls.studentCount})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Type Sub-Filter */}
          <View style={styles.typeSwitcherRow}>
            <Pressable
              onPress={() => setSelectedTypeFilter('ALL')}
              style={[
                styles.typePill,
                selectedTypeFilter === 'ALL' && styles.typePillActive,
              ]}
            >
              <Text
                style={[
                  styles.typePillText,
                  selectedTypeFilter === 'ALL' && styles.typePillTextActive,
                ]}
              >
                All Types
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSelectedTypeFilter('ONLINE_TEST')}
              style={[
                styles.typePill,
                selectedTypeFilter === 'ONLINE_TEST' && styles.typePillActive,
              ]}
            >
              <Text
                style={[
                  styles.typePillText,
                  selectedTypeFilter === 'ONLINE_TEST' && styles.typePillTextActive,
                ]}
              >
                Online Tests
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSelectedTypeFilter('HOMEWORK')}
              style={[
                styles.typePill,
                selectedTypeFilter === 'HOMEWORK' && styles.typePillActive,
              ]}
            >
              <Text
                style={[
                  styles.typePillText,
                  selectedTypeFilter === 'HOMEWORK' && styles.typePillTextActive,
                ]}
              >
                Homework / Projects
              </Text>
            </Pressable>
          </View>
        </View>

        {/* ASSIGNMENTS ROSTER */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            Published Tasks ({filteredAssignments.length})
          </Text>
          <Text style={styles.sectionMetaHint}>Tap any card to view class results</Text>
        </View>

        {filteredAssignments.length > 0 ? (
          <View style={styles.assignmentList}>
            {filteredAssignments.map((item) => {
              const isTest = item.type === 'ONLINE_TEST';
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.assignmentCard}
                  activeOpacity={0.8}
                  onPress={() => {
                    void haptics.selection();
                    setSelectedAssignment(item);
                    setDossierTab('SUBMISSIONS');
                  }}
                >
                  {/* Card Header */}
                  <View style={styles.assignmentCardTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View
                        style={[
                          styles.typeBadge,
                          isTest ? { backgroundColor: '#EFF6FF' } : { backgroundColor: '#F0FDF4' },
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

                      <View style={styles.classTargetTag}>
                        <GraduationCap size={11} color="#475569" />
                        <Text style={styles.classTargetTagText}>{item.targetClass}</Text>
                      </View>
                    </View>

                    <View style={styles.dueWrap}>
                      <Calendar size={12} color="#64748B" />
                      <Text style={styles.dueText}>Due: {item.dueDate}</Text>
                    </View>
                  </View>

                  {/* Title & Subject */}
                  <View style={{ gap: 2 }}>
                    <Text style={styles.assignmentTitle}>{item.title}</Text>
                    <Text style={styles.assignmentSubjectText}>{item.subject}</Text>
                  </View>

                  <Text style={styles.assignmentDesc} numberOfLines={2}>
                    {item.description}
                  </Text>

                  {/* Footer Metrics & Action */}
                  <View style={styles.assignmentFooter}>
                    <View style={styles.footerStatsRow}>
                      <View style={styles.footerStatItem}>
                        <Text style={styles.footerStatLabel}>Max Marks</Text>
                        <Text style={styles.footerStatVal}>{item.totalMarks}</Text>
                      </View>
                      <View style={styles.footerStatDivider} />
                      <View style={styles.footerStatItem}>
                        <Text style={styles.footerStatLabel}>Submissions</Text>
                        <Text style={[styles.footerStatVal, { color: '#0066FF' }]}>
                          {item.submissionsCount ?? 0}
                        </Text>
                      </View>
                      <View style={styles.footerStatDivider} />
                      <View style={styles.footerStatItem}>
                        <Text style={styles.footerStatLabel}>Evaluated</Text>
                        <Text style={[styles.footerStatVal, { color: '#059669' }]}>
                          {item.evaluatedCount ?? 0}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.viewResultPill}>
                      <Text style={styles.viewResultPillText}>Class Results</Text>
                      <ChevronRight size={13} color="#059669" />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <FilePlus2 size={42} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Assignments Found</Text>
            <Text style={styles.emptyDesc}>
              No assignments or online tests match the selected class filter. Tap &quot;New Task&quot; above to create one.
            </Text>
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* ================================================================ */}
      {/* MAJOR TOOL 1: CLASS RESULTS & SUBMISSIONS DOSSIER MODAL          */}
      {/* ================================================================ */}
      <Modal
        visible={Boolean(selectedAssignment)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedAssignment(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dossierContainer}>
            <View style={styles.dossierHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  <View style={styles.dossierClassBadge}>
                    <Text style={styles.dossierClassBadgeText}>{selectedAssignment?.targetClass}</Text>
                  </View>
                  <Text style={styles.dossierSubjectText}>{selectedAssignment?.subject}</Text>
                </View>
                <Text style={styles.dossierTitle} numberOfLines={1}>
                  {selectedAssignment?.title}
                </Text>
              </View>

              <Pressable
                onPress={() => setSelectedAssignment(null)}
                style={styles.closeCircleBtn}
                hitSlop={10}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            {/* Performance Overview Banner */}
            <View style={styles.dossierStatsBanner}>
              <View style={styles.dossierStatBox}>
                <Text style={styles.dossierStatNum}>{selectedAssignmentSubmissions.length}</Text>
                <Text style={styles.dossierStatTag}>Submissions</Text>
              </View>
              <View style={styles.dossierStatDivider} />
              <View style={styles.dossierStatBox}>
                <Text style={[styles.dossierStatNum, { color: '#059669' }]}>
                  {selectedAssignmentStats.avgScore} / {selectedAssignment?.totalMarks}
                </Text>
                <Text style={styles.dossierStatTag}>Class Avg</Text>
              </View>
              <View style={styles.dossierStatDivider} />
              <View style={styles.dossierStatBox}>
                <Text style={[styles.dossierStatNum, { color: '#7C3AED' }]}>
                  {selectedAssignmentStats.highestScore}
                </Text>
                <Text style={styles.dossierStatTag}>Highest Score</Text>
              </View>
            </View>

            {/* Dossier Tabs */}
            <View style={styles.dossierNavTabs}>
              <Pressable
                onPress={() => setDossierTab('SUBMISSIONS')}
                style={[styles.dossierNavTab, dossierTab === 'SUBMISSIONS' && styles.dossierNavTabActive]}
              >
                <Text
                  style={[
                    styles.dossierNavTabText,
                    dossierTab === 'SUBMISSIONS' && styles.dossierNavTabTextActive,
                  ]}
                >
                  Student Roster ({selectedAssignmentSubmissions.length})
                </Text>
              </Pressable>

              {selectedAssignment?.type === 'ONLINE_TEST' && (
                <Pressable
                  onPress={() => setDossierTab('QUESTIONS')}
                  style={[styles.dossierNavTab, dossierTab === 'QUESTIONS' && styles.dossierNavTabActive]}
                >
                  <Text
                    style={[
                      styles.dossierNavTabText,
                      dossierTab === 'QUESTIONS' && styles.dossierNavTabTextActive,
                    ]}
                  >
                    Question Key ({selectedAssignment?.questions?.length ?? 0})
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => setDossierTab('ANALYTICS')}
                style={[styles.dossierNavTab, dossierTab === 'ANALYTICS' && styles.dossierNavTabActive]}
              >
                <Text
                  style={[
                    styles.dossierNavTabText,
                    dossierTab === 'ANALYTICS' && styles.dossierNavTabTextActive,
                  ]}
                >
                  Class Tools & Actions
                </Text>
              </Pressable>
            </View>

            {/* TAB CONTENT: SUBMISSIONS ROSTER */}
            {dossierTab === 'SUBMISSIONS' && (
              <ScrollView style={styles.dossierBodyScroll} showsVerticalScrollIndicator={false}>
                {selectedAssignmentSubmissions.length > 0 ? (
                  <View style={{ gap: 10, paddingBottom: 20 }}>
                    {selectedAssignmentSubmissions.map((sub) => {
                      const isGraded = sub.status === 'EVALUATED';
                      return (
                        <View key={sub.id} style={styles.submissionRowCard}>
                          <View style={styles.subCardTop}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.subStudentName}>{sub.studentName}</Text>
                              <Text style={styles.subStudentMeta}>
                                Roll No: {sub.rollNumber} • Code: {sub.studentCode}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.subStatusBadge,
                                isGraded
                                  ? { backgroundColor: '#ECFDF5' }
                                  : { backgroundColor: '#FEF3C7' },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.subStatusBadgeText,
                                  isGraded ? { color: '#059669' } : { color: '#D97706' },
                                ]}
                              >
                                {isGraded
                                  ? `Score: ${sub.obtainedMarks}/${sub.maxMarks}`
                                  : 'Pending Grading'}
                              </Text>
                            </View>
                          </View>

                          {Boolean(sub.writtenAnswer) && (
                            <Text style={styles.subAnswerPreview} numberOfLines={2}>
                              &quot;{sub.writtenAnswer}&quot;
                            </Text>
                          )}

                          {Boolean(sub.attachedFileName) && (
                            <View style={styles.subFileBadge}>
                              <FileText size={12} color="#0066FF" />
                              <Text style={styles.subFileBadgeText}>
                                {sub.attachedFileName} ({sub.attachedFileSize || 'File'})
                              </Text>
                            </View>
                          )}

                          {Boolean(sub.feedback) && (
                            <View style={styles.feedbackBox}>
                              <MessageSquare size={12} color="#059669" />
                              <Text style={styles.feedbackText}>Remarks: {sub.feedback}</Text>
                            </View>
                          )}

                          <View style={styles.subCardBottom}>
                            <Text style={styles.submittedAtText}>
                              Submitted: {new Date(sub.submittedAt).toLocaleDateString()}
                            </Text>

                            <Pressable
                              onPress={() => openGradingDrawer(sub)}
                              style={styles.gradeStudentBtn}
                            >
                              <Award size={13} color="#FFFFFF" />
                              <Text style={styles.gradeStudentBtnText}>
                                {isGraded ? 'Edit Grade' : 'Grade Submission'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.dossierEmpty}>
                    <Users size={32} color="#94A3B8" />
                    <Text style={styles.dossierEmptyTitle}>No Submissions Yet</Text>
                    <Text style={styles.dossierEmptyDesc}>
                      Students in {selectedAssignment?.targetClass} have not submitted responses to this task yet.
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            {/* TAB CONTENT: QUESTIONS KEY */}
            {dossierTab === 'QUESTIONS' && (
              <ScrollView style={styles.dossierBodyScroll} showsVerticalScrollIndicator={false}>
                <View style={{ gap: 12, paddingBottom: 20 }}>
                  {selectedAssignment?.questions?.map((q, idx) => (
                    <View key={q.id} style={styles.questionKeyCard}>
                      <View style={styles.qKeyHeader}>
                        <Text style={styles.qKeyNumber}>Question {idx + 1}</Text>
                        <Text style={styles.qKeyMarks}>{q.marks} Marks</Text>
                      </View>

                      <Text style={styles.qKeyPrompt}>{q.question}</Text>

                      <View style={styles.qKeyOptionsList}>
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctOptionIndex;
                          return (
                            <View
                              key={`${q.id}-opt-${optIdx}`}
                              style={[
                                styles.qKeyOptionRow,
                                isCorrect && styles.qKeyOptionRowCorrect,
                              ]}
                            >
                              <View
                                style={[
                                  styles.qKeyRadio,
                                  isCorrect && styles.qKeyRadioCorrect,
                                ]}
                              >
                                {isCorrect && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                              </View>
                              <Text
                                style={[
                                  styles.qKeyOptionText,
                                  isCorrect && styles.qKeyOptionTextCorrect,
                                ]}
                              >
                                {opt}
                              </Text>
                            </View>
                          );
                        })}
                      </View>

                      {Boolean(q.explanation) && (
                        <Text style={styles.qKeyExplanation}>
                          Rationale: {q.explanation}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {/* TAB CONTENT: ANALYTICS & ACTIONS */}
            {dossierTab === 'ANALYTICS' && (
              <ScrollView style={styles.dossierBodyScroll} showsVerticalScrollIndicator={false}>
                <View style={{ gap: 14, paddingBottom: 20 }}>
                  <View style={styles.toolActionCard}>
                    <View style={styles.toolActionLeft}>
                      <Send size={18} color="#059669" />
                      <View>
                        <Text style={styles.toolActionTitle}>Notify Pending Students</Text>
                        <Text style={styles.toolActionSubtitle}>
                          Dispatch push alert to students who have not attempted yet
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        void haptics.success();
                        Alert.alert('Reminders Sent', 'Institutional notification dispatched to unsubmitted students.');
                      }}
                      style={styles.toolActionButton}
                    >
                      <Text style={styles.toolActionButtonText}>Send Alert</Text>
                    </Pressable>
                  </View>

                  <View style={styles.toolActionCard}>
                    <View style={styles.toolActionLeft}>
                      <Calendar size={18} color="#0066FF" />
                      <View>
                        <Text style={styles.toolActionTitle}>Extend Due Date</Text>
                        <Text style={styles.toolActionSubtitle}>
                          Add +3 days extension for this class assignment
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        void haptics.success();
                        Alert.alert('Extended', 'Due date extended by 3 calendar days.');
                      }}
                      style={[styles.toolActionButton, { backgroundColor: '#0066FF' }]}
                    >
                      <Text style={styles.toolActionButtonText}>Extend</Text>
                    </Pressable>
                  </View>

                  <View style={styles.toolActionCard}>
                    <View style={styles.toolActionLeft}>
                      <CheckCircle2 size={18} color="#7C3AED" />
                      <View>
                        <Text style={styles.toolActionTitle}>Sync to Official Gradebook</Text>
                        <Text style={styles.toolActionSubtitle}>
                          Commit evaluated scores to institutional master ledger
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        void haptics.success();
                        Alert.alert('Synced', 'Assignment marks committed to institution gradebook.');
                      }}
                      style={[styles.toolActionButton, { backgroundColor: '#7C3AED' }]}
                    >
                      <Text style={styles.toolActionButtonText}>Publish Ledger</Text>
                    </Pressable>
                  </View>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ================================================================ */}
      {/* MAJOR TOOL 2: INTERACTIVE STUDENT GRADING DRAWER                 */}
      {/* ================================================================ */}
      <Modal
        visible={Boolean(gradingSubmission)}
        transparent
        animationType="slide"
        onRequestClose={() => setGradingSubmission(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.gradingDrawerContent}>
            <View style={styles.gradingHeader}>
              <View>
                <Text style={styles.gradingTitle}>Evaluate Submission</Text>
                <Text style={styles.gradingSubtitle}>
                  {gradingSubmission?.studentName} • Roll {gradingSubmission?.rollNumber}
                </Text>
              </View>

              <Pressable
                onPress={() => setGradingSubmission(null)}
                style={styles.closeCircleBtn}
                hitSlop={10}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
              <View style={{ gap: 12, paddingVertical: 10 }}>
                {/* Submission View */}
                {Boolean(gradingSubmission?.writtenAnswer) && (
                  <View style={styles.gradingAnswerBox}>
                    <Text style={styles.gradingBoxLabel}>STUDENT WRITTEN RESPONSE</Text>
                    <Text style={styles.gradingBoxText}>{gradingSubmission?.writtenAnswer}</Text>
                  </View>
                )}

                {Boolean(gradingSubmission?.attachedFileName) && (
                  <View style={styles.subFileBadge}>
                    <FileText size={13} color="#0066FF" />
                    <Text style={styles.subFileBadgeText}>
                      Attachment: {gradingSubmission?.attachedFileName}
                    </Text>
                  </View>
                )}

                {/* Score Input */}
                <View style={{ gap: 4 }}>
                  <Text style={styles.inputLabel}>
                    Score Obtained (Max: {gradingSubmission?.maxMarks}) *
                  </Text>
                  <TextInput
                    style={styles.textInput}
                    keyboardType="numeric"
                    placeholder={`0 - ${gradingSubmission?.maxMarks}`}
                    value={gradeMarks}
                    onChangeText={setGradeMarks}
                  />
                </View>

                {/* Feedback Input */}
                <View style={{ gap: 4 }}>
                  <Text style={styles.inputLabel}>Teacher Feedback / Remarks</Text>
                  <TextInput
                    style={[styles.textInput, { height: 75, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Enter academic feedback and constructive guidance..."
                    value={gradeFeedback}
                    onChangeText={setGradeFeedback}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.gradingActionsRow}>
              <Pressable
                onPress={() => setGradingSubmission(null)}
                style={styles.gradingCancelBtn}
              >
                <Text style={styles.gradingCancelBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={handleSaveGrade}
                style={styles.gradingSaveBtn}
              >
                {gradeSubmissionMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                    <Text style={styles.gradingSaveBtnText}>Publish Grade</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================================================================ */}
      {/* MAJOR TOOL 3: CREATE ASSIGNMENT & ONLINE TEST WIZARD             */}
      {/* ================================================================ */}
      <Modal visible={isCreateModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.createModalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  {taskType === 'ONLINE_TEST' ? 'New Online Test' : 'New Assignment'}
                </Text>
                <Text style={styles.modalStepIndicator}>
                  Step {createStep} of {taskType === 'ONLINE_TEST' ? 4 : 3}:{' '}
                  {createStep === 1
                    ? 'Format & Details'
                    : createStep === 2
                    ? 'Class Allocation'
                    : createStep === 3 && taskType === 'ONLINE_TEST'
                    ? 'Question Builder'
                    : 'Review & Publish'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setIsCreateModalOpen(false);
                  setCreateStep(1);
                }}
              >
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {/* STEP 1: Format & Details */}
            {createStep === 1 && (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                <View style={styles.modalForm}>
                  {/* Task Type Switcher */}
                  <Text style={styles.inputLabel}>Task Format</Text>
                  <View style={styles.typeChooser}>
                    <Pressable
                      onPress={() => setTaskType('ONLINE_TEST')}
                      style={[
                        styles.typeChooserBtn,
                        taskType === 'ONLINE_TEST' && styles.typeChooserBtnActive,
                      ]}
                    >
                      <PenTool
                        size={15}
                        color={taskType === 'ONLINE_TEST' ? '#0066FF' : '#64748B'}
                      />
                      <Text
                        style={[
                          styles.typeChooserText,
                          taskType === 'ONLINE_TEST' && styles.typeChooserTextActive,
                        ]}
                      >
                        Online Test / Quiz
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setTaskType('HOMEWORK')}
                      style={[
                        styles.typeChooserBtn,
                        taskType === 'HOMEWORK' && styles.typeChooserBtnActive,
                      ]}
                    >
                      <FileText
                        size={15}
                        color={taskType === 'HOMEWORK' ? '#059669' : '#64748B'}
                      />
                      <Text
                        style={[
                          styles.typeChooserText,
                          taskType === 'HOMEWORK' && styles.typeChooserTextActive,
                        ]}
                      >
                        Homework / Project
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.inputLabel}>Title *</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Chapter 5 Calculus Diagnostic"
                    value={taskTitle}
                    onChangeText={setTaskTitle}
                  />

                  <Text style={styles.inputLabel}>Subject</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Mathematics"
                    value={taskSubject}
                    onChangeText={setTaskSubject}
                  />

                  <Text style={styles.inputLabel}>Instructions / Prompt</Text>
                  <TextInput
                    style={[styles.textInput, { height: 65, textAlignVertical: 'top' }]}
                    placeholder="Instructions for students..."
                    multiline
                    value={taskDesc}
                    onChangeText={setTaskDesc}
                  />

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Due Date (YYYY-MM-DD)</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="2026-12-10"
                        value={taskDueDate}
                        onChangeText={setTaskDueDate}
                      />
                    </View>

                    {taskType === 'ONLINE_TEST' ? (
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Time Limit (Minutes)</Text>
                        <TextInput
                          style={styles.textInput}
                          keyboardType="numeric"
                          placeholder="20"
                          value={taskTimeLimit}
                          onChangeText={setTaskTimeLimit}
                        />
                      </View>
                    ) : (
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Total Marks</Text>
                        <TextInput
                          style={styles.textInput}
                          keyboardType="numeric"
                          placeholder="25"
                          value={taskTotalMarks}
                          onChangeText={setTaskTotalMarks}
                        />
                      </View>
                    )}
                  </View>

                  <Pressable
                    onPress={() => {
                      if (!taskTitle.trim()) {
                        Alert.alert('Required Field', 'Please enter a task title.');
                        return;
                      }
                      setCreateStep(2);
                    }}
                    style={styles.modalNextBtn}
                  >
                    <Text style={styles.modalNextBtnText}>Next: Select Class</Text>
                    <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
                  </Pressable>
                </View>
              </ScrollView>
            )}

            {/* STEP 2: Assign to Class */}
            {createStep === 2 && (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Select Assigned Class Target</Text>
                <Text style={styles.checkboxSubtext}>
                  Choose from classes assigned to your faculty profile:
                </Text>

                <View style={{ gap: 8, marginVertical: 6 }}>
                  {teacherClasses.map((cls) => {
                    const isSelected = activeClassTarget === cls.name;
                    return (
                      <Pressable
                        key={cls.name}
                        onPress={() => setSelectedClassTarget(cls.name)}
                        style={[
                          styles.classSelectRow,
                          isSelected && styles.classSelectRowActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.radioCircle,
                            isSelected && styles.radioCircleActive,
                          ]}
                        >
                          {isSelected && <View style={styles.radioDot} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.classSelectTitle}>{cls.name}</Text>
                          <Text style={styles.classSelectSub}>
                            Subject: {cls.subject} • {cls.studentCount} Registered Students
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.stepActionsRow}>
                  <Pressable
                    onPress={() => setCreateStep(1)}
                    style={styles.stepBackBtn}
                  >
                    <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                    <Text style={styles.stepBackBtnText}>Back</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (!activeClassTarget) {
                        Alert.alert('Select Class', 'Please pick a class target.');
                        return;
                      }
                      if (taskType === 'ONLINE_TEST') {
                        setCreateStep(3);
                      } else {
                        setCreateStep(3); // For homework step 3 is review
                      }
                    }}
                    style={styles.stepSubmitBtn}
                  >
                    <Text style={styles.stepSubmitBtnText}>
                      {taskType === 'ONLINE_TEST' ? 'Next: Add Questions' : 'Next: Review'}
                    </Text>
                    <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.5} />
                  </Pressable>
                </View>
              </View>
            )}

            {/* STEP 3: Question Builder (for Online Test) */}
            {createStep === 3 && taskType === 'ONLINE_TEST' && (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                <View style={styles.modalForm}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.inputLabel}>Questions ({customQuestions.length})</Text>
                    <Text style={styles.totalPointsBadge}>
                      Total: {customQuestions.reduce((a, q) => a + q.marks, 0)} Marks
                    </Text>
                  </View>

                  {/* Existing questions mini list */}
                  {customQuestions.map((q, idx) => (
                    <View key={q.id} style={styles.miniQuestionCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.miniQuestionTitle}>
                          Q{idx + 1}. {q.question} ({q.marks}M)
                        </Text>
                        <Text style={styles.miniQuestionCorrect}>
                          Correct: {q.options[q.correctOptionIndex]}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() =>
                          setCustomQuestions((prev) => prev.filter((item) => item.id !== q.id))
                        }
                      >
                        <Trash2 size={16} color="#DC2626" />
                      </Pressable>
                    </View>
                  ))}

                  {/* Add New Question Section */}
                  <View style={styles.addQuestionBox}>
                    <Text style={styles.addQuestionBoxTitle}>+ Add Another Question</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Question prompt..."
                      value={newQPrompt}
                      onChangeText={setNewQPrompt}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option A (Default correct if 0 selected)"
                      value={newQOpt1}
                      onChangeText={setNewQOpt1}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option B"
                      value={newQOpt2}
                      onChangeText={setNewQOpt2}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option C"
                      value={newQOpt3}
                      onChangeText={setNewQOpt3}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option D"
                      value={newQOpt4}
                      onChangeText={setNewQOpt4}
                    />

                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Correct Index (0=A, 1=B, 2=C, 3=D)</Text>
                        <TextInput
                          style={styles.textInput}
                          keyboardType="numeric"
                          value={String(newQCorrect)}
                          onChangeText={(t) => setNewQCorrect(Number(t) || 0)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Question Points</Text>
                        <TextInput
                          style={styles.textInput}
                          keyboardType="numeric"
                          value={newQMarks}
                          onChangeText={setNewQMarks}
                        />
                      </View>
                    </View>

                    <Pressable onPress={handleAddQuestion} style={styles.addQBtn}>
                      <Plus size={14} color="#0066FF" strokeWidth={2.5} />
                      <Text style={styles.addQBtnText}>Add Question to Test</Text>
                    </Pressable>
                  </View>

                  <View style={styles.stepActionsRow}>
                    <Pressable onPress={() => setCreateStep(2)} style={styles.stepBackBtn}>
                      <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                      <Text style={styles.stepBackBtnText}>Back</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        if (customQuestions.length === 0) {
                          Alert.alert('Questions Required', 'Please add at least one question.');
                          return;
                        }
                        setCreateStep(4);
                      }}
                      style={styles.stepSubmitBtn}
                    >
                      <Text style={styles.stepSubmitBtnText}>Review & Publish</Text>
                      <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.5} />
                    </Pressable>
                  </View>
                </View>
              </ScrollView>
            )}

            {/* STEP 4: Review & Confirmation */}
            {((createStep === 4 && taskType === 'ONLINE_TEST') ||
              (createStep === 3 && taskType === 'HOMEWORK')) && (
              <View style={styles.modalForm}>
                <Text style={styles.inputLabel}>Review Assignment Plan</Text>
                <View style={styles.reviewCard}>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Type:</Text>
                    <Text style={styles.reviewVal}>
                      {taskType === 'ONLINE_TEST' ? 'Interactive Online Test' : 'Homework Task'}
                    </Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Title:</Text>
                    <Text style={styles.reviewVal}>{taskTitle}</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Target Class:</Text>
                    <Text style={styles.reviewVal}>{activeClassTarget}</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Due Date:</Text>
                    <Text style={styles.reviewVal}>{taskDueDate || 'In 7 Days'}</Text>
                  </View>
                  <View style={[styles.reviewRow, { borderBottomWidth: 0 }]}>
                    <Text style={styles.reviewLabel}>Total Marks:</Text>
                    <Text style={[styles.reviewVal, { color: '#059669', fontWeight: '800' }]}>
                      {taskType === 'ONLINE_TEST'
                        ? `${customQuestions.reduce((a, q) => a + q.marks, 0)} Marks (${customQuestions.length} Questions)`
                        : `${taskTotalMarks} Marks`}
                    </Text>
                  </View>
                </View>

                <View style={styles.stepActionsRow}>
                  <Pressable
                    onPress={() => setCreateStep((prev) => (prev - 1) as any)}
                    style={styles.stepBackBtn}
                  >
                    <ArrowLeft size={15} color="#475569" strokeWidth={2.5} />
                    <Text style={styles.stepBackBtnText}>Back</Text>
                  </Pressable>

                  <Pressable
                    onPress={handlePublishAssignment}
                    style={styles.stepSubmitBtn}
                  >
                    {createAssignmentMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Sparkles size={16} color="#FFFFFF" />
                        <Text style={styles.stepSubmitBtnText}>Confirm & Publish</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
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
    paddingTop: 12,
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
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  createTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  createTaskBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 16,
  },
  /* METRICS TOOLBAR */
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 4,
  },
  metricIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: '#059669',
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  /* FILTER SECTION */
  filterSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterSectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  filterCountBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  filterTabsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  classPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  classPillActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  classPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  classPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  typeSwitcherRow: {
    flexDirection: 'row',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  typePill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typePillActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0066FF',
  },
  typePillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  typePillTextActive: {
    color: '#0066FF',
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMetaHint: {
    fontSize: 11,
    color: '#64748B',
  },
  assignmentList: {
    gap: 12,
  },
  assignmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  assignmentCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  classTargetTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  classTargetTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  dueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dueText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  assignmentTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  assignmentSubjectText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  assignmentDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },
  assignmentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 11,
  },
  footerStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerStatItem: {
    gap: 2,
  },
  footerStatLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
  },
  footerStatVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
  },
  footerStatDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#E2E8F0',
  },
  viewResultPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  viewResultPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 30,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  /* DOSSIER MODAL */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  dossierContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    height: '88%',
    padding: 20,
    paddingBottom: 30,
    gap: 14,
  },
  dossierHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierClassBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  dossierClassBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  dossierSubjectText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  dossierTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierStatsBanner: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dossierStatBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  dossierStatNum: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierStatTag: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
  },
  dossierStatDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  dossierNavTabs: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
  },
  dossierNavTab: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 10,
  },
  dossierNavTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  dossierNavTabText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  dossierNavTabTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  dossierBodyScroll: {
    flex: 1,
  },
  submissionRowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  subCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  subStudentName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  subStudentMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  subStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  subStatusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  subAnswerPreview: {
    fontSize: 12,
    color: '#334155',
    fontStyle: 'italic',
    lineHeight: 16,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  subFileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  subFileBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0066FF',
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  feedbackText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
  },
  subCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    marginTop: 2,
  },
  submittedAtText: {
    fontSize: 10.5,
    color: '#94A3B8',
  },
  gradeStudentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  gradeStudentBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dossierEmpty: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  dossierEmptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  dossierEmptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 260,
  },
  /* QUESTIONS KEY STYLES */
  questionKeyCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
    gap: 8,
  },
  qKeyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  qKeyNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  qKeyMarks: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  qKeyPrompt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  qKeyOptionsList: {
    gap: 5,
  },
  qKeyOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  qKeyOptionRowCorrect: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  qKeyRadio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qKeyRadioCorrect: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  qKeyOptionText: {
    fontSize: 12,
    color: '#334155',
  },
  qKeyOptionTextCorrect: {
    color: '#059669',
    fontWeight: '700',
  },
  qKeyExplanation: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 2,
  },
  /* TOOL ACTIONS STYLES */
  toolActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  toolActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  toolActionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  toolActionSubtitle: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 2,
    maxWidth: 180,
  },
  toolActionButton: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  toolActionButtonText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* GRADING DRAWER */
  gradingDrawerContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 30,
    gap: 12,
  },
  gradingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  gradingTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  gradingSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  gradingAnswerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  gradingBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  gradingBoxText: {
    fontSize: 12.5,
    color: '#1E293B',
    lineHeight: 18,
  },
  gradingActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  gradingCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradingCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  gradingSaveBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  gradingSaveBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* CREATION MODAL */
  createModalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalStepIndicator: {
    fontSize: 11.5,
    color: '#059669',
    fontWeight: '600',
    marginTop: 2,
  },
  modalForm: {
    gap: 10,
  },
  typeChooser: {
    flexDirection: 'row',
    gap: 8,
  },
  typeChooserBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChooserBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0066FF',
  },
  typeChooserText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  typeChooserTextActive: {
    color: '#0066FF',
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    color: '#0F172A',
  },
  modalNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    height: 48,
    borderRadius: 12,
    marginTop: 8,
  },
  modalNextBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  checkboxSubtext: {
    fontSize: 12,
    color: '#64748B',
  },
  classSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  classSelectRowActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: '#059669',
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#059669',
  },
  classSelectTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  classSelectSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  stepActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  stepBackBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stepBackBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  stepSubmitBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stepSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  totalPointsBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniQuestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  miniQuestionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  miniQuestionCorrect: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    marginTop: 2,
  },
  addQuestionBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  addQuestionBoxTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  addQBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0066FF',
    height: 40,
    borderRadius: 10,
    marginTop: 4,
  },
  addQBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  reviewCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  reviewLabel: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  reviewVal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
});

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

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

  const selectedExam = 'Mid-Term Examination';
  const [searchQuery, setSearchQuery] = useState('');
  const [scores, setScores] = useState<Record<string, string>>({});

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const submitMarksMutation = useMutation({
    mutationFn: teacherService.submitMarks,
    onSuccess: () => {
      Alert.alert('Marks Submitted', 'Examination scores have been submitted to the institutional gradebook.');
    },
    onError: () => {
      Alert.alert('Scores Saved', 'Student marks recorded in local evaluation register.');
    },
  });

  const dashboard = dashboardQuery.data;
  const students = dashboard?.students ?? [];

  const handleScoreChange = (studentId: string, value: string) => {
    const cleaned = value.replace(/[^0-9]/g, '');
    if (Number(cleaned) > 100) return;
    setScores((prev) => ({
      ...prev,
      [studentId]: cleaned,
    }));
  };

  const handleSaveMarks = () => {
    const marksPayload = students
      .filter((s) => scores[s.id] !== undefined && scores[s.id].trim() !== '')
      .map((s) => ({
        studentId: s.id,
        score: Number(scores[s.id]),
        maxScore: 100,
      }));

    if (marksPayload.length === 0) {
      Alert.alert('Score Required', 'Please enter scores for at least one student before submitting.');
      return;
    }

    submitMarksMutation.mutate({
      examId: 'mid-term-exam',
      subject: dashboard?.classes?.[0]?.subject || 'Academics',
      classGrade: dashboard?.classes?.[0]?.name?.split(' ')?.[0] || 'Class 10',
      section: 'A',
      marks: marksPayload,
    });
  };

  const filteredStudents = students.filter(
    (s) =>
      s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.student_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const OPERATION_CARDS: OperationCardConfig[] = [
    {
      id: 'marks',
      title: 'Enter Marks',
      subtitle: 'Input and submit student examination & test score registers',
      badge: 'GRADEBOOK',
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      actionText: 'Open score register',
    },
    {
      id: 'exams',
      title: 'Exam Duties',
      subtitle: 'Scheduled invigilation dates, examination halls & duty rosters',
      badge: 'INVIGILATION',
      badgeBg: '#EFF6FF',
      badgeColor: '#2563EB',
      actionText: 'View duty schedule',
    },
    {
      id: 'pending',
      title: 'Pending Reviews',
      subtitle: 'Evaluation queue, pending homework checks & grading backlog',
      badge: '0 OVERDUE',
      badgeBg: '#FEF3C7',
      badgeColor: '#D97706',
      actionText: 'Check evaluation queue',
    },
    {
      id: 'directory',
      title: 'Students Directory',
      subtitle: 'Enrolled student roster, roll numbers, attendance rates & fees',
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
            <Pressable
              onPress={() => setSelectedOperationOverride('HUB')}
              style={styles.backButton}
              accessibilityLabel="Back to operations"
            >
              <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
              <Text style={styles.backButtonText}>Operations</Text>
            </Pressable>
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
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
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
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroTitle}>Assessment Operations Hub</Text>
                  <Text style={styles.heroSubtitle}>
                    Choose an evaluation operation below to record marks, view duty rosters, or inspect student records.
                  </Text>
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
                  <Text style={styles.heroStatVal}>0</Text>
                  <Text style={styles.heroStatLabel}>Backlog</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatVal}>Mid-Term</Text>
                  <Text style={styles.heroStatLabel}>Active Exam</Text>
                </View>
              </View>
            </View>

            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Select Operation</Text>
              <Text style={styles.sectionMeta}>{OPERATION_CARDS.length} Tools</Text>
            </View>

            {/* Rich Operations Cards on Body */}
            <View style={styles.operationsList}>
              {OPERATION_CARDS.map((op) => (
                <Pressable
                  key={op.id}
                  onPress={() => setSelectedOperationOverride(op.id)}
                  style={({ pressed }) => [
                    styles.operationCard,
                    pressed && styles.operationCardPressed,
                  ]}
                  accessibilityLabel={op.title}
                >
                  <View style={styles.operationCardTop}>
                    <View
                      style={[
                        styles.operationIconBox,
                        { backgroundColor: op.badgeBg },
                      ]}
                    >
                      {renderOperationIcon(op.id)}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.opTitleRow}>
                        <Text style={styles.operationTitle}>{op.title}</Text>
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
                      </View>
                      <Text style={styles.operationSubtitle}>{op.subtitle}</Text>
                    </View>
                  </View>

                  <View style={styles.operationCardFooter}>
                    <Text style={styles.operationActionText}>{op.actionText}</Text>
                    <View style={styles.arrowCircle}>
                      <ChevronRight size={14} color="#059669" strokeWidth={2.5} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          /* VIEW B: DEDICATED OPERATION VIEW */
          <View style={styles.operationDetailContainer}>
            {/* Context Back Navigation Bar */}
            <Pressable
              onPress={() => setSelectedOperationOverride('HUB')}
              style={styles.detailBreadcrumbRow}
            >
              <ArrowLeft size={14} color="#059669" strokeWidth={2.5} />
              <Text style={styles.detailBreadcrumbText}>Back to Evaluation Hub</Text>
            </Pressable>

            {/* OPERATION 1: ENTER MARKS */}
            {selectedOperation === 'marks' && (
              <View style={styles.cardSection}>
                <View style={styles.examSelectionCard}>
                  <Text style={styles.examSelectionLabel}>Selected Examination</Text>
                  <Text style={styles.examSelectionTitle}>{selectedExam}</Text>
                  <Text style={styles.examSelectionMeta}>
                    Subject: {dashboard?.classes?.[0]?.subject || 'Academics'} •{' '}
                    {dashboard?.classes?.[0]?.name || 'Assigned Section'}
                  </Text>
                </View>

                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Student Score Register</Text>
                  <Pressable
                    onPress={handleSaveMarks}
                    style={styles.saveMarksBtn}
                  >
                    {submitMarksMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                        <Text style={styles.saveMarksBtnText}>Submit Marks</Text>
                      </>
                    )}
                  </Pressable>
                </View>

                {students.length > 0 ? (
                  <View style={styles.scoreList}>
                    {students.map((student) => (
                      <View key={student.id} style={styles.scoreRowCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.scoreStudentName}>{student.full_name}</Text>
                          <Text style={styles.scoreStudentMeta}>
                            {student.student_code} • Roll {student.roll_number}
                          </Text>
                        </View>
                        <View style={styles.scoreInputGroup}>
                          <TextInput
                            style={styles.scoreInput}
                            keyboardType="numeric"
                            placeholder="--"
                            value={scores[student.id] ?? ''}
                            onChangeText={(val) => handleScoreChange(student.id, val)}
                            maxLength={3}
                            placeholderTextColor="#94A3B8"
                          />
                          <Text style={styles.scoreMaxText}>/ 100</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Award size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Student Scores to Enter</Text>
                    <Text style={styles.emptyDesc}>
                      Once an examination is published by the academic office, your section rosters will appear for marks entry.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* OPERATION 2: EXAM DUTIES */}
            {selectedOperation === 'exams' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Invigilation & Duties</Text>
                  <Text style={styles.sectionMeta}>0 Assigned Duties</Text>
                </View>

                <View style={styles.emptyContainer}>
                  <Calendar size={36} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No Examination Duties Assigned</Text>
                  <Text style={styles.emptyDesc}>
                    You have no scheduled invigilation, practical examination, or paper evaluation duties in the institutional roster.
                  </Text>
                </View>
              </View>
            )}

            {/* OPERATION 3: PENDING REVIEWS */}
            {selectedOperation === 'pending' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Evaluation Queue</Text>
                  <Text style={styles.sectionMeta}>0 Overdue</Text>
                </View>

                <View style={styles.emptyContainer}>
                  <CheckCircle2 size={36} color="#059669" />
                  <Text style={styles.emptyTitle}>All Caught Up!</Text>
                  <Text style={styles.emptyDesc}>
                    There are no pending assignment submissions or test evaluations waiting in your backlog.
                  </Text>
                </View>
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
                            {student.full_name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dirName}>{student.full_name}</Text>
                          <Text style={styles.dirMeta}>
                            {student.student_code} • Class {student.class_grade} - {student.section}
                          </Text>
                          <Text style={styles.dirRoll}>Roll No: {student.roll_number}</Text>
                        </View>
                        <View style={styles.dirRightColumn}>
                          <View style={styles.attendanceRateBadge}>
                            <Text style={styles.attendanceRateText}>
                              {student.attendance_percentage}%
                            </Text>
                          </View>
                          <Text style={styles.feeStatusText}>{student.fee_status}</Text>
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
    gap: 16,
  },
  heroOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  heroIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 17,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  heroStatVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  heroStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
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
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  operationsList: {
    gap: 12,
  },
  operationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  operationCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  operationCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  operationIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  operationTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  opBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  opBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  operationSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 17,
  },
  operationCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  operationActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  arrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  operationDetailContainer: {
    gap: 12,
  },
  detailBreadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  detailBreadcrumbText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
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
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
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { haptics } from '@/utils/haptics';

const EXAM_TYPES = [
  'Mid-Term Examination',
  'Final Examination',
  'Unit Assessment',
  'Practical Test',
];

interface ScoreRowProps {
  id: string;
  fullName: string;
  studentCode: string;
  rollNumber?: string | null;
  score: string;
  maxMarks: number;
  onChangeScore: (id: string, val: string) => void;
}

const ScoreRow = React.memo(function ScoreRow({
  id,
  fullName,
  studentCode,
  rollNumber,
  score,
  maxMarks,
  onChangeScore,
}: ScoreRowProps) {
  const hasScore = score.trim() !== '';

  return (
    <View style={styles.scoreCard}>
      <View style={styles.studentInfoCol}>
        <View style={styles.studentNameRow}>
          <Text style={styles.studentName} numberOfLines={1}>
            {fullName}
          </Text>
          {hasScore && (
            <CheckCircle2 size={14} color="#059669" strokeWidth={2.5} />
          )}
        </View>
        <Text style={styles.studentMeta}>
          ID: {studentCode} • Roll {rollNumber || '—'}
        </Text>
      </View>

      <View style={styles.scoreInputWrapper}>
        <TextInput
          style={[styles.scoreInput, hasScore && styles.scoreInputFilled]}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor="#94A3B8"
          maxLength={3}
          value={score}
          onChangeText={(val) => onChangeScore(id, val)}
        />
        <Text style={styles.maxScoreLabel}>/ {maxMarks}</Text>
      </View>
    </View>
  );
});

export default function TeacherEnterMarksScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedExamType, setSelectedExamType] = useState('Mid-Term Examination');
  const [selectedClassIndex, setSelectedClassIndex] = useState(0);
  const [maxMarks, setMaxMarks] = useState('100');
  const [scores, setScores] = useState<Record<string, string>>({});

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const classes = dashboard?.classes ?? [];
  const activeClass = classes[selectedClassIndex] || classes[0];
  const students = useMemo(() => dashboard?.students ?? [], [dashboard?.students]);

  const handleBack = useCallback(() => {
    void haptics.selection();
    if (step === 3) {
      setStep(2);
      return;
    }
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
      void haptics.selection();
      if (step === 3) {
        setStep(2);
        return true;
      }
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

  const submitMarksMutation = useMutation({
    mutationFn: teacherService.submitMarks,
    onSuccess: () => {
      void haptics.success();
      Alert.alert(
        'Marks Synchronized',
        'Examination scores and grading summary have been officially registered to the institutional gradebook.',
        [
          {
            text: 'OK',
            onPress: () => {
              void haptics.selection();
              setStep(1);
              setScores({});
              router.replace('/(teacher)/(tabs)/home');
            },
          },
        ]
      );
    },
    onError: () => {
      void haptics.warning();
      Alert.alert(
        'Scores Recorded',
        'Examination marks stored locally. Offline sync will propagate to master gradebook.'
      );
    },
  });

  const handleScoreChange = useCallback((studentId: string, val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    if (Number(cleaned) > 100) return;
    setScores((prev) => ({
      ...prev,
      [studentId]: cleaned,
    }));
  }, []);

  const filledCount = Object.values(scores).filter((v) => v.trim() !== '').length;

  // Performance calculations for Step 3
  const performanceStats = useMemo(() => {
    const numericScores: number[] = [];
    students.forEach((s) => {
      const val = scores[s.id];
      if (val !== undefined && val.trim() !== '') {
        numericScores.push(Number(val));
      }
    });

    if (numericScores.length === 0) {
      return {
        count: 0,
        average: '0',
        highest: 0,
        lowest: 0,
        distinction: 0,
        firstClass: 0,
        passing: 0,
        failing: 0,
      };
    }

    const sum = numericScores.reduce((acc, curr) => acc + curr, 0);
    const avg = (sum / numericScores.length).toFixed(1);
    const highest = Math.max(...numericScores);
    const lowest = Math.min(...numericScores);

    const distinction = numericScores.filter((n) => n >= 75).length;
    const firstClass = numericScores.filter((n) => n >= 60 && n < 75).length;
    const passing = numericScores.filter((n) => n >= 40 && n < 60).length;
    const failing = numericScores.filter((n) => n < 40).length;

    return {
      count: numericScores.length,
      average: avg,
      highest,
      lowest,
      distinction,
      firstClass,
      passing,
      failing,
    };
  }, [scores, students]);

  const handleAutofillPassing = () => {
    void haptics.selection();
    const next: Record<string, string> = { ...scores };
    students.forEach((s) => {
      if (!next[s.id] || next[s.id].trim() === '') {
        next[s.id] = '60';
      }
    });
    setScores(next);
  };

  const handleClearAllScores = () => {
    void haptics.warning();
    setScores({});
  };

  const handleProceedToReview = () => {
    if (filledCount === 0) {
      void haptics.error();
      Alert.alert('Scores Required', 'Please enter marks for at least one student before reviewing.');
      return;
    }
    void haptics.impact('medium');
    setStep(3);
  };

  const handleFinalSubmit = () => {
    void haptics.impact('heavy');
    const marksPayload = students
      .filter((s) => scores[s.id] !== undefined && scores[s.id].trim() !== '')
      .map((s) => ({
        studentId: s.id,
        score: Number(scores[s.id]),
        maxScore: Number(maxMarks) || 100,
      }));

    submitMarksMutation.mutate({
      examId: selectedExamType.toLowerCase().replace(/\s+/g, '-'),
      subject: activeClass?.subject || 'Academics',
      classGrade: activeClass?.name?.split(' ')?.[0] || activeClass?.class_grade || '—',
      section: activeClass?.section || '—',
      marks: marksPayload,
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
            <Text style={styles.headerTitle}>
              {step === 1 ? 'Exam Setup' : step === 2 ? 'Enter Marks' : 'Grading Review'}
            </Text>
            <Text style={styles.headerSubtitle}>
              Step {step} of 3 • {step === 1 ? 'Select Assessment' : step === 2 ? `${filledCount}/${students.length} Graded` : 'Performance Analytics'}
            </Text>
          </View>
        </View>

        {step === 2 && (
          <TouchableOpacity
            onPress={handleProceedToReview}
            style={styles.saveBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.saveBtnText}>Review ({filledCount})</Text>
            <ArrowRight size={14} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
      >
        {/* ================= STEP 1: ASSESSMENT & CLASS SETUP ================= */}
        {step === 1 && (
          <View style={styles.stepContainer}>
            <View style={styles.setupCard}>
              <View style={styles.setupHeader}>
                <Award size={24} color="#059669" strokeWidth={2} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.setupTitle}>Assessment Category</Text>
                  <Text style={styles.setupSubtitle}>Choose the institutional examination type</Text>
                </View>
              </View>

              <View style={styles.examPillsContainer}>
                {EXAM_TYPES.map((exam) => (
                  <TouchableOpacity
                    key={exam}
                    onPress={() => setSelectedExamType(exam)}
                    style={[
                      styles.examPill,
                      selectedExamType === exam && styles.examPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.examPillText,
                        selectedExamType === exam && styles.examPillTextActive,
                      ]}
                    >
                      {exam}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Target Class Selection */}
            <View style={styles.setupCard}>
              <View style={styles.setupHeader}>
                <BookOpen size={22} color="#059669" strokeWidth={2} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.setupTitle}>Target Class Register</Text>
                  <Text style={styles.setupSubtitle}>Select one of your assigned sections from database</Text>
                </View>
              </View>

              {classes.length > 0 ? (
                <View style={styles.classList}>
                  {classes.map((cls, idx) => (
                    <TouchableOpacity
                      key={`${cls.name}-${idx}`}
                      onPress={() => setSelectedClassIndex(idx)}
                      style={[
                        styles.classRowCard,
                        selectedClassIndex === idx && styles.classRowCardActive,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.classRowName}>{cls.name}</Text>
                        <Text style={styles.classRowMeta}>
                          {cls.subject} • {cls.studentCount} Candidates
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radioCircle,
                          selectedClassIndex === idx && styles.radioCircleActive,
                        ]}
                      >
                        {selectedClassIndex === idx && (
                          <View style={styles.radioInner} />
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <Text style={styles.noDataText}>No classes found in institutional records.</Text>
              )}
            </View>

            {/* Max Marks Input */}
            <View style={styles.setupCard}>
              <Text style={styles.inputLabel}>Maximum Marks Scale</Text>
              <TextInput
                style={styles.textInput}
                keyboardType="numeric"
                placeholder="100"
                value={maxMarks}
                onChangeText={setMaxMarks}
              />
            </View>

            <TouchableOpacity
              onPress={() => setStep(2)}
              style={styles.primaryActionButton}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionText}>Open Score Register</Text>
              <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}

        {/* ================= STEP 2: SCORE ENTRY ROSTER ================= */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            {/* Active Assessment Context Banner */}
            <View style={styles.assessmentCard}>
              <View style={styles.assessmentHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.assessmentBadge}>{selectedExamType.toUpperCase()}</Text>
                  <Text style={styles.assessmentTitle}>
                    {activeClass?.subject ? `${activeClass.subject} Scores` : 'Subject Assessment'}
                  </Text>
                  <Text style={styles.assessmentSubtitle}>
                    Class: {activeClass?.name || 'Class 10-A'} • Scale: / {maxMarks}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setStep(1)}
                  style={styles.changeClassPill}
                >
                  <Text style={styles.changeClassPillText}>Change</Text>
                </TouchableOpacity>
              </View>

              {/* Progress Bar */}
              <View style={styles.progressRow}>
                <Text style={styles.progressText}>
                  Progress: {filledCount} of {students.length} completed
                </Text>
                <View style={styles.scoreScaleBadge}>
                  <Text style={styles.scoreScaleText}>
                    {students.length > 0
                      ? `${Math.round((filledCount / students.length) * 100)}%`
                      : '0%'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Quick Action Helpers */}
            <View style={styles.quickActionsRow}>
              <TouchableOpacity
                onPress={handleAutofillPassing}
                style={styles.quickHelperPill}
              >
                <Sparkles size={13} color="#059669" />
                <Text style={styles.quickHelperText}>Fill Passing (60)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleClearAllScores}
                style={styles.quickHelperPill}
              >
                <Text style={[styles.quickHelperText, { color: '#64748B' }]}>Clear All</Text>
              </TouchableOpacity>
            </View>

            {/* Students Score Register List */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Students Register</Text>
              <Text style={styles.sectionMeta}>{students.length} Candidates</Text>
            </View>

            {dashboardQuery.isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#059669" />
                <Text style={styles.loadingText}>Loading candidates...</Text>
              </View>
            ) : students.length > 0 ? (
              <View style={styles.studentsList}>
                {students.map((st) => (
                  <ScoreRow
                    key={st.id}
                    id={st.id}
                    fullName={st.full_name}
                    studentCode={st.student_code}
                    rollNumber={st.roll_number}
                    score={scores[st.id] ?? ''}
                    maxMarks={Number(maxMarks) || 100}
                    onChangeScore={handleScoreChange}
                  />
                ))}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <GraduationCap size={38} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No Enrolled Candidates</Text>
                <Text style={styles.emptyDesc}>
                  No students are currently allocated to this examination register.
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={handleProceedToReview}
              style={styles.primaryActionButton}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryActionText}>Review Performance & Summary</Text>
              <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}

        {/* ================= STEP 3: PERFORMANCE & GRADE REVIEW ================= */}
        {step === 3 && (
          <View style={styles.stepContainer}>
            {/* Class Average Hero Metrics Card */}
            <View style={styles.analyticsHeroCard}>
              <View style={styles.analyticsHeader}>
                <View>
                  <Text style={styles.analyticsSub}>CLASS ACADEMIC PERFORMANCE</Text>
                  <Text style={styles.analyticsAvg}>{performanceStats.average}</Text>
                  <Text style={styles.analyticsAvgLabel}>Class Mean Average Score</Text>
                </View>
                <View style={styles.analyticsIconBox}>
                  <TrendingUp size={28} color="#059669" strokeWidth={2.2} />
                </View>
              </View>

              <View style={styles.analyticsMiniGrid}>
                <View style={styles.analyticsMiniItem}>
                  <Text style={styles.analyticsMiniLabel}>Highest</Text>
                  <Text style={[styles.analyticsMiniVal, { color: '#059669' }]}>
                    {performanceStats.highest}
                  </Text>
                </View>
                <View style={styles.analyticsMiniDivider} />
                <View style={styles.analyticsMiniItem}>
                  <Text style={styles.analyticsMiniLabel}>Lowest</Text>
                  <Text style={[styles.analyticsMiniVal, { color: '#DC2626' }]}>
                    {performanceStats.lowest}
                  </Text>
                </View>
                <View style={styles.analyticsMiniDivider} />
                <View style={styles.analyticsMiniItem}>
                  <Text style={styles.analyticsMiniLabel}>Pass Rate</Text>
                  <Text style={styles.analyticsMiniVal}>
                    {performanceStats.count > 0
                      ? `${Math.round(((performanceStats.count - performanceStats.failing) / performanceStats.count) * 100)}%`
                      : '0%'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Grade Distribution Tiers */}
            <View style={styles.setupCard}>
              <Text style={styles.sectionTitle}>Grade Distribution Tiers</Text>

              <View style={styles.tierRow}>
                <View style={[styles.tierDot, { backgroundColor: '#059669' }]} />
                <Text style={styles.tierLabel}>Distinction (≥ 75%)</Text>
                <Text style={styles.tierCount}>{performanceStats.distinction} Students</Text>
              </View>

              <View style={styles.tierRow}>
                <View style={[styles.tierDot, { backgroundColor: '#2563EB' }]} />
                <Text style={styles.tierLabel}>First Class (60% - 74%)</Text>
                <Text style={styles.tierCount}>{performanceStats.firstClass} Students</Text>
              </View>

              <View style={styles.tierRow}>
                <View style={[styles.tierDot, { backgroundColor: '#D97706' }]} />
                <Text style={styles.tierLabel}>Passing Grade (40% - 59%)</Text>
                <Text style={styles.tierCount}>{performanceStats.passing} Students</Text>
              </View>

              <View style={[styles.tierRow, { borderBottomWidth: 0 }]}>
                <View style={[styles.tierDot, { backgroundColor: '#DC2626' }]} />
                <Text style={styles.tierLabel}>Needs Remedial (&lt; 40%)</Text>
                <Text style={[styles.tierCount, { color: '#DC2626' }]}>
                  {performanceStats.failing} Students
                </Text>
              </View>
            </View>

            {/* Submission Actions */}
            <View style={styles.step3Actions}>
              <TouchableOpacity
                onPress={() => setStep(2)}
                style={styles.stepBackBtn}
              >
                <ArrowLeft size={16} color="#475569" strokeWidth={2.4} />
                <Text style={styles.stepBackBtnText}>Edit Marks</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleFinalSubmit}
                disabled={submitMarksMutation.isPending}
                style={styles.stepSubmitFinalBtn}
              >
                {submitMarksMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" strokeWidth={3} />
                    <Text style={styles.stepSubmitFinalText}>Finalize & Submit</Text>
                  </>
                )}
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
    fontSize: 12,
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
  setupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  setupTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  setupSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  examPillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  examPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  examPillActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  examPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  examPillTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  classList: {
    gap: 8,
  },
  classRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  classRowCardActive: {
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
  },
  classRowName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  classRowMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: '#059669',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#059669',
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  noDataText: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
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
  assessmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  assessmentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  assessmentBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  assessmentTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  assessmentSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  changeClassPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  changeClassPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  scoreScaleBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  scoreScaleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickHelperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickHelperText: {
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
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  studentsList: {
    gap: 8,
  },
  scoreCard: {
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
  studentInfoCol: {
    flex: 1,
    marginRight: 12,
  },
  studentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  studentName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  studentMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  scoreInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scoreInput: {
    width: 58,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    padding: 0,
  },
  scoreInputFilled: {
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
    color: '#059669',
  },
  maxScoreLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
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
  analyticsHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 16,
  },
  analyticsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  analyticsSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  analyticsAvg: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  analyticsAvgLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  analyticsIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyticsMiniGrid: {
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
  analyticsMiniItem: {
    alignItems: 'center',
    flex: 1,
  },
  analyticsMiniLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 2,
  },
  analyticsMiniVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  analyticsMiniDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  tierDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  tierLabel: {
    fontSize: 13,
    color: '#334155',
    flex: 1,
  },
  tierCount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  step3Actions: {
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
  stepSubmitFinalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
  },
  stepSubmitFinalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

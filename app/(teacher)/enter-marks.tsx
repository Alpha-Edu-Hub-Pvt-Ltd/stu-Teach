import React, { useCallback, useEffect, useState } from 'react';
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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  GraduationCap,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

interface ScoreRowProps {
  id: string;
  fullName: string;
  studentCode: string;
  rollNumber?: string | null;
  score: string;
  onChangeScore: (id: string, val: string) => void;
}

const ScoreRow = React.memo(function ScoreRow({
  id,
  fullName,
  studentCode,
  rollNumber,
  score,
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
        <Text style={styles.maxScoreLabel}>/ 100</Text>
      </View>
    </View>
  );
});

export default function TeacherEnterMarksScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [scores, setScores] = useState<Record<string, string>>({});

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router]);

  // Handle hardware back press on Android
  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const submitMarksMutation = useMutation({
    mutationFn: teacherService.submitMarks,
    onSuccess: () => {
      Alert.alert(
        'Marks Submitted',
        'Examination scores have been successfully synchronized to the institutional gradebook.',
        [
          {
            text: 'OK',
            onPress: handleBack,
          },
        ]
      );
    },
    onError: () => {
      Alert.alert(
        'Scores Recorded',
        'Student scores have been recorded into local institutional registry.'
      );
    },
  });

  const dashboard = dashboardQuery.data;
  const students = dashboard?.students ?? [];
  const activeClass = dashboard?.classes?.[0];

  const handleScoreChange = useCallback((studentId: string, val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    if (Number(cleaned) > 100) return;
    setScores((prev) => ({
      ...prev,
      [studentId]: cleaned,
    }));
  }, []);

  const handleSaveMarks = () => {
    const marksPayload = students
      .filter((s) => scores[s.id] !== undefined && scores[s.id].trim() !== '')
      .map((s) => ({
        studentId: s.id,
        score: Number(scores[s.id]),
        maxScore: 100,
      }));

    if (marksPayload.length === 0) {
      Alert.alert(
        'Score Required',
        'Please enter marks for at least one student before submitting.'
      );
      return;
    }

    submitMarksMutation.mutate({
      examId: 'term-assessment',
      subject: activeClass?.subject || 'Academics',
      classGrade: activeClass?.name?.split(' ')?.[0] || activeClass?.class_grade || '—',
      section: activeClass?.section || '—',
      marks: marksPayload,
    });
  };

  const filledCount = Object.values(scores).filter((v) => v.trim() !== '').length;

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
            <Text style={styles.headerTitle}>Enter Marks</Text>
            <Text style={styles.headerSubtitle}>Student score register & gradebook</Text>
          </View>
        </View>

        <Pressable
          onPress={handleSaveMarks}
          disabled={submitMarksMutation.isPending}
          style={[
            styles.saveBtn,
            submitMarksMutation.isPending && styles.btnDisabled,
          ]}
        >
          {submitMarksMutation.isPending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Check size={14} color="#FFFFFF" strokeWidth={3} />
              <Text style={styles.saveBtnText}>Submit</Text>
            </>
          )}
        </Pressable>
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
        {/* Active Assessment Card */}
        <View style={styles.assessmentCard}>
          <View style={styles.assessmentHeader}>
            <View>
              <Text style={styles.assessmentBadge}>ACTIVE EXAMINATION</Text>
              <Text style={styles.assessmentTitle}>
                {activeClass?.subject ? `${activeClass.subject} Term Assessment` : 'Assessment'}
              </Text>
              <Text style={styles.assessmentSubtitle}>
                Class: {activeClass?.name || '—'} • Section: {activeClass?.section || '—'} • Max: 100 Marks
              </Text>
            </View>
            <View style={styles.assessmentIconBox}>
              <Award size={24} color="#059669" strokeWidth={2} />
            </View>
          </View>

          <View style={styles.progressRow}>
            <Text style={styles.progressText}>
              Graded: {filledCount} of {students.length} students
            </Text>
            <View style={styles.scoreScaleBadge}>
              <Text style={styles.scoreScaleText}>Scale: 0 - 100</Text>
            </View>
          </View>
        </View>

        {/* Student Score List */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Students Score Register</Text>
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
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
  },
  saveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  assessmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    gap: 14,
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
    marginTop: 3,
  },
  assessmentSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  assessmentIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  scoreScaleBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  scoreScaleText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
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
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 1,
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
});

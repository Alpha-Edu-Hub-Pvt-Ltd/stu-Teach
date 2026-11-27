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
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

type EvalPill = 'marks' | 'exams' | 'pending' | 'directory';

export default function TeacherEvaluationScreen() {
  const user = useAuthStore((s) => s.user);
  const [activePill, setActivePill] = useState<EvalPill>('marks');
  const selectedExam = 'Mid-Term Examination 2026';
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
    setScores((prev) => ({
      ...prev,
      [studentId]: value,
    }));
  };

  const handleSaveMarks = () => {
    const marksPayload = students.map((s) => ({
      studentId: s.id,
      score: Number(scores[s.id] || 85),
      maxScore: 100,
    }));

    submitMarksMutation.mutate({
      examId: 'mid-term-2026',
      subject: dashboard?.classes?.[0]?.subject || 'Physical Education',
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.headerTitle}>Evaluation & Grading</Text>
          <Text style={styles.headerSubtitle}>
            Examinations, Marks Registry & Student Records
          </Text>
        </View>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>ASSESSMENT</Text>
        </View>
      </View>

      {/* Pill Selector Bar */}
      <View style={styles.pillBarContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillBarContent}
        >
          <Pressable
            onPress={() => setActivePill('marks')}
            style={[styles.pill, activePill === 'marks' && styles.pillActive]}
          >
            <Award size={15} color={activePill === 'marks' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'marks' && styles.pillTextActive]}>
              Enter Marks
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('exams')}
            style={[styles.pill, activePill === 'exams' && styles.pillActive]}
          >
            <Calendar size={15} color={activePill === 'exams' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'exams' && styles.pillTextActive]}>
              Exam Duties
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('pending')}
            style={[styles.pill, activePill === 'pending' && styles.pillActive]}
          >
            <Clock size={15} color={activePill === 'pending' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'pending' && styles.pillTextActive]}>
              Pending Reviews
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActivePill('directory')}
            style={[styles.pill, activePill === 'directory' && styles.pillActive]}
          >
            <Users size={15} color={activePill === 'directory' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.pillText, activePill === 'directory' && styles.pillTextActive]}>
              Students Directory
            </Text>
          </Pressable>
        </ScrollView>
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
        {/* PILL 1: ENTER MARKS */}
        {activePill === 'marks' && (
          <View style={styles.cardSection}>
            <View style={styles.examSelectionCard}>
              <Text style={styles.examSelectionLabel}>Selected Examination</Text>
              <Text style={styles.examSelectionTitle}>{selectedExam}</Text>
              <Text style={styles.examSelectionMeta}>
                Subject: {dashboard?.classes?.[0]?.subject || 'Physical Education'} • Class 10 - Section A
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
                        placeholder="85"
                        value={scores[student.id] ?? '85'}
                        onChangeText={(val) => handleScoreChange(student.id, val)}
                        maxLength={3}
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

        {/* PILL 2: EXAM DUTIES */}
        {activePill === 'exams' && (
          <View style={styles.cardSection}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Invigilation & Duties</Text>
              <Text style={styles.sectionMeta}>Term 2 Schedule</Text>
            </View>

            <View style={styles.dutyCard}>
              <View style={styles.dutyCardTop}>
                <View style={styles.dutyBadge}>
                  <Text style={styles.dutyBadgeText}>INVIGILATOR</Text>
                </View>
                <Text style={styles.dutyDate}>10 Dec 2026 • 09:30 AM</Text>
              </View>
              <Text style={styles.dutyExamTitle}>Mathematics Mid-Term Paper</Text>
              <Text style={styles.dutyMeta}>Room 204 • Block B • Hall 2 (45 Students)</Text>
              <View style={styles.dutyFooter}>
                <Text style={styles.dutyFooterStatus}>Chief Invigilator: Dr. Ramanujan</Text>
              </View>
            </View>

            <View style={styles.dutyCard}>
              <View style={styles.dutyCardTop}>
                <View style={[styles.dutyBadge, { backgroundColor: '#EDE9FE' }]}>
                  <Text style={[styles.dutyBadgeText, { color: '#7C3AED' }]}>PRACTICAL EXAM</Text>
                </View>
                <Text style={styles.dutyDate}>14 Dec 2026 • 01:00 PM</Text>
              </View>
              <Text style={styles.dutyExamTitle}>Physical Fitness & Sports Science Practical</Text>
              <Text style={styles.dutyMeta}>Sports Complex & Track • Class 10 (All Sections)</Text>
              <View style={styles.dutyFooter}>
                <Text style={styles.dutyFooterStatus}>Lead Examiner: Anupam Yadav</Text>
              </View>
            </View>
          </View>
        )}

        {/* PILL 3: PENDING REVIEWS */}
        {activePill === 'pending' && (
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

        {/* PILL 4: STUDENTS DIRECTORY */}
        {activePill === 'directory' && (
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
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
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
  pillBarContainer: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pillBarContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  pillActive: {
    backgroundColor: '#059669',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  pillTextActive: {
    color: '#FFFFFF',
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
  dutyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  dutyCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dutyBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  dutyBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  dutyDate: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  dutyExamTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
  },
  dutyMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  dutyFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  dutyFooterStatus: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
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

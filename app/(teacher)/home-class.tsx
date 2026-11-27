import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  GraduationCap,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherHomeClassScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [attendanceRecords, setAttendanceRecords] = useState<
    Record<string, 'present' | 'absent' | 'late'>
  >({});

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const students = dashboard?.students ?? [];
  const homeroom =
    dashboard?.assignedHomeroom ||
    dashboard?.teacher?.academic_duties?.homeroomClass ||
    'Not assigned';

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

  const handleToggleAttendance = (
    studentId: string,
    status: 'present' | 'absent' | 'late'
  ) => {
    setAttendanceRecords((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const handleSubmitAttendance = () => {
    const totalMarked = Object.keys(attendanceRecords).length;
    Alert.alert(
      'Attendance Saved',
      `Attendance recorded for ${totalMarked} students in Home Class.`
    );
  };

  const presentCount = Object.values(attendanceRecords).filter((s) => s === 'present').length;
  const absentCount = Object.values(attendanceRecords).filter((s) => s === 'absent').length;
  const lateCount = Object.values(attendanceRecords).filter((s) => s === 'late').length;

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
            <Text style={styles.headerTitle}>Home Class</Text>
            <Text style={styles.headerSubtitle}>Homeroom attendance & roll call</Text>
          </View>
        </View>

        <Pressable onPress={handleSubmitAttendance} style={styles.saveBtn}>
          <Check size={14} color="#FFFFFF" strokeWidth={3} />
          <Text style={styles.saveBtnText}>Save</Text>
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

        {/* Attendance Roster */}
        <View style={styles.rosterHeader}>
          <Text style={styles.rosterTitle}>Student Roll Roster</Text>
          <Text style={styles.rosterSubtitle}>Tap P, A, or L to mark</Text>
        </View>

        {students.length > 0 ? (
          <View style={styles.studentList}>
            {students.map((student) => {
              const currentStatus = attendanceRecords[student.id] || 'present';
              return (
                <View key={student.id} style={styles.studentRollCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.studentRollName}>{student.full_name}</Text>
                    <Text style={styles.studentRollMeta}>
                      {student.student_code} • Roll {student.roll_number}
                    </Text>
                  </View>
                  <View style={styles.toggleGroup}>
                    <Pressable
                      onPress={() => handleToggleAttendance(student.id, 'present')}
                      style={[
                        styles.toggleBtn,
                        currentStatus === 'present' && styles.toggleBtnPresent,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleBtnText,
                          currentStatus === 'present' && styles.toggleBtnTextActive,
                        ]}
                      >
                        P
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleToggleAttendance(student.id, 'absent')}
                      style={[
                        styles.toggleBtn,
                        currentStatus === 'absent' && styles.toggleBtnAbsent,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleBtnText,
                          currentStatus === 'absent' && styles.toggleBtnTextActive,
                        ]}
                      >
                        A
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleToggleAttendance(student.id, 'late')}
                      style={[
                        styles.toggleBtn,
                        currentStatus === 'late' && styles.toggleBtnLate,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleBtnText,
                          currentStatus === 'late' && styles.toggleBtnTextActive,
                        ]}
                      >
                        L
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Users size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Students in Home Class</Text>
            <Text style={styles.emptyDesc}>
              Student roll records will appear once homeroom roster is configured in database.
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
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
  },
  saveBtnText: {
    fontSize: 13,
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
  homeroomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    gap: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  homeroomTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeroomLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  homeroomTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  homeroomIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
  },
  metricItem: {
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  rosterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  rosterTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  rosterSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  studentList: {
    gap: 10,
  },
  studentRollCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
    gap: 10,
  },
  studentRollName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  studentRollMeta: {
    fontSize: 12,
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
});

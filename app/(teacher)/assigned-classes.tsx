import React, { useCallback, useEffect, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  FilePlus2,
  GraduationCap,
  Search,
  UserCheck,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherAssignedClassesScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const dashboard = dashboardQuery.data;
  const classes = dashboard?.classes ?? [];
  const students = dashboard?.students ?? [];

  const [selectedClassIndex, setSelectedClassIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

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

  const activeClass = classes[selectedClassIndex];

  const q = (searchQuery || '').trim().toLowerCase();
  const filteredStudents = students.filter((s) => {
    if (!q) return true;
    const matchesSearch =
      (s.full_name || '').toLowerCase().includes(q) ||
      (s.student_code || '').toLowerCase().includes(q);
    return matchesSearch;
  });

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
            <Text style={styles.headerTitle}>Assigned Classes</Text>
            <Text style={styles.headerSubtitle}>Allocated sections & classroom tools</Text>
          </View>
        </View>

        <View style={styles.classCountBadge}>
          <Text style={styles.classCountText}>
            {classes.length} Section{classes.length === 1 ? '' : 's'}
          </Text>
        </View>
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
        {classes.length > 0 ? (
          <>
            {/* Class Selection Pills Carousel */}
            <Text style={styles.sectionLabel}>Select Allocated Section</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.classSelectorRow}
            >
              {classes.map((cls, idx) => {
                const isSelected = idx === selectedClassIndex;
                return (
                  <Pressable
                    key={`${cls.name}-${idx}`}
                    onPress={() => setSelectedClassIndex(idx)}
                    style={[
                      styles.classPill,
                      isSelected && styles.classPillActive,
                    ]}
                  >
                    <GraduationCap
                      size={15}
                      color={isSelected ? '#FFFFFF' : '#059669'}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[
                        styles.classPillText,
                        isSelected && styles.classPillTextActive,
                      ]}
                    >
                      {cls.name}
                    </Text>
                    <View
                      style={[
                        styles.pillCountBubble,
                        isSelected && styles.pillCountBubbleActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillCountText,
                          isSelected && styles.pillCountTextActive,
                        ]}
                      >
                        {cls.studentCount}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Contextual Action Tools for Selected Class */}
            {Boolean(activeClass) && (
              <View style={styles.activeClassBox}>
                <View style={styles.activeClassHeader}>
                  <View>
                    <Text style={styles.activeClassName}>{activeClass.name}</Text>
                    <Text style={styles.activeClassSubject}>
                      Subject: {activeClass.subject || 'Academics'} • {activeClass.studentCount} Enrolled
                    </Text>
                  </View>
                </View>

                {/* Different Tools Shown at the Top of Selected Class */}
                <Text style={styles.toolsSubheading}>Classroom Operations & Actions</Text>
                <View style={styles.toolsRow}>
                  <Pressable
                    onPress={() => router.push('/(teacher)/assignments')}
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#FEF3C7' }]}>
                      <FilePlus2 size={18} color="#D97706" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Assignment</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => router.push('/(teacher)/home-class')}
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#ECFDF5' }]}>
                      <CalendarCheck size={18} color="#059669" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Attendance</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => router.push('/(teacher)/materials')}
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#EFF6FF' }]}>
                      <BookOpen size={18} color="#2563EB" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Materials</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => router.push('/(teacher)/enter-marks')}
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#F5F3FF' }]}>
                      <Award size={18} color="#7C3AED" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Marks</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Student Roster in this Class */}
            <View style={styles.rosterSectionHeader}>
              <Text style={styles.rosterTitle}>Class Student Roster</Text>
              <Text style={styles.rosterCount}>{filteredStudents.length} Students</Text>
            </View>

            <View style={styles.searchBarContainer}>
              <Search size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search student by name or code..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholderTextColor="#94A3B8"
              />
            </View>

            {filteredStudents.length > 0 ? (
              <View style={styles.studentList}>
                {filteredStudents.map((student) => (
                  <View key={student.id} style={styles.studentCard}>
                    <View style={styles.studentAvatar}>
                      <Text style={styles.studentAvatarText}>
                        {student.full_name ? student.full_name.charAt(0).toUpperCase() : 'S'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentName}>{student.full_name}</Text>
                      <Text style={styles.studentMeta}>
                        {student.student_code}
                        {student.roll_number ? ` • Roll ${student.roll_number}` : ''}
                      </Text>
                    </View>
                    <View style={styles.studentRightCol}>
                      <View style={styles.attendanceBadge}>
                        <Text style={styles.attendanceBadgeText}>
                          {student.attendance_percentage !== undefined
                            ? `${student.attendance_percentage}%`
                            : '—'}
                        </Text>
                      </View>
                      <Text style={styles.feeText}>{student.fee_status || '—'}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <UserCheck size={32} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No Students in Roster</Text>
                <Text style={styles.emptyDesc}>
                  Student records will appear once students are enrolled in this class section.
                </Text>
              </View>
            )}
          </>
        ) : (
          <View style={styles.emptyBox}>
            <GraduationCap size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Classes Assigned</Text>
            <Text style={styles.emptyDesc}>
              No teaching class sections have been allocated to your faculty profile in the database yet.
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
  classCountBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  classCountText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 14,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  classSelectorRow: {
    gap: 8,
    paddingBottom: 4,
  },
  classPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  classPillActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  classPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  classPillTextActive: {
    color: '#FFFFFF',
  },
  pillCountBubble: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pillCountBubbleActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  pillCountText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  pillCountTextActive: {
    color: '#FFFFFF',
  },
  activeClassBox: {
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
  activeClassHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeClassName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  activeClassSubject: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  toolsSubheading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  toolsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  toolBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  toolIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  rosterSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  rosterTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  rosterCount: {
    fontSize: 12.5,
    color: '#64748B',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  studentList: {
    gap: 10,
  },
  studentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
    gap: 12,
  },
  studentAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  studentName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  studentMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  studentRightCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  attendanceBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  attendanceBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  feeText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  emptyBox: {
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronRight,
  FilePlus2,
  GraduationCap,
  Heart,
  Mail,
  MapPin,
  Phone,
  Search,
  User,
  UserCheck,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { showAppAlert } from '@/store/dialogStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';
import { formatRosterFeeStatus } from '@/utils/feeStatus';

export default function TeacherAssignedClassesScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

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
      (facultyBundleQuery.data?.assigned_classes?.length ?? 0) === 0,
  });

  const dashboard = dashboardQuery.data;
  const bundle = facultyBundleQuery.data;

  const classes = useMemo(() => {
    const bundleClasses = bundle?.assigned_classes;
    const bundleRoster = bundle?.roster_students ?? [];
    if (bundleClasses && bundleClasses.length > 0) {
      return bundleClasses.map((c) => ({
        name: c.class_label || `${c.class_grade}-${c.section}`,
        class_grade: c.class_grade,
        section: c.section,
        subject: c.subjects?.[0] || (c.is_homeroom ? 'Homeroom' : '—'),
        schedule: c.is_homeroom ? 'Homeroom Class' : 'Scheduled Class',
        studentCount: bundleRoster.filter(
          (st) =>
            st.class_grade?.toLowerCase() === c.class_grade?.toLowerCase() &&
            st.section?.toUpperCase() === c.section?.toUpperCase()
        ).length,
      }));
    }
    return dashboard?.classes ?? [];
  }, [bundle, dashboard]);

  const students = useMemo(() => {
    if (bundle?.roster_students && bundle.roster_students.length > 0) {
      return bundle.roster_students as unknown as NonNullable<typeof dashboard>['students'];
    }
    return dashboard?.students ?? [];
  }, [bundle, dashboard]);

  const [selectedClassIndex, setSelectedClassIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);
  const [selectedStudent, setSelectedStudent] = useState<(typeof students)[0] | null>(null);

  const handleBack = useCallback(() => {
    setSelectedStudent((prev) => {
      if (prev) {
        return null;
      }
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(teacher)/(tabs)/home');
      }
      return null;
    });
  }, [router, setSelectedStudent]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

  const activeClass = classes[selectedClassIndex];

  const filteredStudents = useMemo(() => {
    const q = (debouncedSearchQuery || '').trim().toLowerCase();
    return students.filter((s) => {
      const matchesClass = activeClass
        ? (!activeClass.class_grade ||
            (s.class_grade || '').toLowerCase() === activeClass.class_grade.toLowerCase()) &&
          (!activeClass.section ||
            (s.section || '').toUpperCase() === activeClass.section.toUpperCase())
        : true;
      if (!matchesClass) return false;
      if (!q) return true;
      return (
        (s.full_name || '').toLowerCase().includes(q) ||
        (s.student_code || '').toLowerCase().includes(q)
      );
    });
  }, [activeClass, debouncedSearchQuery, students]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          <AnimatedPressable
            onPress={handleBack}
            scaleTo={0.88}
            haptic="selection"
            style={styles.headerBackCircle}
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
          </AnimatedPressable>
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
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={isManualRefreshing || facultyBundleQuery.isRefetching || dashboardQuery.isRefetching}
            onRefresh={async () => {
              if (!user?.userId) return;
              setIsManualRefreshing(true);
              try {
                const freshBundle = await queryClient.fetchQuery({
                  queryKey: ['faculty-bundle', user.userId, user?.tenantId],
                  queryFn: () =>
                    supabaseDataService.getFacultyBundle(user.userId, user?.tenantId, {
                      forceRefresh: true,
                    }),
                  staleTime: 0,
                });
                if (!(freshBundle?.assigned_classes?.length)) {
                  void dashboardQuery.refetch();
                }
              } finally {
                setIsManualRefreshing(false);
              }
            }}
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
                  <AnimatedPressable
                    key={`${cls.name}-${idx}`}
                    onPress={() => {
                      void haptics.selection();
                      setSelectedClassIndex(idx);
                    }}
                    scaleTo={0.94}
                    haptic="selection"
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
                  </AnimatedPressable>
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
                      Subject: {activeClass.subject || '—'} • {activeClass.studentCount} Enrolled
                    </Text>
                  </View>
                </View>

                {/* Different Tools Shown at the Top of Selected Class */}
                <Text style={styles.toolsSubheading}>Classroom Operations & Actions</Text>
                <View style={styles.toolsRow}>
                  <AnimatedPressable
                    onPress={() => router.push('/(teacher)/assignments')}
                    scaleTo={0.92}
                    haptic="medium"
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#FEF3C7' }]}>
                      <FilePlus2 size={18} color="#D97706" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Assignment</Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    onPress={() => router.push('/(teacher)/home-class')}
                    scaleTo={0.92}
                    haptic="medium"
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#ECFDF5' }]}>
                      <CalendarCheck size={18} color="#059669" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Attendance</Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    onPress={() => router.push('/(teacher)/materials')}
                    scaleTo={0.92}
                    haptic="medium"
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#EFF6FF' }]}>
                      <BookOpen size={18} color="#2563EB" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Materials</Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    onPress={() => router.push('/(teacher)/enter-marks')}
                    scaleTo={0.92}
                    haptic="medium"
                    style={styles.toolBtn}
                  >
                    <View style={[styles.toolIconBox, { backgroundColor: '#F5F3FF' }]}>
                      <Award size={18} color="#7C3AED" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.toolBtnText}>Marks</Text>
                  </AnimatedPressable>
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
              <FlatList
                data={filteredStudents}
                keyExtractor={(item) => item.id}
                scrollEnabled={false}
                initialNumToRender={12}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews={Platform.OS === 'android'}
                contentContainerStyle={styles.studentList}
                renderItem={({ item: student }) => (
                  <AnimatedPressable
                    onPress={() => {
                      void haptics.selection();
                      setSelectedStudent(student);
                    }}
                    scaleTo={0.97}
                    haptic="light"
                    style={styles.studentCard}
                  >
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
                      <ChevronRight size={16} color="#94A3B8" />
                    </View>
                  </AnimatedPressable>
                )}
              />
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

      {/* STUDENT PROFILE & ACADEMIC DOSSIER MODAL */}
      {Boolean(selectedStudent) && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedStudent(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            {/* Dossier Header */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalStudentAvatarBox}>
                <Text style={styles.modalStudentAvatarText}>
                  {selectedStudent?.full_name ? selectedStudent.full_name.charAt(0).toUpperCase() : 'S'}
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.modalStudentName}>{selectedStudent?.full_name || '—'}</Text>
                <Text style={styles.modalStudentCode}>
                  ID: {selectedStudent?.student_code || '—'} • Roll: {selectedStudent?.roll_number || '—'}
                </Text>
              </View>

              <AnimatedPressable
                onPress={() => {
                  void haptics.selection();
                  setSelectedStudent(null);
                }}
                scaleTo={0.88}
                haptic="selection"
                style={styles.modalCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </AnimatedPressable>
            </View>

            <ScrollView
              style={styles.modalScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Quick Academic Indicators */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>ATTENDANCE</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#059669' }]}>
                    {selectedStudent?.attendance_percentage !== undefined
                      ? `${selectedStudent.attendance_percentage}%`
                      : '—'}
                  </Text>
                </View>

                <View style={styles.dossierMetricDivider} />

                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>CLASS</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedStudent?.class_grade || activeClass?.name || '—'}
                  </Text>
                </View>

                <View style={styles.dossierMetricDivider} />

                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>FEES</Text>
                  {(() => {
                    const feeDisplay = formatRosterFeeStatus(
                      selectedStudent?.fee_status,
                      (selectedStudent as { fee_amount_paid?: number | null } | null)
                        ?.fee_amount_paid,
                      (selectedStudent as { fee_amount_due?: number | null } | null)
                        ?.fee_amount_due
                    );
                    return (
                      <Text
                        style={[
                          styles.dossierMetricVal,
                          { color: feeDisplay.isPaid ? '#059669' : '#D97706' },
                        ]}
                      >
                        {feeDisplay.label}
                      </Text>
                    );
                  })()}
                </View>
              </View>

              {/* Guardian & Emergency Contacts */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Family & Guardian Records</Text>

                <View style={styles.dossierRow}>
                  <User size={15} color="#64748B" />
                  <Text style={styles.dossierRowLabel}>Parent / Guardian</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.parent_name || '—'}</Text>
                </View>

                <View style={styles.dossierRow}>
                  <Phone size={15} color="#059669" />
                  <Text style={styles.dossierRowLabel}>Phone</Text>
                  {selectedStudent?.parent_phone ? (
                    <TouchableOpacity
                      onPress={() => {
                        const phone = selectedStudent.parent_phone;
                        if (phone) {
                          void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() =>
                            showAppAlert('Dialer Unavailable', 'Unable to open phone dialer on this device.')
                          );
                        }
                      }}
                      style={styles.phoneCallPill}
                    >
                      <Text style={styles.phoneCallText}>{selectedStudent.parent_phone}</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.dossierRowVal}>—</Text>
                  )}
                </View>

                <View style={styles.dossierRow}>
                  <Mail size={15} color="#64748B" />
                  <Text style={styles.dossierRowLabel}>Parent Email</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.parent_email || '—'}</Text>
                </View>

                <View style={[styles.dossierRow, { borderBottomWidth: 0 }]}>
                  <Phone size={15} color="#DC2626" />
                  <Text style={styles.dossierRowLabel}>Emergency</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.emergency_contact || '—'}</Text>
                </View>
              </View>

              {/* Personal Attributes */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Personal Attributes</Text>

                <View style={styles.dossierRow}>
                  <Calendar size={15} color="#64748B" />
                  <Text style={styles.dossierRowLabel}>Date of Birth</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.dob || '—'}</Text>
                </View>

                <View style={styles.dossierRow}>
                  <User size={15} color="#64748B" />
                  <Text style={styles.dossierRowLabel}>Gender</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.gender || '—'}</Text>
                </View>

                <View style={styles.dossierRow}>
                  <Heart size={15} color="#DC2626" />
                  <Text style={styles.dossierRowLabel}>Blood Group</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.blood_group || '—'}</Text>
                </View>

                <View style={[styles.dossierRow, { borderBottomWidth: 0 }]}>
                  <MapPin size={15} color="#64748B" />
                  <Text style={styles.dossierRowLabel}>Residential Address</Text>
                  <Text style={styles.dossierRowVal}>{selectedStudent?.address || '—'}</Text>
                </View>
              </View>
            </ScrollView>

            <AnimatedPressable
              onPress={() => {
                void haptics.selection();
                setSelectedStudent(null);
              }}
              scaleTo={0.96}
              haptic="selection"
              style={styles.modalDoneBtn}
            >
              <Text style={styles.modalDoneBtnText}>Done</Text>
            </AnimatedPressable>
          </View>
        </View>
      </Modal>
      )}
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: 32,
    paddingHorizontal: 20,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 20,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalStudentAvatarBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalStudentAvatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#059669',
  },
  modalStudentName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalStudentCode: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    marginTop: 16,
    marginBottom: 12,
  },
  dossierMetricsCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  dossierMetricItem: {
    alignItems: 'center',
    flex: 1,
  },
  dossierMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  dossierMetricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  dossierSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  dossierSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  dossierRowLabel: {
    fontSize: 13,
    color: '#64748B',
    flex: 1,
  },
  dossierRowVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    maxWidth: '55%',
    textAlign: 'right',
  },
  phoneCallPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  phoneCallText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
  },
  modalDoneBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  modalDoneBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

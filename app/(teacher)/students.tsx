import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  ArrowLeft,
  Award,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Heart,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Search,
  Send,
  User,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { formatRosterFeeStatus } from '@/utils/feeStatus';
import { showSuccessToast } from '@/store/toastStore';
import { showAppAlert } from '@/store/dialogStore';
import { haptics } from '@/utils/haptics';

export default function TeacherStudentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [remarkInput, setRemarkInput] = useState('');
  const [showStudentResults, setShowStudentResults] = useState(false);

  const topSafeInset =
    Platform.OS === 'android'
      ? Math.max(insets.top, RNStatusBar.currentHeight ?? 0)
      : insets.top;
  const bottomSafeInset = Math.max(insets.bottom, 10);

  const handleBack = useCallback(() => {
    if (selectedStudent) {
      setSelectedStudent(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, selectedStudent]);

  // Handle hardware back press on Android
  useEffect(() => {
    const onBackPress = () => {
      if (selectedStudent) {
        setSelectedStudent(null);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, selectedStudent]);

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
      (facultyBundleQuery.data?.roster_students?.length ?? 0) === 0,
  });

  const dashboard = dashboardQuery.data;
  const bundle = facultyBundleQuery.data;
  const resolvedInstitutionId =
    bundle?.teacher?.institution_id || user?.tenantId || '';
  const teacherFullName =
    bundle?.teacher?.full_name ||
    dashboard?.teacher?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    'Faculty';

  const studentRemarksQuery = useQuery({
    queryKey: ['student-remarks', selectedStudent?.id, resolvedInstitutionId],
    queryFn: () =>
      supabaseDataService.getStudentRemarks(
        selectedStudent!.id,
        resolvedInstitutionId
      ),
    enabled: Boolean(selectedStudent?.id),
  });

  const studentResultsQuery = useQuery({
    queryKey: ['teacher-student-results', selectedStudent?.id, resolvedInstitutionId],
    queryFn: () =>
      supabaseDataService.getStudentExamResults(
        selectedStudent!.id,
        resolvedInstitutionId
      ),
    enabled: Boolean(selectedStudent?.id && showStudentResults),
  });

  const addRemarkMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!selectedStudent?.id) throw new Error('No student selected.');
      return supabaseDataService.addStudentRemark({
        studentId: selectedStudent.id,
        institutionId: resolvedInstitutionId || undefined,
        text,
        authorName: teacherFullName,
      });
    },
    onSuccess: (updatedRemarks) => {
      void haptics.success();
      setRemarkInput('');
      queryClient.setQueryData(
        ['student-remarks', selectedStudent?.id, resolvedInstitutionId],
        updatedRemarks
      );
      showSuccessToast('Remark saved to student profile');
    },
    onError: (err: unknown) => {
      void haptics.error();
      showAppAlert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save remark right now.'
      );
    },
  });
  const students = useMemo(() => {
    if (bundle?.roster_students && bundle.roster_students.length > 0) {
      return bundle.roster_students as unknown as NonNullable<
        typeof dashboard
      >['students'];
    }
    return dashboard?.students ?? [];
  }, [bundle, dashboard]);

  const filteredStudents = useMemo(() => {
    const q = (debouncedSearchQuery || '').trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        (s.full_name || '').toLowerCase().includes(q) ||
        (s.student_code || '').toLowerCase().includes(q) ||
        (s.class_grade || '').toLowerCase().includes(q)
    );
  }, [debouncedSearchQuery, students]);

  const renderStudentItem = useCallback(
    ({ item: st }: { item: (typeof students)[0] }) => (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          setShowStudentResults(false);
          setSelectedStudent(st);
        }}
        style={styles.studentCard}
      >
        <View style={styles.studentTopRow}>
          <View style={styles.avatarBox}>
            <Text style={styles.avatarText}>
              {st.full_name ? st.full_name.charAt(0).toUpperCase() : 'S'}
            </Text>
          </View>

          <View style={styles.studentInfoCol}>
            <Text style={styles.studentName} numberOfLines={1}>
              {st.full_name}
            </Text>
            <Text style={styles.studentMeta}>
              ID: {st.student_code} • Roll {st.roll_number || '—'}
            </Text>
          </View>
        </View>

        <View style={styles.studentFooter}>
          <View style={styles.footerClassBadge}>
            <GraduationCap size={13} color="#475569" />
            <Text style={styles.footerClassText}>
              Class {st.class_grade || '—'} {st.section ? `(${st.section})` : ''}
            </Text>
          </View>

          <View style={styles.studentFooterRight}>
            <View style={styles.attendanceRateBadge}>
              <UserCheck size={12} color="#059669" strokeWidth={2.5} />
              <Text style={styles.attendanceRateText}>
                {st.attendance_percentage ? `${st.attendance_percentage}%` : '—'}
              </Text>
            </View>
            <ChevronRight size={15} color="#94A3B8" />
          </View>
        </View>
      </TouchableOpacity>
    ),
    []
  );

  const keyExtractor = useCallback((item: (typeof students)[0]) => item.id, []);

  const ListHeader = useMemo(
    () => (
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Enrolled Students</Text>
        <Text style={styles.sectionMeta}>{filteredStudents.length} Matching</Text>
      </View>
    ),
    [filteredStudents.length]
  );

  const isStudentsLoading =
    (facultyBundleQuery.isLoading && !facultyBundleQuery.data) ||
    (!facultyBundleQuery.data && dashboardQuery.isLoading);

  const ListEmpty = useMemo(() => {
    if (isStudentsLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#059669" />
          <Text style={styles.loadingText}>Loading enrolled students...</Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyContainer}>
        <Users size={38} color="#94A3B8" />
        <Text style={styles.emptyTitle}>No Students Found</Text>
        <Text style={styles.emptyDesc}>
          {searchQuery.trim()
            ? `No students matching "${searchQuery}".`
            : 'No students currently enrolled in your allocated sections.'}
        </Text>
      </View>
    );
  }, [isStudentsLoading, searchQuery]);

  return (
    <View style={[styles.safeArea, { paddingBottom: bottomSafeInset }]}>
      <StatusBar style="dark" />
      {/* Top Header */}
      <View style={[styles.topHeader, { paddingTop: topSafeInset + 12 }]}>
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
            <Text style={styles.headerTitle}>Students Directory</Text>
            <Text style={styles.headerSubtitle}>Enrolled student records & contacts</Text>
          </View>
        </View>

        <View style={styles.headerCountBadge}>
          <Text style={styles.headerCountBadgeText}>
            {students.length} Total
          </Text>
        </View>
      </View>

      {/* Search Bar (kept outside FlatList to prevent Android TextInput focus loss) */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <View style={[styles.searchBar, { marginBottom: 4 }]}>
          <Search size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search students by name or code..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      <FlatList
        data={isStudentsLoading ? [] : filteredStudents}
        renderItem={renderStudentItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={<View style={{ height: 110 }} />}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={facultyBundleQuery.isRefetching || dashboardQuery.isRefetching}
            onRefresh={() => {
              void facultyBundleQuery.refetch();
              if (!(facultyBundleQuery.data?.roster_students?.length)) {
                void dashboardQuery.refetch();
              }
            }}
          />
        }
      />

      {/* FULL-SCREEN STUDENT PROFILE & REMARKS SCREEN */}
      <Modal
        visible={Boolean(selectedStudent)}
        animationType="slide"
        presentationStyle="fullScreen"
        statusBarTranslucent
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.fullProfileSafe}>
          <StatusBar style="dark" />
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Top Screen Header */}
            <View style={[styles.topHeader, { paddingTop: topSafeInset + 12 }]}>
              <View style={styles.headerLeftCol}>
                <Pressable
                  onPress={() => setSelectedStudent(null)}
                  style={styles.headerBackCircle}
                  accessibilityLabel="Back to directory"
                  hitSlop={10}
                >
                  <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
                </Pressable>
                <View style={styles.headerTitleTextGroup}>
                  <Text style={styles.headerTitle} numberOfLines={1}>
                    {selectedStudent?.full_name || 'Student Profile'}
                  </Text>
                  <Text style={styles.headerSubtitle}>
                    ID: {selectedStudent?.student_code || '—'} • Roll:{' '}
                    {selectedStudent?.roll_number || '—'}
                  </Text>
                </View>
              </View>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 14 }}
            >
              {/* Student Profile Hero Card */}
              <View style={styles.profileHeroCard}>
                <View style={styles.modalStudentAvatarBox}>
                  <Text style={styles.modalStudentAvatarText}>
                    {selectedStudent?.full_name
                      ? selectedStudent.full_name.charAt(0).toUpperCase()
                      : 'S'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalStudentName}>
                    {selectedStudent?.full_name || '—'}
                  </Text>
                  <Text style={styles.modalStudentCode}>
                    Class {selectedStudent?.class_grade || '—'}
                    {selectedStudent?.section ? `-${selectedStudent.section}` : ''} •{' '}
                    {selectedStudent?.student_code || '—'}
                  </Text>
                </View>
              </View>

              {/* Quick Teacher Actions */}
              <View style={styles.quickActionRow}>
                <Pressable
                  onPress={() => {
                    const phone = selectedStudent?.parent_phone;
                    if (phone) {
                      void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() =>
                        showAppAlert('Dialer Unavailable', 'Unable to open phone dialer on this device.')
                      );
                    } else {
                      showAppAlert('Unavailable', 'No guardian phone number on file.');
                    }
                  }}
                  style={styles.quickActionChip}
                >
                  <Phone size={15} color="#059669" />
                  <Text style={styles.quickActionText}>Call Parent</Text>
                </Pressable>

                <Pressable
                  onPress={() => setShowStudentResults((prev) => !prev)}
                  style={[
                    styles.quickActionChip,
                    showStudentResults && {
                      backgroundColor: '#EFF6FF',
                      borderColor: '#93C5FD',
                    },
                  ]}
                >
                  <Award size={15} color="#0284C7" />
                  <Text style={[styles.quickActionText, { color: '#0284C7' }]}>
                    Results
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setSelectedStudent(null);
                    router.push('/(teacher)/enter-marks');
                  }}
                  style={styles.quickActionChip}
                >
                  <ClipboardCheck size={15} color="#4F46E5" />
                  <Text style={[styles.quickActionText, { color: '#4F46E5' }]}>
                    Enter Marks
                  </Text>
                </Pressable>
              </View>

              {showStudentResults && (
                <View style={styles.dossierSectionCard}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Award size={15} color="#0284C7" />
                      <Text style={[styles.dossierSectionTitle, { marginBottom: 0 }]}>
                        Examination Results
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600' }}>
                      {studentResultsQuery.data?.length ?? 0} Subject(s)
                    </Text>
                  </View>

                  {studentResultsQuery.isLoading ? (
                    <ActivityIndicator size="small" color="#0284C7" />
                  ) : (studentResultsQuery.data?.length ?? 0) > 0 ? (
                    <View style={{ gap: 8 }}>
                      {(studentResultsQuery.data ?? []).map((res) => (
                        <View key={res.id} style={styles.resultRowCard}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.resultSubjectText}>{res.subject}</Text>
                            <Text style={styles.resultExamTitle}>{res.exam_title}</Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.resultScoreText}>
                              {res.is_absent
                                ? 'AB'
                                : `${res.marks_obtained ?? '—'} / ${res.max_marks}`}
                            </Text>
                            <Text style={styles.resultGradeText}>
                              {res.grade ? `Grade ${res.grade}` : res.status.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={{ fontSize: 12.5, color: '#64748B' }}>
                      No examination marks recorded for this student yet.
                    </Text>
                  )}
                </View>
              )}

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
                    {selectedStudent?.class_grade
                      ? `Class ${selectedStudent.class_grade}${selectedStudent.section ? `-${selectedStudent.section}` : ''}`
                      : '—'}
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
                <Text style={styles.dossierSectionTitle}>Family &amp; Guardian Records</Text>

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

              {/* Teacher Remarks History */}
              <View style={styles.dossierSectionCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                  <MessageSquarePlus size={15} color="#059669" />
                  <Text style={[styles.dossierSectionTitle, { marginBottom: 0 }]}>
                    Teacher Remarks
                  </Text>
                </View>

                {studentRemarksQuery.isLoading ? (
                  <ActivityIndicator size="small" color="#059669" />
                ) : (studentRemarksQuery.data?.length ?? 0) > 0 ? (
                  <View style={{ gap: 8 }}>
                    {(studentRemarksQuery.data ?? []).map((rem) => (
                      <View key={rem.id} style={styles.remarkHistoryItem}>
                        <Text style={styles.remarkHistoryText}>{rem.text}</Text>
                        <Text style={styles.remarkHistoryMeta}>
                          {rem.author_name} • {new Date(rem.created_at).toLocaleDateString()}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12.5, color: '#64748B' }}>
                    No teacher remarks added yet.
                  </Text>
                )}
              </View>
            </ScrollView>

            {/* Bottom Teacher Remark Input Bar */}
            <View style={[styles.remarkComposerBar, { paddingBottom: bottomSafeInset }]}>
              <TextInput
                value={remarkInput}
                onChangeText={setRemarkInput}
                placeholder="Write a teacher remark for this student..."
                placeholderTextColor="#94A3B8"
                multiline
                style={styles.remarkInputBox}
              />
              <Pressable
                disabled={addRemarkMutation.isPending || !remarkInput.trim()}
                onPress={() => {
                  const trimmed = remarkInput.trim();
                  if (trimmed) addRemarkMutation.mutate(trimmed);
                }}
                style={[
                  styles.remarkSendBtn,
                  (!remarkInput.trim() || addRemarkMutation.isPending) && { opacity: 0.5 },
                ]}
              >
                {addRemarkMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={16} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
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
  headerCountBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  headerCountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    padding: 0,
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
    gap: 10,
  },
  studentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
    gap: 10,
  },
  studentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  studentInfoCol: {
    flex: 1,
  },
  studentName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  studentMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  contactBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  footerClassBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerClassText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  attendanceRateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  attendanceRateText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#059669',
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
  studentFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  fullProfileSafe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  profileHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  remarkHistoryItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  remarkHistoryText: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 18,
  },
  remarkHistoryMeta: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  remarkComposerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  remarkInputBox: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  remarkSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resultSubjectText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  resultExamTitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  resultScoreText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0284C7',
  },
  resultGradeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    marginTop: 2,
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

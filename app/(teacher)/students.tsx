import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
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
  GraduationCap,
  Phone,
  Search,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

export default function TeacherStudentsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [searchQuery, setSearchQuery] = useState('');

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

  const dashboard = dashboardQuery.data;
  const students = dashboard?.students ?? [];

  const q = (searchQuery || '').trim().toLowerCase();
  const filteredStudents = students.filter(
    (s) =>
      !q ||
      (s.full_name || '').toLowerCase().includes(q) ||
      (s.student_code || '').toLowerCase().includes(q) ||
      (s.class_grade || '').toLowerCase().includes(q)
  );

  const handleContactStudent = useCallback((name: string, code: string) => {
    Alert.alert(
      'Guardian Contact',
      `Student: ${name} (${code})\nContact details available via institutional administration records.`
    );
  }, []);

  const renderStudentItem = useCallback(
    ({ item: st }: { item: (typeof students)[0] }) => (
      <View style={styles.studentCard}>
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

          <Pressable
            onPress={() => handleContactStudent(st.full_name, st.student_code)}
            style={styles.contactBtn}
            accessibilityLabel="Contact guardian"
          >
            <Phone size={15} color="#059669" strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={styles.studentFooter}>
          <View style={styles.footerClassBadge}>
            <GraduationCap size={13} color="#475569" />
            <Text style={styles.footerClassText}>
              Class {st.class_grade || '—'} {st.section ? `(${st.section})` : ''}
            </Text>
          </View>

          <View style={styles.attendanceRateBadge}>
            <UserCheck size={12} color="#059669" strokeWidth={2.5} />
            <Text style={styles.attendanceRateText}>
              {st.attendance_percentage ? `${st.attendance_percentage}% Attendance` : '—'}
            </Text>
          </View>
        </View>
      </View>
    ),
    [handleContactStudent]
  );

  const keyExtractor = useCallback((item: (typeof students)[0]) => item.id, []);

  const ListHeader = useMemo(
    () => (
      <View>
        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Search size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search students by name or code..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* Directory List */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Enrolled Students</Text>
          <Text style={styles.sectionMeta}>{filteredStudents.length} Matching</Text>
        </View>
      </View>
    ),
    [filteredStudents.length, searchQuery]
  );

  const ListEmpty = useMemo(() => {
    if (dashboardQuery.isLoading) {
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
  }, [dashboardQuery.isLoading, searchQuery]);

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

      <FlatList
        data={dashboardQuery.isLoading ? [] : filteredStudents}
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
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
      />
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
});

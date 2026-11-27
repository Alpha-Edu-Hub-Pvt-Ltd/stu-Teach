import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQuery } from '@tanstack/react-query';
import Svg, { Path } from 'react-native-svg';
import {
  BarChart2,
  Bell,
  Calendar,
  ClipboardCheck,
  DoorOpen,
  FileText,
  IndianRupee,
  Megaphone,
  Pencil,
  User,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

interface QuickActionItem {
  key: string;
  label: string;
  badge?: number;
  icon: React.ReactNode;
  target: 'academic' | 'examination' | 'profile' | 'notices';
}

function formatFeeStatus(status?: string): string {
  if (!status) return '--';
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

function formatCampusName(name?: string): string {
  if (!name || name.trim() === '') return 'Alpha Edu Hub';
  if (name === name.toLowerCase()) {
    return name
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return name;
}

export default function StudentHomeScreen() {
  const user = useAuthStore((s) => s.user);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const noticesYRef = useRef<number>(0);

  // Generous, robust status bar clearance
  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 16;

  const handleQuickAction = (target: QuickActionItem['target']) => {
    if (target === 'notices') {
      scrollRef.current?.scrollTo({
        y: Math.max(noticesYRef.current - 12, 0),
        animated: true,
      });
      return;
    }
    router.push(`/(student)/${target}`);
  };

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const noticesQuery = useQuery({
    queryKey: ['campus-notices'],
    queryFn: () => studentService.getNotices(),
    enabled: Boolean(user?.userId),
  });

  const isRefreshing = profileQuery.isRefetching || noticesQuery.isRefetching;

  const onRefresh = () => {
    void profileQuery.refetch();
    void noticesQuery.refetch();
  };

  const student = profileQuery.data;
  const notices = noticesQuery.data ?? [];

  const rawCampusName = student?.institution_name || 'Alpha Edu Hub';
  const campusName = formatCampusName(rawCampusName);

  const displayName =
    student?.full_name ||
    `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
    'Student';
  const initialLetter = displayName.charAt(0).toUpperCase() || 'S';

  const classAndSection = student?.class_grade && student?.section
    ? `${student.class_grade} - Section ${student.section}`
    : student?.class_grade || 'Class 10 - Section A';

  const attendanceValue = student?.attendance_percentage
    ? `${student.attendance_percentage}%`
    : '--';
  const pendingTasksCount = student?.remarks?.length ?? 0;
  const feeStatusLabel = formatFeeStatus(student?.fee_status);

  const quickActions: QuickActionItem[] = [
    {
      key: 'attendance',
      label: 'Attendance',
      icon: <ClipboardCheck size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'academic',
    },
    {
      key: 'assignments',
      label: 'Assignments',
      badge: pendingTasksCount > 0 ? pendingTasksCount : undefined,
      icon: <FileText size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'academic',
    },
    {
      key: 'results',
      label: 'Results',
      icon: <BarChart2 size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'examination',
    },
    {
      key: 'exams',
      label: 'Exams',
      icon: <Pencil size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'examination',
    },
    {
      key: 'timetable',
      label: 'Timetable',
      icon: <Calendar size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'academic',
    },
    {
      key: 'fees',
      label: 'Fees',
      icon: <IndianRupee size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'profile',
    },
    {
      key: 'notices',
      label: 'Notices',
      badge: notices.length > 0 ? notices.length : undefined,
      icon: <Megaphone size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'notices',
    },
    {
      key: 'leave',
      label: 'Leave',
      icon: <DoorOpen size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'academic',
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: <User size={22} color="#1D6FE8" strokeWidth={2} />,
      target: 'profile',
    },
  ];

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
      >
        {/* Full-bleed Sky-Blue Header with explicitly styled bottom curve and side padding */}
        <LinearGradient
          colors={['#1872F6', '#227BF6', '#1A6DE8']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[
            styles.headerGradient,
            {
              paddingTop: headerTopPadding,
            },
          ]}
        >
          <View style={styles.headerInner}>
            {/* Top Row: Campus Name & Action Icons */}
            <View style={styles.topRow}>
              <View style={styles.titleColumn}>
                <Text numberOfLines={1} style={styles.campusTitle}>
                  {campusName}
                </Text>
                <Text style={styles.campusSubtitle}>
                  CAMPUS PORTAL
                </Text>
              </View>

              <View style={styles.actionButtonsRow}>
                <Pressable
                  onPress={() => handleQuickAction('notices')}
                  style={styles.bellButton}
                  accessibilityLabel="View notices"
                >
                  <Bell size={19} color="#FFFFFF" strokeWidth={2.2} />
                </Pressable>

                <Pressable
                  onPress={() => handleQuickAction('profile')}
                  style={styles.avatarButton}
                  accessibilityLabel="Open profile"
                >
                  <Text style={styles.avatarText}>
                    {initialLetter}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Student Name, Class & Section with Yellow Curve */}
            <View style={styles.taglineSection}>
              <Text numberOfLines={1} style={styles.taglineText}>
                {displayName}
              </Text>
              <View style={styles.taglineSecondLine}>
                <Text numberOfLines={1} style={styles.taglineText}>
                  {classAndSection}
                </Text>
                {/* Yellow hand-drawn curve underline directly under class and section */}
                <Svg width={96} height={10} viewBox="0 0 96 10" style={styles.yellowCurve}>
                  <Path
                    d="M 2 2 Q 48 8 94 3"
                    stroke="#FBBF24"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    fill="none"
                  />
                </Svg>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Floating White Stats Capsule (Half on Header, Half on Body) */}
        <View style={styles.cardContainer}>
          <View style={styles.statsCard}>
            <View style={styles.statColumn}>
              {profileQuery.isLoading ? (
                <ActivityIndicator size="small" color="#0066FF" />
              ) : (
                <Text style={styles.statValue}>
                  {attendanceValue}
                </Text>
              )}
              <Text style={styles.statLabel}>
                Attendance
              </Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              <Text style={styles.statValue}>
                {pendingTasksCount}
              </Text>
              <Text style={styles.statLabel}>
                Pending tasks
              </Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statColumn}>
              <Text
                style={[
                  styles.statValue,
                  feeStatusLabel === 'Paid' && styles.statValuePaid,
                ]}
              >
                {feeStatusLabel}
              </Text>
              <Text style={styles.statLabel}>
                Fee Status
              </Text>
            </View>
          </View>

          {/* 3x3 Quick Action Grid */}
          <View style={styles.gridContainer}>
            {quickActions.map((item) => (
              <Pressable
                key={item.key}
                onPress={() => handleQuickAction(item.target)}
                style={styles.gridItem}
              >
                {item.badge !== undefined && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {item.badge}
                    </Text>
                  </View>
                )}

                <View style={styles.gridIconBox}>
                  {item.icon}
                </View>
                <Text numberOfLines={1} style={styles.gridLabel}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Campus Notices Section */}
          <View
            style={styles.noticesSection}
            onLayout={(e) => {
              noticesYRef.current = e.nativeEvent.layout.y;
            }}
          >
            <View style={styles.noticesHeader}>
              <Text style={styles.noticesTitle}>
                Recent Notices
              </Text>
              {notices.length > 0 && (
                <Text style={styles.noticesBadge}>
                  {notices.length} active
                </Text>
              )}
            </View>

            {noticesQuery.isLoading ? (
              <ActivityIndicator color="#0066FF" style={{ marginVertical: 16 }} />
            ) : notices.length === 0 ? (
              <View style={styles.emptyNoticeBox}>
                <Text style={styles.emptyNoticeText}>
                  No campus notices posted yet.
                </Text>
              </View>
            ) : (
              <View style={styles.noticesList}>
                {notices.slice(0, 5).map((notice) => (
                  <View key={notice.id} style={styles.noticeCard}>
                    <View style={styles.noticeCardTop}>
                      <Text style={styles.noticeCategory}>
                        {notice.category}
                      </Text>
                      <Text style={styles.noticeDate}>
                        {notice.date}
                      </Text>
                    </View>
                    <Text style={styles.noticeCardTitle}>
                      {notice.title}
                    </Text>
                    <Text style={styles.noticeContent}>
                      {notice.content}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  headerGradient: {
    width: '100%',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingBottom: 48,
  },
  headerInner: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleColumn: {
    flex: 1,
    paddingRight: 12,
  },
  campusTitle: {
    fontSize: 23,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  campusSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: 'rgba(255, 255, 255, 0.8)',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1868E8',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  taglineSection: {
    marginTop: 18,
  },
  taglineText: {
    fontSize: 17,
    fontWeight: '600',
    fontStyle: 'italic',
    color: '#FFFFFF',
  },
  taglineSecondLine: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  yellowCurve: {
    marginTop: 2,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  statsCard: {
    marginTop: -26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 8,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statValuePaid: {
    color: '#059669',
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  gridContainer: {
    marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gridItem: {
    width: '31.5%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  gridIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#EEF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    marginTop: 8,
  },
  noticesSection: {
    marginTop: 24,
  },
  noticesHeader: {
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noticesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  noticesBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  emptyNoticeBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  emptyNoticeText: {
    fontSize: 13,
    color: '#64748B',
  },
  noticesList: {
    gap: 10,
  },
  noticeCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  noticeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noticeCategory: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0066FF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noticeDate: {
    fontSize: 11,
    color: '#94A3B8',
  },
  noticeCardTitle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  noticeContent: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: '#475569',
  },
});

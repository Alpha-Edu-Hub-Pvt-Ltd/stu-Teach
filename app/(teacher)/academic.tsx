import React from 'react';
import {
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
  BookOpen,
  CalendarCheck,
  CalendarX2,
  ChevronRight,
  Clock,
  FilePlus2,
  GraduationCap,
  Receipt,
  Sparkles,
  Users,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';

interface AcademicToolItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeBg: string;
  badgeColor: string;
  icon: React.ReactNode;
  iconBg: string;
  route:
    | '/(teacher)/assigned-classes'
    | '/(teacher)/home-class'
    | '/(teacher)/timetable'
    | '/(teacher)/assignments'
    | '/(teacher)/materials'
    | '/(teacher)/students'
    | '/(teacher)/leave'
    | '/(teacher)/salary'
    | '/(teacher)/enter-marks';
}

export default function TeacherAcademicScreen() {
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
  const homeroom =
    dashboard?.assignedHomeroom ||
    dashboard?.teacher?.academic_duties?.homeroomClass ||
    '—';

  const tools: AcademicToolItem[] = [
    {
      id: 'assigned-classes',
      title: 'Assigned Classes',
      subtitle: 'View allocated sections & class tools',
      badge: `${classes.length} SECTIONS`,
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      icon: <GraduationCap size={22} color="#059669" strokeWidth={2.2} />,
      iconBg: '#ECFDF5',
      route: '/(teacher)/assigned-classes',
    },
    {
      id: 'home-class',
      title: 'Home Class',
      subtitle: 'Homeroom daily attendance & roll call',
      badge: homeroom !== '—' ? homeroom.toUpperCase() : 'HOMEROOM',
      badgeBg: '#EFF6FF',
      badgeColor: '#2563EB',
      icon: <CalendarCheck size={22} color="#2563EB" strokeWidth={2.2} />,
      iconBg: '#EFF6FF',
      route: '/(teacher)/home-class',
    },
    {
      id: 'timetable',
      title: 'Timetable Grid',
      subtitle: 'Weekly faculty teaching schedule',
      badge: 'SCHEDULE',
      badgeBg: '#F5F3FF',
      badgeColor: '#7C3AED',
      icon: <Clock size={22} color="#7C3AED" strokeWidth={2.2} />,
      iconBg: '#F5F3FF',
      route: '/(teacher)/timetable',
    },
    {
      id: 'assignments',
      title: 'Assignments & Tasks',
      subtitle: 'Publish coursework & multi-class tasks',
      badge: 'HOMEWORK',
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      icon: <FilePlus2 size={22} color="#059669" strokeWidth={2.2} />,
      iconBg: '#ECFDF5',
      route: '/(teacher)/assignments',
    },
    {
      id: 'materials',
      title: 'Study Materials',
      subtitle: 'Upload curriculum syllabi & notes',
      badge: 'COURSEWARE',
      badgeBg: '#FFFBEB',
      badgeColor: '#D97706',
      icon: <BookOpen size={22} color="#D97706" strokeWidth={2.2} />,
      iconBg: '#FFFBEB',
      route: '/(teacher)/materials',
    },
    {
      id: 'students',
      title: 'Student Details',
      subtitle: 'Enrolled student directory & contacts',
      badge: `${students.length} ENROLLED`,
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      icon: <Users size={22} color="#059669" strokeWidth={2.2} />,
      iconBg: '#ECFDF5',
      route: '/(teacher)/students',
    },
    {
      id: 'leave',
      title: 'Leave Quota',
      subtitle: 'Entitlements & absence requests',
      badge: 'QUOTA',
      badgeBg: '#EFF6FF',
      badgeColor: '#2563EB',
      icon: <CalendarX2 size={22} color="#2563EB" strokeWidth={2.2} />,
      iconBg: '#EFF6FF',
      route: '/(teacher)/leave',
    },
    {
      id: 'salary',
      title: 'Salary & Payslip',
      subtitle: 'Monthly payroll & disbursement slips',
      badge: 'PAYROLL',
      badgeBg: '#FEF3C7',
      badgeColor: '#D97706',
      icon: <Receipt size={22} color="#D97706" strokeWidth={2.2} />,
      iconBg: '#FEF3C7',
      route: '/(teacher)/salary',
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          <Text style={styles.headerTitle}>Academic & Curriculum</Text>
          <Text style={styles.headerSubtitle}>
            Classroom Operations & Faculty Administration
          </Text>
        </View>

        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>ACADEMIC</Text>
        </View>
      </View>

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
        {/* Assessment Operations Hub Hero Card */}
        <View style={styles.heroOverviewCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroIconBox}>
              <Sparkles size={20} color="#059669" strokeWidth={2.2} />
            </View>
            <View style={styles.heroTextCol}>
              <Text style={styles.heroTitle}>Academic Operations Hub</Text>
              <Text style={styles.heroSubtitle}>
                Manage classes, schedules & teaching duties
              </Text>
            </View>
            <View style={styles.arrowCircle}>
              <ChevronRight size={14} color="#059669" strokeWidth={2.5} />
            </View>
          </View>

          {/* Quick Summary Chips Row */}
          <View style={styles.heroStatsRow}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{classes.length}</Text>
              <Text style={styles.heroStatLabel}>Sections</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{students.length}</Text>
              <Text style={styles.heroStatLabel}>Students</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>{homeroom}</Text>
              <Text style={styles.heroStatLabel}>Homeroom</Text>
            </View>
          </View>
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Operations</Text>
          <Text style={styles.sectionMeta}>{tools.length} Tools</Text>
        </View>

        {/* Sleek Horizontal Operations Cards */}
        <View style={styles.operationsList}>
          {tools.map((tool) => (
            <View key={tool.id} style={styles.operationCard}>
              <Pressable
                onPress={() => router.push(tool.route)}
                style={styles.operationPressable}
                accessibilityRole="button"
                accessibilityLabel={tool.title}
                android_ripple={{ color: '#F1F5F9' }}
              >
                <View
                  style={[
                    styles.operationIconBox,
                    { backgroundColor: tool.iconBg },
                  ]}
                >
                  {tool.icon}
                </View>

                <View style={styles.opTextCol}>
                  <Text style={styles.operationTitle}>{tool.title}</Text>
                  <Text style={styles.operationSubtitle}>{tool.subtitle}</Text>
                </View>

                <View style={styles.opRightCol}>
                  <View
                    style={[
                      styles.opBadge,
                      { backgroundColor: tool.badgeBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.opBadgeText,
                        { color: tool.badgeColor },
                      ]}
                    >
                      {tool.badge}
                    </Text>
                  </View>
                  <View style={styles.arrowCircle}>
                    <ChevronRight size={14} color="#059669" strokeWidth={2.5} />
                  </View>
                </View>
              </Pressable>
            </View>
          ))}
        </View>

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
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  roleBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  contentScroll: {
    flex: 1,
  },
  contentInner: {
    padding: 16,
    gap: 16,
  },
  heroOverviewCard: {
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
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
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
  },
  heroStatVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroStatLabel: {
    fontSize: 11,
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
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  operationsList: {
    gap: 10,
  },
  operationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
    overflow: 'hidden',
  },
  operationPressable: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  operationIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opTextCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  operationTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  operationSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  opRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  opBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  opBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  arrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

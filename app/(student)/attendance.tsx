import React, { useMemo, useState } from 'react';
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
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react-native';
import { getApiErrorMessage } from '@/services/api';
import { studentService } from '@/services/auth';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { AttendanceRecord, supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useBrandTheme } from '@/components/ui/BrandTheme';
import { haptics } from '@/utils/haptics';

export default function AttendanceScreen() {
  const theme = useBrandTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 30,
  });

  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () => studentService.getProfile(user!.userId),
    enabled:
      Boolean(user?.userId) &&
      !studentBundleQuery.isLoading &&
      !studentBundleQuery.data?.student,
  });

  const studentProfile =
    profileQuery.data ??
    (studentBundleQuery.data?.student as typeof profileQuery.data);

  const studentCode =
    studentProfile?.student_code ||
    (user?.userId && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(user.userId) ? user.userId : null) ||
    '';

  // Selected date for viewing remarks modal/bottom sheet
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);

  // Current calendar month view state (year and month)
  const [calendarDate, setCalendarDate] = useState(() => new Date());

  const resolvedInstitutionId =
    studentProfile?.institution_id || user?.tenantId || '';

  const attendanceQuery = useQuery({
    queryKey: ['student-attendance', 'website', studentCode, resolvedInstitutionId],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-attendance:website:${studentCode}:${resolvedInstitutionId}`,
        () => studentService.getAttendance()
      ),
    enabled: Boolean(studentCode),
  });

  const bundleAttendance = studentBundleQuery.data?.attendance
    ? {
        totalWorkingDays: studentBundleQuery.data.attendance.totalWorkingDays ?? 0,
        attendedDays: studentBundleQuery.data.attendance.attendedDays ?? 0,
        absentDays: studentBundleQuery.data.attendance.absentDays ?? 0,
        leaveDays: 0,
        attendancePercentage:
          studentBundleQuery.data.attendance.attendancePercentage ?? 0,
        records: studentBundleQuery.data.attendance.records ?? [],
      }
    : undefined;
  const data = attendanceQuery.data ?? bundleAttendance;
  const isLoading =
    (studentBundleQuery.isLoading || attendanceQuery.isLoading) && !data;
  const isError = attendanceQuery.isError && !data;
  const isRefetching =
    attendanceQuery.isRefetching || studentBundleQuery.isRefetching;
  const refetch = async () => {
    await Promise.all([studentBundleQuery.refetch(), attendanceQuery.refetch()]);
  };
  const rawRecords = data?.records;
  const records = useMemo(() => rawRecords ?? [], [rawRecords]);

  // Group records by YYYY-MM-DD for fast O(1) calendar lookup
  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    records.forEach((r) => {
      // Date may be in "YYYY-MM-DD" format
      const dateKey = r.date.split('T')[0];
      map.set(dateKey, r);
    });
    return map;
  }, [records]);

  // Calendar calculations for the active month
  const currentYear = calendarDate.getFullYear();
  const currentMonth = calendarDate.getMonth(); // 0-indexed

  const monthName = calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const daysInMonth = useMemo(() => {
    return new Date(currentYear, currentMonth + 1, 0).getDate();
  }, [currentYear, currentMonth]);

  const firstDayOfWeek = useMemo(() => {
    // 0 = Sunday, 1 = Monday, etc.
    return new Date(currentYear, currentMonth, 1).getDay();
  }, [currentYear, currentMonth]);

  const changeMonth = (direction: -1 | 1) => {
    void haptics.selection();
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + direction, 1));
  };

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const totalWorking = data?.totalWorkingDays ?? 0;
  const attended = data?.attendedDays ?? 0;
  const absent = data?.absentDays ?? 0;
  const percentage = data?.attendancePercentage ?? 0;

  return (
    <View style={styles.screen}>
      <BrandScreenBackground role="STUDENT" />

      {/* Top Header Bar */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(student)/(tabs)/home');
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Attendance Log</Text>
          <Text style={styles.headerSubtitle}>Official institutional roster</Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            void haptics.impact('light');
            void refetch();
          }}
          style={styles.refreshButton}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <RotateCcw size={18} color={theme.primary} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void haptics.impact('light');
              void refetch();
            }}
            tintColor="#0066FF"
          />
        }
      >
        {isError && (
          <QueryErrorBanner
            message={getApiErrorMessage(
              attendanceQuery.error,
              'Unable to load attendance log'
            )}
            onRetry={() => void refetch()}
            isRetrying={isRefetching}
          />
        )}

        {/* KPI Summary Hero Card */}
        <View style={styles.heroCard}>
          <LinearGradient
            colors={['#FFFFFF', '#F0F7FF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGradient}
          >
            <View style={styles.heroTopRow}>
              <View>
                <Text style={styles.heroLabel}>OVERALL ATTENDANCE</Text>
                <View style={styles.percentageRow}>
                  <Text style={styles.percentageText}>
                    {totalWorking > 0 ? `${percentage}%` : '--'}
                  </Text>
                  <View
                    style={[
                      styles.badgeGood,
                      totalWorking === 0
                        ? { backgroundColor: '#F1F5F9' }
                        : percentage < 75
                        ? { backgroundColor: '#FEF2F2' }
                        : null,
                    ]}
                  >
                    <TrendingUp
                      size={14}
                      color={
                        totalWorking === 0 ? '#64748B' : percentage >= 75 ? '#059669' : '#DC2626'
                      }
                      strokeWidth={2.5}
                    />
                    <Text
                      style={[
                        styles.badgeGoodText,
                        totalWorking === 0
                          ? { color: '#64748B' }
                          : percentage < 75
                          ? { color: '#DC2626' }
                          : null,
                      ]}
                    >
                      {totalWorking === 0
                        ? 'No Records Yet'
                        : percentage >= 75
                        ? 'Compliant'
                        : 'Below 75%'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.heroNote}>
                  {totalWorking > 0
                    ? 'Minimum requirement: 75% for board examination eligibility'
                    : 'Attendance metrics appear once marked by your homeroom teacher'}
                </Text>
              </View>

              <View style={styles.radialRingWrap}>
                <View
                  style={[
                    styles.radialOuter,
                    {
                      borderColor:
                        totalWorking === 0
                          ? '#CBD5E1'
                          : percentage >= 75
                          ? '#10B981'
                          : '#EF4444',
                    },
                  ]}
                >
                  <ShieldCheck
                    size={26}
                    color={
                      totalWorking === 0 ? '#64748B' : percentage >= 75 ? '#059669' : '#DC2626'
                    }
                  />
                </View>
              </View>
            </View>

            {/* Quick Metrics Columns */}
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Text style={styles.metricNumber}>{totalWorking}</Text>
                <Text style={styles.metricLabel}>Total Working</Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricItem}>
                <Text style={[styles.metricNumber, { color: '#059669' }]}>{attended}</Text>
                <Text style={styles.metricLabel}>Attended Days</Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricItem}>
                <Text style={[styles.metricNumber, { color: '#DC2626' }]}>{absent}</Text>
                <Text style={styles.metricLabel}>Absent Days</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Calendar View Container */}
        <View style={styles.calendarSection}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <CalendarIcon size={18} color="#0066FF" strokeWidth={2.2} />
            </View>

            {/* Month switch controls */}
            <View style={styles.monthControls}>
              <Pressable
                onPress={() => changeMonth(-1)}
                hitSlop={8}
                style={styles.monthArrow}
              >
                <ChevronLeft size={18} color="#334155" strokeWidth={2.4} />
              </Pressable>
              <Text style={styles.monthTitle} numberOfLines={1}>
                {monthName}
              </Text>
              <Pressable
                onPress={() => changeMonth(1)}
                hitSlop={8}
                style={styles.monthArrow}
              >
                <ChevronRight size={18} color="#334155" strokeWidth={2.4} />
              </Pressable>
            </View>
          </View>

          {/* Legend row */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendText}>Present</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
              <Text style={styles.legendText}>Absent</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
              <Text style={styles.legendText}>Leave</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#94A3B8' }]} />
              <Text style={styles.legendText}>Holiday / Sun</Text>
            </View>
          </View>

          {/* Day of Week Headers */}
          <View style={styles.weekdayRow}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
              <Text
                key={day}
                style={[styles.weekdayText, i === 0 && { color: '#94A3B8' }]}
              >
                {day}
              </Text>
            ))}
          </View>

          {/* Calendar Day Grid */}
          {isLoading ? (
            <SkeletonList count={2} style={{ marginTop: 8 }} />
          ) : (
            <View style={styles.calendarGrid}>
              {/* Empty leading padding slots */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <View key={`empty-${i}`} style={styles.daySlotEmpty} />
              ))}

              {/* Days of current month */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(
                  dayNum
                ).padStart(2, '0')}`;
                const record = recordMap.get(dateStr);
                const dayOfWeek = new Date(currentYear, currentMonth, dayNum).getDay();
                const isSunday = dayOfWeek === 0;

                const isPresent = record?.status === 'PRESENT';
                const isAbsent = record?.status === 'ABSENT';
                const isLeave = record?.status === 'LEAVE';

                return (
                  <Pressable
                    key={dateStr}
                    style={[
                      styles.daySlot,
                      isPresent && styles.daySlotPresent,
                      isAbsent && styles.daySlotAbsent,
                      isLeave && styles.daySlotLeave,
                      isSunday && styles.daySlotSunday,
                    ]}
                    onPress={() => {
                      if (record) {
                        void haptics.selection();
                        setSelectedRecord(record);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        isPresent && styles.dayNumberPresent,
                        isAbsent && styles.dayNumberAbsent,
                        isLeave && styles.dayNumberLeave,
                        isSunday && styles.dayNumberSunday,
                      ]}
                    >
                      {dayNum}
                    </Text>

                    {isPresent && (
                      <View style={styles.statusIndicatorPresent}>
                        <CheckCircle2 size={10} color="#059669" strokeWidth={3} />
                      </View>
                    )}
                    {isAbsent && (
                      <View style={styles.statusIndicatorAbsent}>
                        <XCircle size={10} color="#DC2626" strokeWidth={3} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Selected Day Details Card (if tapped) */}
        {selectedRecord && (
          <View style={styles.detailCard}>
            <View style={styles.detailCardHeader}>
              <View style={styles.detailDateWrap}>
                <Clock size={16} color="#0066FF" strokeWidth={2.2} />
                <Text style={styles.detailDateText}>{selectedRecord.date}</Text>
              </View>
              <Pressable
                onPress={() => setSelectedRecord(null)}
                style={styles.detailCloseBtn}
                hitSlop={8}
              >
                <Text style={styles.detailCloseText}>Close</Text>
              </Pressable>
            </View>

            <View style={styles.detailBody}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Session Status:</Text>
                <View
                  style={[
                    styles.statusPill,
                    selectedRecord.status === 'PRESENT'
                      ? styles.statusPillPresent
                      : selectedRecord.status === 'LEAVE'
                        ? styles.statusPillLeave
                        : styles.statusPillAbsent,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      selectedRecord.status === 'PRESENT'
                        ? { color: '#059669' }
                        : selectedRecord.status === 'LEAVE'
                          ? { color: '#D97706' }
                          : { color: '#DC2626' },
                    ]}
                  >
                    {selectedRecord.status}
                  </Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Session:</Text>
                <Text style={styles.detailValue}>{selectedRecord.session || 'Full Day'}</Text>
              </View>

              {selectedRecord.remarks && (
                <View style={styles.remarksBox}>
                  <Text style={styles.remarksLabel}>Roster Note / Remark:</Text>
                  <Text style={styles.remarksText}>{selectedRecord.remarks}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Recent Daily Logs List */}
        <View style={styles.listSection}>
          <Text style={styles.listSectionTitle}>Daily Attendance Logs</Text>
          {records.length === 0 ? (
            <View style={styles.logItemCard}>
              <View style={styles.logLeft}>
                <View style={[styles.logIconWrap, { backgroundColor: '#F1F5F9' }]}>
                  <CalendarIcon size={18} color="#64748B" strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.logDateText}>No Attendance Logs Yet</Text>
                  <Text style={styles.logRemarksText}>
                    Daily present/absent logs will appear here once recorded by faculty.
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            records.slice(0, 15).map((r) => {
            const isPres = r.status === 'PRESENT';
            const isLeave = r.status === 'LEAVE';
            const isAbs = r.status === 'ABSENT';

            return (
              <View key={r.id || r.date} style={styles.logItemCard}>
                <View style={styles.logLeft}>
                  <View
                    style={[
                      styles.logIconWrap,
                      isPres && { backgroundColor: '#ECFDF5' },
                      isLeave && { backgroundColor: '#FFFBEB' },
                      isAbs && { backgroundColor: '#FEF2F2' },
                    ]}
                  >
                    {isPres ? (
                      <CheckCircle2 size={18} color="#059669" strokeWidth={2.4} />
                    ) : isLeave ? (
                      <Clock size={18} color="#D97706" strokeWidth={2.4} />
                    ) : (
                      <AlertCircle size={18} color="#DC2626" strokeWidth={2.4} />
                    )}
                  </View>
                  <View>
                    <Text style={styles.logDateText}>{r.date}</Text>
                    <Text style={styles.logRemarksText}>
                      {r.remarks || (isPres ? 'Present' : isLeave ? 'On Leave' : 'Absent')}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.logStatusBadge,
                    isPres && styles.logStatusBadgePres,
                    isLeave && styles.logStatusBadgeLeave,
                    isAbs && styles.logStatusBadgeAbs,
                  ]}
                >
                  <Text
                    style={[
                      styles.logStatusBadgeText,
                      isPres && { color: '#059669' },
                      isLeave && { color: '#D97706' },
                      isAbs && { color: '#DC2626' },
                    ]}
                  >
                    {r.status}
                  </Text>
                </View>
              </View>
            );
          })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: 'transparent',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  headerTitleWrap: {
    flex: 1,
    marginLeft: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
    fontWeight: '500',
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 16,
  },
  heroGradient: {
    padding: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  percentageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 10,
  },
  percentageText: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  badgeGood: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  badgeGoodText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  heroNote: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
    fontWeight: '500',
    maxWidth: 220,
  },
  radialRingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  radialOuter: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricNumber: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  calendarSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  monthControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  monthArrow: {
    padding: 4,
  },
  monthTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    flexShrink: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  loaderWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loaderText: {
    fontSize: 12,
    color: '#64748B',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  daySlotEmpty: {
    width: `${100 / 7}%`,
    height: 44,
  },
  daySlot: {
    width: `${100 / 7}%`,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 2,
    position: 'relative',
  },
  daySlotPresent: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  daySlotAbsent: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  daySlotLeave: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  daySlotSunday: {
    backgroundColor: '#F8FAFC',
  },
  dayNumber: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  dayNumberPresent: {
    color: '#065F46',
  },
  dayNumberAbsent: {
    color: '#991B1B',
  },
  dayNumberLeave: {
    color: '#1E40AF',
  },
  dayNumberSunday: {
    color: '#94A3B8',
  },
  statusIndicatorPresent: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
  statusIndicatorAbsent: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  detailCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailDateWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailDateText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailCloseBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  detailCloseText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  detailBody: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusPillPresent: {
    backgroundColor: '#ECFDF5',
  },
  statusPillLeave: {
    backgroundColor: '#FFFBEB',
  },
  statusPillAbsent: {
    backgroundColor: '#FEF2F2',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  remarksBox: {
    marginTop: 6,
    padding: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
  },
  remarksLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 2,
  },
  remarksText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
  },
  listSection: {
    marginTop: 4,
  },
  listSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  logItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  logIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logDateText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  logRemarksText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  logStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  logStatusBadgePres: {
    backgroundColor: '#ECFDF5',
  },
  logStatusBadgeLeave: {
    backgroundColor: '#FFFBEB',
  },
  logStatusBadgeAbs: {
    backgroundColor: '#FEF2F2',
  },
  logStatusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});

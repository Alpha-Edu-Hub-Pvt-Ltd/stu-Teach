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
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  Sparkles,
} from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BrandScreenBackground, useRoleAccent } from '@/components/ui/BrandTheme';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { apiClient } from '@/services/api';
import {
  FacultyCompleteBundle,
  MobileCalendarEvent,
  StudentCompleteBundle,
  supabaseDataService,
} from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { formatLocalDateYmd } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { fetchWithLocalFallback } from '@/utils/localCache';

interface AcademicCalendarScreenProps {
  role: 'STUDENT' | 'TEACHER';
}

interface UnifiedCalendarItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  description?: string;
  meta?: string;
  type: 'holiday' | 'exam' | 'meeting' | 'class' | 'school';
  badgeLabel: string;
  audienceLabel?: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function getEventBadgeStyle(
  type: UnifiedCalendarItem['type'],
  accentColor: string
): { bg: string; border: string; text: string; dot: string } {
  switch (type) {
    case 'holiday':
      return { bg: '#FEF2F2', border: '#FECACA', text: '#B91C1C', dot: '#EF4444' };
    case 'exam':
      return { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', dot: '#F59E0B' };
    case 'meeting':
      return { bg: '#F5F3FF', border: '#DDD6FE', text: '#6D28D9', dot: '#8B5CF6' };
    case 'class':
      return { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', dot: '#10B981' };
    case 'school':
    default:
      return { bg: '#EFF6FF', border: '#BFDBFE', text: accentColor, dot: accentColor };
  }
}

function normalizeEventType(raw?: string | null): UnifiedCalendarItem['type'] {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'holiday') return 'holiday';
  if (v === 'exam') return 'exam';
  if (v === 'meeting') return 'meeting';
  if (v === 'class' || v === 'academic') return 'class';
  return 'school';
}

function getBadgeLabel(type: UnifiedCalendarItem['type']): string {
  switch (type) {
    case 'holiday':
      return 'Holiday';
    case 'exam':
      return 'Exam';
    case 'meeting':
      return 'Meeting';
    case 'class':
      return 'Academic';
    case 'school':
    default:
      return 'Event';
  }
}

function formatAudience(raw?: string | null): string | undefined {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'students') return 'Students';
  if (v === 'teachers') return 'Teachers';
  return undefined;
}

function formatFullDateLabel(ymd: string): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return ymd;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function AcademicCalendarScreen({ role }: AcademicCalendarScreenProps) {
  const user = useAuthStore((s) => s.user);
  const insets = useSafeAreaInsets();
  const isTeacher = role === 'TEACHER';
  const roleAccent = useRoleAccent(role);
  const accentColor = roleAccent.primary;

  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => formatLocalDateYmd(today), [today]);

  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);

  const monthParam = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  const bundleQuery = useQuery<StudentCompleteBundle | FacultyCompleteBundle | null>({
    queryKey: [
      isTeacher ? 'faculty-bundle' : 'student-bundle',
      user?.userId,
      user?.tenantId,
    ],
    queryFn: async (): Promise<StudentCompleteBundle | FacultyCompleteBundle | null> =>
      isTeacher
        ? supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId)
        : supabaseDataService.getStudentBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 5,
  });

  const calendarQuery = useQuery({
    queryKey: ['mobile-calendar', role, user?.tenantId, user?.userId, monthParam],
    queryFn: () =>
      fetchWithLocalFallback(
        `mobile_calendar:${role}:${user?.tenantId || 'default'}:${monthParam}`,
        async () => {
          const res = await apiClient.get<{
            success?: boolean;
            events?: MobileCalendarEvent[];
          }>('/api/mobile/calendar', { params: { month: monthParam } });
          return Array.isArray(res.data?.events) ? res.data.events : [];
        }
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 3,
  });

  const changeMonth = (delta: number) => {
    void haptics.selection();
    let m = currentMonth + delta;
    let y = currentYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setCurrentMonth(m);
    setCurrentYear(y);
    const targetMonthStr = `${y}-${String(m + 1).padStart(2, '0')}`;
    if (todayYmd.startsWith(targetMonthStr)) {
      setSelectedDate(todayYmd);
    } else {
      setSelectedDate(`${targetMonthStr}-01`);
    }
  };

  // Merge API month events + bundle calendar_events + exams / exam duties
  const allItems = useMemo<UnifiedCalendarItem[]>(() => {
    const map = new Map<string, UnifiedCalendarItem>();

    const addCalendarEvent = (ev: MobileCalendarEvent) => {
      const dateStr = String(ev.event_date || '').slice(0, 10);
      if (!dateStr) return;
      const type = normalizeEventType(ev.event_type);
      map.set(`cal-${ev.id}`, {
        id: `cal-${ev.id}`,
        date: dateStr,
        title: ev.title,
        description: ev.description || undefined,
        type,
        badgeLabel: getBadgeLabel(type),
        audienceLabel: formatAudience(ev.target_audience),
      });
    };

    const bundleData = bundleQuery.data as
      | {
          calendar_events?: MobileCalendarEvent[];
          examinations?: { papers?: { id: string; exam_date?: string; subject?: string; start_time?: string; end_time?: string }[] };
          exam_duties?: { id: string; exam_date?: string; room_number?: string; role?: string; start_time?: string; end_time?: string }[];
        }
      | null
      | undefined;

    for (const ev of bundleData?.calendar_events ?? []) {
      addCalendarEvent(ev);
    }
    for (const ev of calendarQuery.data ?? []) {
      addCalendarEvent(ev);
    }

    if (!isTeacher) {
      for (const paper of bundleData?.examinations?.papers ?? []) {
        const dateStr = String(paper.exam_date || '').slice(0, 10);
        if (!dateStr) continue;
        const timeRange =
          paper.start_time && paper.end_time
            ? `${paper.start_time} – ${paper.end_time}`
            : paper.start_time || undefined;
        map.set(`exam-paper-${paper.id}`, {
          id: `exam-paper-${paper.id}`,
          date: dateStr,
          title: `${paper.subject || 'Subject'} Examination`,
          meta: timeRange,
          type: 'exam',
          badgeLabel: 'Exam',
        });
      }
    } else {
      for (const duty of bundleData?.exam_duties ?? []) {
        const dateStr = String(duty.exam_date || '').slice(0, 10);
        if (!dateStr) continue;
        const timeRange =
          duty.start_time && duty.end_time
            ? `${duty.start_time} – ${duty.end_time}`
            : duty.start_time || undefined;
        const roomLabel = duty.room_number ? `Room ${duty.room_number}` : '';
        map.set(`exam-duty-${duty.id}`, {
          id: `exam-duty-${duty.id}`,
          date: dateStr,
          title: `Invigilation Duty${roomLabel ? ` (${roomLabel})` : ''}`,
          description: duty.role || undefined,
          meta: timeRange,
          type: 'exam',
          badgeLabel: 'Exam Duty',
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [bundleQuery.data, calendarQuery.data, isTeacher]);

  const eventsByDate = useMemo(() => {
    const grouped = new Map<string, UnifiedCalendarItem[]>();
    for (const item of allItems) {
      const existing = grouped.get(item.date);
      if (existing) {
        existing.push(item);
      } else {
        grouped.set(item.date, [item]);
      }
    }
    return grouped;
  }, [allItems]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDate) ?? [],
    [eventsByDate, selectedDate]
  );

  const monthUpcomingEvents = useMemo(
    () => allItems.filter((item) => item.date.startsWith(monthParam)),
    [allItems, monthParam]
  );

  const monthName = new Date(currentYear, currentMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const statusBarHeight =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? insets.top) : insets.top;
  const headerTopPadding = Math.max(statusBarHeight, insets.top) + 10;

  const isLoading = calendarQuery.isLoading && bundleQuery.isLoading;
  const isRefreshing = calendarQuery.isRefetching || bundleQuery.isRefetching;

  const handleRefresh = () => {
    void haptics.impact('light');
    void calendarQuery.refetch();
    void bundleQuery.refetch();
  };

  return (
    <View style={styles.screen}>
      <BrandScreenBackground role={role} />

      {/* Top Header */}
      <View style={[styles.headerContainer, { paddingTop: headerTopPadding }]}>
        <AnimatedPressable
          onPress={() => {
            void haptics.selection();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace(
                isTeacher ? '/(teacher)/(tabs)/home' : '/(student)/(tabs)/home'
              );
            }
          }}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color="#0F172A" strokeWidth={2.4} />
        </AnimatedPressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Academic Calendar</Text>
          <Text style={styles.headerSubtitle}>
            Holidays, exams, meetings & campus events
          </Text>
        </View>

        <AnimatedPressable onPress={handleRefresh} style={styles.refreshButton}>
          {isRefreshing ? (
            <ActivityIndicator size="small" color={accentColor} />
          ) : (
            <RotateCcw size={18} color={accentColor} strokeWidth={2.2} />
          )}
        </AnimatedPressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 32, 48) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={accentColor}
            colors={[accentColor]}
          />
        }
      >
        {calendarQuery.isError && allItems.length === 0 ? (
          <QueryErrorBanner
            message="Could not load calendar events. Pull down to retry."
            onRetry={handleRefresh}
          />
        ) : null}

        {/* UPPER HALF: Calendar View Container (matching Attendance Calendar aesthetic) */}
        <View style={styles.calendarSection}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <CalendarIcon size={18} color={accentColor} strokeWidth={2.2} />
              <Text style={styles.sectionTitle}>Monthly Schedule</Text>
            </View>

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
              <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
              <Text style={styles.legendText}>Holiday</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
              <Text style={styles.legendText}>Exam</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#8B5CF6' }]} />
              <Text style={styles.legendText}>Meeting</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendText}>Academic</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: accentColor }]} />
              <Text style={styles.legendText}>Event</Text>
            </View>
          </View>

          {/* Day of Week Headers */}
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day, i) => (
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
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <View key={`empty-${i}`} style={styles.daySlotEmpty} />
              ))}

              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${monthParam}-${String(dayNum).padStart(2, '0')}`;
                const dayEvents = eventsByDate.get(dateStr) ?? [];
                const primaryEvent = dayEvents[0];
                const primaryColors = primaryEvent
                  ? getEventBadgeStyle(primaryEvent.type, accentColor)
                  : null;
                const isSelected = selectedDate === dateStr;
                const isToday = todayYmd === dateStr;
                const isSunday =
                  new Date(currentYear, currentMonth, dayNum).getDay() === 0;

                return (
                  <Pressable
                    key={dateStr}
                    onPress={() => {
                      void haptics.selection();
                      setSelectedDate(dateStr);
                    }}
                    style={[
                      styles.daySlot,
                      primaryColors && {
                        backgroundColor: primaryColors.bg,
                        borderWidth: 1,
                        borderColor: primaryColors.border,
                      },
                      !primaryColors && isSunday && styles.daySlotSunday,
                      isToday &&
                        !isSelected && {
                          borderWidth: 1.5,
                          borderColor: accentColor,
                        },
                      isSelected && {
                        borderWidth: 2,
                        borderColor: accentColor,
                        backgroundColor: primaryColors ? primaryColors.bg : roleAccent.soft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        primaryColors && { color: primaryColors.text },
                        !primaryColors && isSunday && styles.dayNumberSunday,
                        isSelected && { fontWeight: '800' },
                      ]}
                    >
                      {dayNum}
                    </Text>

                    {dayEvents.length > 0 && (
                      <View style={styles.dotsRow}>
                        {dayEvents.slice(0, 3).map((ev) => {
                          const c = getEventBadgeStyle(ev.type, accentColor);
                          return (
                            <View
                              key={ev.id}
                              style={[styles.eventDot, { backgroundColor: c.dot }]}
                            />
                          );
                        })}
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* BOTTOM HALF: Selected Day Event Details */}
        <View style={styles.detailsSection}>
          <View style={styles.detailsHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailsDateTitle}>
                {formatFullDateLabel(selectedDate)}
              </Text>
              <Text style={styles.detailsSubtitle}>
                {selectedDate === todayYmd ? 'Today • ' : ''}
                {selectedDayEvents.length === 0
                  ? 'No events scheduled'
                  : `${selectedDayEvents.length} ${selectedDayEvents.length === 1 ? 'event' : 'events'} scheduled`}
              </Text>
            </View>
            <View style={[styles.countPill, { backgroundColor: roleAccent.soft }]}>
              <Text style={[styles.countPillText, { color: accentColor }]}>
                {selectedDayEvents.length}
              </Text>
            </View>
          </View>

          {selectedDayEvents.length === 0 ? (
            <View style={styles.emptyDayBox}>
              <Sparkles size={22} color="#94A3B8" strokeWidth={2} />
              <Text style={styles.emptyDayTitle}>Clear Schedule</Text>
              <Text style={styles.emptyDaySub}>
                Tap any highlighted date above to inspect holidays, exams, or campus events.
              </Text>
            </View>
          ) : (
            <View style={styles.eventsList}>
              {selectedDayEvents.map((item) => {
                const badgeStyle = getEventBadgeStyle(item.type, accentColor);
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.eventCard,
                      { borderLeftColor: badgeStyle.dot },
                    ]}
                  >
                    <View style={styles.eventCardTop}>
                      <View
                        style={[
                          styles.eventTypeBadge,
                          {
                            backgroundColor: badgeStyle.bg,
                            borderColor: badgeStyle.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.eventTypeBadgeText,
                            { color: badgeStyle.text },
                          ]}
                        >
                          {item.badgeLabel}
                        </Text>
                      </View>

                      {item.audienceLabel ? (
                        <View style={styles.audiencePill}>
                          <Text style={styles.audiencePillText}>
                            {item.audienceLabel}
                          </Text>
                        </View>
                      ) : null}

                      {item.meta ? (
                        <View style={styles.metaRow}>
                          <Clock size={12} color="#64748B" strokeWidth={2} />
                          <Text style={styles.metaText}>{item.meta}</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.eventTitle}>{item.title}</Text>
                    {item.description ? (
                      <Text style={styles.eventDescription}>{item.description}</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          {/* Quick Month Overview List when viewing a month with events */}
          {monthUpcomingEvents.length > 0 && (
            <View style={styles.monthListWrap}>
              <Text style={styles.monthListHeading}>All Events in {monthName}</Text>
              {monthUpcomingEvents.map((item) => {
                const c = getEventBadgeStyle(item.type, accentColor);
                const isActive = item.date === selectedDate;
                return (
                  <Pressable
                    key={`overview-${item.id}`}
                    onPress={() => {
                      void haptics.selection();
                      setSelectedDate(item.date);
                    }}
                    style={[
                      styles.overviewRow,
                      isActive && {
                        borderColor: accentColor,
                        backgroundColor: roleAccent.soft,
                      },
                    ]}
                  >
                    <View style={[styles.overviewDot, { backgroundColor: c.dot }]} />
                    <Text style={styles.overviewDate}>
                      {item.date.slice(8, 10)}
                    </Text>
                    <Text style={styles.overviewTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.overviewType, { color: c.text }]}>
                      {item.badgeLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 1,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },
  calendarSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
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
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
    marginBottom: 6,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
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
  daySlotSunday: {
    backgroundColor: '#F8FAFC',
  },
  dayNumber: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  dayNumberSunday: {
    color: '#94A3B8',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  eventDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  detailsSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    gap: 12,
  },
  detailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  detailsDateTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  detailsSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  countPill: {
    minWidth: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  countPillText: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptyDayBox: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 12,
    gap: 6,
  },
  emptyDayTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#334155',
  },
  emptyDaySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  eventsList: {
    gap: 10,
  },
  eventCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    gap: 6,
  },
  eventCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  eventTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  eventTypeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  audiencePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  audiencePillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#334155',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  eventTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  eventDescription: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  monthListWrap: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 7,
  },
  monthListHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  overviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  overviewDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  overviewDate: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#334155',
    width: 22,
  },
  overviewTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  overviewType: {
    fontSize: 11,
    fontWeight: '700',
  },
});

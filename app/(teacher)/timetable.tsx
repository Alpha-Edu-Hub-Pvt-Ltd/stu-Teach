import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  MapPin,
  X,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { dispatchPushNotification } from '@/services/notifications';
import { supabaseDataService } from '@/services/supabase';
import { getApiErrorMessage } from '@/services/api';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { showSuccessToast } from '@/store/toastStore';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { enqueueOfflineMutation, isLikelyNetworkError } from '@/utils/offlineQueue';
import { useAuthStore } from '@/store/authStore';
import { FacultyTimetableSlot } from '@/types/api';
import { showAppAlert } from '@/store/dialogStore';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface TimetableSlotRowProps {
  slot: FacultyTimetableSlot & { classId?: string | null; subjectId?: string | null };
  onSelect: (
    slot: FacultyTimetableSlot & { classId?: string | null; subjectId?: string | null }
  ) => void;
}

const TimetableSlotRow = React.memo(function TimetableSlotRow({
  slot,
  onSelect,
}: TimetableSlotRowProps) {
  const isMuted = Boolean(slot.isBreak || slot.isFreePeriod);
  return (
    <TouchableOpacity
      style={[
        styles.slotCard,
        slot.isBreak && styles.slotBreakCard,
        slot.isFreePeriod && styles.slotFreeCard,
      ]}
      activeOpacity={isMuted ? 1 : 0.75}
      disabled={isMuted}
      onPress={() => onSelect(slot)}
    >
      <View style={styles.slotTimeRow}>
        <View
          style={[
            styles.timeTag,
            slot.isBreak && styles.timeBreakTag,
            slot.isFreePeriod && styles.timeFreeTag,
          ]}
        >
          <Clock
            size={13}
            color={slot.isBreak ? '#B45309' : slot.isFreePeriod ? '#64748B' : '#059669'}
            strokeWidth={2.2}
          />
          <Text
            style={[
              styles.timeTagText,
              slot.isBreak && styles.timeBreakTagText,
              slot.isFreePeriod && styles.timeFreeTagText,
            ]}
          >
            {slot.timeRange ||
              (slot.startTime && slot.endTime
                ? `${slot.startTime} - ${slot.endTime}`
                : `Period ${slot.periodNumber}`)}
          </Text>
        </View>
        {!isMuted && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.roomTag}>
              <MapPin size={12} color="#64748B" />
              <Text style={styles.roomTagText}>{slot.room || '—'}</Text>
            </View>
            <ChevronRight size={14} color="#94A3B8" />
          </View>
        )}
      </View>

      <View style={styles.slotBody}>
        <View
          style={[
            styles.subjectIconBox,
            slot.isBreak && styles.subjectBreakIconBox,
            slot.isFreePeriod && styles.subjectFreeIconBox,
          ]}
        >
          <BookOpen
            size={20}
            color={slot.isBreak ? '#B45309' : slot.isFreePeriod ? '#64748B' : '#059669'}
            strokeWidth={2.2}
          />
        </View>
        <View style={styles.subjectInfoCol}>
          <Text style={[styles.subjectTitle, isMuted && styles.mutedSlotTitle]}>
            {slot.subject}
          </Text>
          <Text style={styles.subjectClassMeta}>{slot.classTitle || '—'}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default function TeacherTimetableScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [selectedDay, setSelectedDay] = useState('Monday');
  const [selectedSlot, setSelectedSlot] = useState<
    (FacultyTimetableSlot & { classId?: string | null; subjectId?: string | null }) | null
  >(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [topicCovered, setTopicCovered] = useState('');
  const [completionPct, setCompletionPct] = useState('25');

  const handleBack = useCallback(() => {
    if (selectedSlot) {
      setSelectedSlot(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(teacher)/(tabs)/home');
    }
  }, [router, selectedSlot]);

  // Handle hardware back press on Android
  useEffect(() => {
    const onBackPress = () => {
      if (selectedSlot) {
        setSelectedSlot(null);
        return true;
      }
      handleBack();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack, selectedSlot]);

  const facultyBundleQuery = useQuery({
    queryKey: ['faculty-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      fetchWithLocalFallback(
        `faculty-bundle:${user!.userId}:${user?.tenantId || 'default'}`,
        () => supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId)
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const facultyTimetableQuery = useQuery({
    queryKey: ['teacher-timetable', user?.userId, user?.tenantId || 'default', selectedDay],
    queryFn: () =>
      fetchWithLocalFallback(
        `teacher-timetable:${user!.tenantId || 'default'}:${user!.userId}:${selectedDay}`,
        () => teacherService.getTimetable(user!.userId, selectedDay)
      ),
    enabled:
      Boolean(user?.userId) &&
      facultyBundleQuery.isFetched &&
      !(facultyBundleQuery.data?.timetable?.length),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const bundleTimetable = facultyBundleQuery.data?.timetable;
  const bundlePeriodSlots = facultyBundleQuery.data?.period_slots;
  const dayScheduleFallback = facultyTimetableQuery.data?.daySchedule;

  const facultySlots: FacultyTimetableSlot[] = useMemo(() => {
    const dbRows = bundleTimetable ?? [];
    const periodSlots = bundlePeriodSlots ?? [];
    if (dbRows.length > 0) {
      const dayRows = dbRows
        .filter((r) => r.day_of_week?.toLowerCase() === selectedDay.toLowerCase())
        .sort((a, b) => a.period_number - b.period_number);

      if (periodSlots.length > 0) {
        const sortedBells = [...periodSlots].sort((a, b) => a.slot_order - b.slot_order);
        const byPeriod = new Map(dayRows.map((r) => [r.period_number, r]));
        const matchedPeriods = new Set<number>();
        const merged: FacultyTimetableSlot[] = sortedBells.map((ps) => {
          if (ps.is_break) {
            return {
              id: `break-${selectedDay}-${ps.id}`,
              day: selectedDay,
              periodNumber: ps.slot_order,
              timeRange: `${ps.start_time} - ${ps.end_time}`,
              startTime: ps.start_time,
              endTime: ps.end_time,
              subject: ps.break_name || ps.label || 'Break',
              classTitle: 'Campus Break',
              room: '—',
              isBreak: true,
              status: 'break',
            };
          }
          const assigned = byPeriod.get(ps.slot_order);
          if (assigned) {
            matchedPeriods.add(ps.slot_order);
            return {
              id: assigned.id,
              day: assigned.day_of_week,
              periodNumber: assigned.period_number,
              timeRange: assigned.time_slot || `${assigned.start_time} - ${assigned.end_time}`,
              startTime: assigned.start_time,
              endTime: assigned.end_time,
              subject: assigned.subject,
              classTitle: assigned.class_name || `${assigned.grade}-${assigned.section}`,
              room: assigned.room_number || '—',
              isBreak: Boolean(assigned.is_break),
              status: assigned.status || 'published',
              classId: (assigned as any).class_id ?? null,
              subjectId: (assigned as any).subject_id ?? null,
            };
          }
          return {
            id: `free-${selectedDay}-${ps.id}`,
            day: selectedDay,
            periodNumber: ps.slot_order,
            timeRange: `${ps.start_time} - ${ps.end_time}`,
            startTime: ps.start_time,
            endTime: ps.end_time,
            subject: 'Free Period',
            classTitle: ps.label || `Period ${ps.slot_order}`,
            room: '—',
            isFreePeriod: true,
            status: 'free',
          };
        });

        for (const extra of dayRows) {
          if (!matchedPeriods.has(extra.period_number)) {
            merged.push({
              id: extra.id,
              day: extra.day_of_week,
              periodNumber: extra.period_number,
              timeRange: extra.time_slot || `${extra.start_time} - ${extra.end_time}`,
              startTime: extra.start_time,
              endTime: extra.end_time,
              subject: extra.subject,
              classTitle: extra.class_name || `${extra.grade}-${extra.section}`,
              room: extra.room_number || '—',
              isBreak: Boolean(extra.is_break),
              status: extra.status || 'published',
              classId: (extra as any).class_id ?? null,
              subjectId: (extra as any).subject_id ?? null,
            });
          }
        }
        return merged.sort((a, b) => a.periodNumber - b.periodNumber);
      }

      return dayRows.map((r) => ({
        id: r.id,
        day: r.day_of_week,
        periodNumber: r.period_number,
        timeRange: r.time_slot || `${r.start_time} - ${r.end_time}`,
        startTime: r.start_time,
        endTime: r.end_time,
        subject: r.subject,
        classTitle: r.class_name || `${r.grade}-${r.section}`,
        room: r.room_number || '—',
        isBreak: Boolean(r.is_break),
        status: r.status || 'published',
        classId: (r as any).class_id ?? null,
        subjectId: (r as any).subject_id ?? null,
      }));
    }
    return dayScheduleFallback ?? [];
  }, [
    bundlePeriodSlots,
    bundleTimetable,
    dayScheduleFallback,
    selectedDay,
  ]);

  const logLessonMutation = useMutation({
    mutationFn: async () => {
      const instId =
        facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId || '';
      const resolvedClassId =
        selectedSlot?.classId ||
        facultyBundleQuery.data?.class_subjects?.find(
          (cs) =>
            cs.class_label?.toLowerCase() === selectedSlot?.classTitle?.toLowerCase()
        )?.class_id ||
        '';
      const resolvedSubjectId =
        selectedSlot?.subjectId ||
        facultyBundleQuery.data?.subjects_catalog?.find(
          (s) => s.name.toLowerCase() === selectedSlot?.subject?.toLowerCase()
        )?.id ||
        '';
      if (!instId || !resolvedClassId || !resolvedSubjectId || !user?.userId) {
        return Promise.reject(
          new Error('Missing class or canonical subject mapping for this period.')
        );
      }
      if (!chapterTitle.trim()) {
        return Promise.reject(new Error('Please enter the chapter or topic covered.'));
      }
      const payload = {
        institution_id: instId,
        class_id: resolvedClassId,
        subject_id: resolvedSubjectId,
        teacher_id: user.userId,
        teacher_name:
          facultyBundleQuery.data?.teacher?.full_name ||
          `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() ||
          'Faculty',
        subject_name: selectedSlot?.subject,
        period_number: selectedSlot?.periodNumber,
        chapter_title: chapterTitle,
        topic_covered: topicCovered,
        completion_pct: Number(completionPct) || 0,
      };
      try {
        return await supabaseDataService.createLessonLog(payload);
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineMutation({ type: 'CREATE_LESSON_LOG', payload });
          return { ...payload, queuedOffline: true } as typeof payload & { queuedOffline: boolean };
        }
        throw err;
      }
    },
    onSuccess: (_data) => {
      if ((_data as { queuedOffline?: boolean })?.queuedOffline) {
        showSuccessToast('Lesson log saved offline — will sync when online');
        setChapterTitle('');
        setTopicCovered('');
        return;
      }
      const matchedRosterIds = (facultyBundleQuery.data?.roster_students || [])
        .filter((st) => {
          const stClassId = (st as { class_id?: string | null }).class_id;
          if (selectedSlot?.classId && stClassId) {
            return stClassId === selectedSlot.classId;
          }
          const slotLabel = `${st.class_grade || ''}-${st.section || ''}`.toLowerCase();
          return (
            Boolean(selectedSlot?.classTitle) &&
            slotLabel === selectedSlot?.classTitle?.toLowerCase()
          );
        })
        .map((st) => st.id)
        .filter((id): id is string => Boolean(id));

      if (matchedRosterIds.length > 0) {
        void dispatchPushNotification({
          institutionId:
            facultyBundleQuery.data?.teacher?.institution_id || user?.tenantId,
          title: `Syllabus Updated: ${selectedSlot?.subject || 'Class'}`,
          body: `${_data?.chapter_title || 'Daily lesson'} (${_data?.completion_pct ?? 0}% complete)`,
          category: 'homework',
          targetRoles: ['STUDENT'],
          targetUserIds: matchedRosterIds,
          route: '/(student)/(tabs)/academic',
        });
      }
      showSuccessToast('Lesson log saved for students & admin');
      setChapterTitle('');
      setTopicCovered('');
      void queryClient.invalidateQueries({ queryKey: ['faculty-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
    },
    onError: (err: unknown) => {
      showAppAlert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save lesson log.'
      );
    },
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
            <Text style={styles.headerTitle}>Master Timetable</Text>
            <Text style={styles.headerSubtitle}>Weekly faculty teaching schedule</Text>
          </View>
        </View>

        <View style={styles.headerDayBadge}>
          <Calendar size={12} color="#059669" strokeWidth={2.5} />
          <Text style={styles.headerDayBadgeText}>
            {selectedDay.substring(0, 3).toUpperCase()}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              facultyTimetableQuery.isRefetching || facultyBundleQuery.isRefetching
            }
            onRefresh={() => {
              void facultyTimetableQuery.refetch();
              void facultyBundleQuery.refetch();
            }}
          />
        }
      >
        {/* Day Selector Horizontal Scroll */}
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.daySelectorRow}
          >
            {WEEK_DAYS.map((day) => {
              const isSelected = selectedDay === day;
              return (
                <Pressable
                  key={day}
                  onPress={() => setSelectedDay(day)}
                  style={[
                    styles.dayPill,
                    isSelected && styles.dayPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayPillText,
                      isSelected && styles.dayPillTextActive,
                    ]}
                  >
                    {day.substring(0, 3)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Schedule List */}
        {facultyBundleQuery.isError &&
          (!facultyTimetableQuery.isEnabled || facultyTimetableQuery.isError) &&
          facultySlots.length === 0 && (
          <QueryErrorBanner
            message={getApiErrorMessage(
              facultyTimetableQuery.error || facultyBundleQuery.error,
              'Unable to load timetable'
            )}
            onRetry={() => {
              void facultyBundleQuery.refetch();
              if (facultyTimetableQuery.isEnabled) {
                void facultyTimetableQuery.refetch();
              }
            }}
            isRetrying={facultyTimetableQuery.isRefetching || facultyBundleQuery.isRefetching}
          />
        )}

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>{selectedDay}&apos;s Lectures</Text>
          <Text style={styles.sectionMeta}>{facultySlots.length} Sessions</Text>
        </View>

        {facultyTimetableQuery.isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#059669" />
            <Text style={styles.loadingText}>Loading schedule...</Text>
          </View>
        ) : facultySlots.length > 0 ? (
          <FlatList
            data={facultySlots}
            scrollEnabled={false}
            contentContainerStyle={styles.slotsList}
            keyExtractor={(slot, idx) =>
              slot.id || `${slot.subject}-${slot.periodNumber}-${idx}`
            }
            renderItem={({ item }) => (
              <TimetableSlotRow slot={item} onSelect={setSelectedSlot} />
            )}
          />
        ) : (
          <View style={styles.emptyContainer}>
            <Calendar size={38} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Lectures on {selectedDay}</Text>
            <Text style={styles.emptyDesc}>
              No teaching periods or institutional sessions allocated for this day in the timetable.
            </Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Lecture Period Dossier Modal */}
      <Modal
        visible={Boolean(selectedSlot)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedSlot(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => setSelectedSlot(null)}
          />
          <View style={styles.modalSheetContainer}>
            <View style={styles.modalHandle} />

            <View style={styles.dossierHeaderRow}>
              <View style={styles.dossierIconBox}>
                <BookOpen size={22} color="#059669" strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>{selectedSlot?.subject || 'Lecture Period'}</Text>
                <Text style={styles.dossierSubtitle}>
                  {selectedSlot?.day || selectedDay} • Period {selectedSlot?.periodNumber || 1}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedSlot(null)}
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Metrics */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>TIMING</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedSlot?.timeRange ||
                      (selectedSlot?.startTime && selectedSlot?.endTime
                        ? `${selectedSlot.startTime} - ${selectedSlot.endTime}`
                        : 'Scheduled')}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>ROOM</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedSlot?.room || '—'}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>CLASS</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#059669' }]}>
                    {selectedSlot?.classTitle || '—'}
                  </Text>
                </View>
              </View>

              {/* Recent Saved Lesson Logs for This Period */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Recent Period Lesson Logs</Text>
                {(() => {
                  const slotSubject = (selectedSlot?.subject || '').toLowerCase();
                  const periodLogs = (facultyBundleQuery.data?.lesson_logs || [])
                    .filter((log) => {
                      if (selectedSlot?.classId && log.class_id && log.class_id !== selectedSlot.classId) {
                        return false;
                      }
                      if (selectedSlot?.subjectId && log.subject_id) {
                        return log.subject_id === selectedSlot.subjectId;
                      }
                      return !slotSubject || (log.subject_name || '').toLowerCase() === slotSubject;
                    })
                    .slice(0, 4);

                  if (periodLogs.length === 0) {
                    return (
                      <Text style={{ fontSize: 13, color: '#64748B', paddingVertical: 6 }}>
                        No lesson logs recorded for this period yet.
                      </Text>
                    );
                  }

                  return periodLogs.map((log, idx) => (
                    <View
                      key={log.id || `${log.lesson_date}-${idx}`}
                      style={[
                        styles.agendaItem,
                        idx === periodLogs.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <CheckCircle2 size={15} color="#059669" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.agendaText} numberOfLines={1}>
                          {log.chapter_title}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                          {log.lesson_date} • {log.completion_pct ?? 0}% complete
                          {log.topic_covered ? ` • ${log.topic_covered}` : ''}
                        </Text>
                      </View>
                    </View>
                  ));
                })()}
              </View>

              {/* Lesson & Syllabus Log */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Log Daily Lesson &amp; Syllabus Progress</Text>
                <TextInput
                  value={chapterTitle}
                  onChangeText={setChapterTitle}
                  placeholder="Chapter or topic covered"
                  placeholderTextColor="#94A3B8"
                  style={styles.lessonInput}
                />
                <TextInput
                  value={topicCovered}
                  onChangeText={setTopicCovered}
                  placeholder="Optional subtopics or homework notes..."
                  placeholderTextColor="#94A3B8"
                  style={styles.lessonInput}
                />
                <View style={styles.pctRow}>
                  {['25', '50', '75', '100'].map((pctVal) => (
                    <Pressable
                      key={pctVal}
                      onPress={() => setCompletionPct(pctVal)}
                      style={[
                        styles.pctChip,
                        completionPct === pctVal && styles.pctChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pctChipText,
                          completionPct === pctVal && styles.pctChipTextActive,
                        ]}
                      >
                        {pctVal}%
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    disabled={logLessonMutation.isPending}
                    onPress={() => logLessonMutation.mutate()}
                    style={styles.saveLessonBtn}
                  >
                    <Text style={styles.saveLessonBtnText}>
                      {logLessonMutation.isPending ? 'Saving...' : 'Save Log'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Quick Institutional Actions */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Related Institutional Tools</Text>
                <TouchableOpacity
                  onPress={() => {
                    setSelectedSlot(null);
                    router.push('/(teacher)/assigned-classes');
                  }}
                  style={styles.quickToolLink}
                >
                  <GraduationCap size={16} color="#059669" />
                  <Text style={styles.quickToolLinkText}>Inspect Enrolled Class Roster</Text>
                  <ChevronRight size={14} color="#94A3B8" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setSelectedSlot(null);
                    router.push('/(teacher)/materials');
                  }}
                  style={[styles.quickToolLink, { borderBottomWidth: 0 }]}
                >
                  <FileText size={16} color="#059669" />
                  <Text style={styles.quickToolLinkText}>Distribute Study Material</Text>
                  <ChevronRight size={14} color="#94A3B8" />
                </TouchableOpacity>
              </View>
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setSelectedSlot(null)}
              style={styles.dossierPrimaryBtn}
            >
              <Text style={styles.dossierPrimaryBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  headerDayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  headerDayBadgeText: {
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
  daySelectorRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayPillActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  dayPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  dayPillTextActive: {
    color: '#FFFFFF',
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
  slotsList: {
    gap: 10,
  },
  slotCard: {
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
  slotTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  timeTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  roomTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roomTagText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  slotBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subjectIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectInfoCol: {
    flex: 1,
  },
  subjectTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  subjectClassMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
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
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dossierCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierScroll: {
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
    fontSize: 14,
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
  agendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  agendaText: {
    fontSize: 12.5,
    color: '#334155',
    flex: 1,
  },
  quickToolLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  quickToolLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
  },
  dossierPrimaryBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  dossierPrimaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  slotBreakCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  slotFreeCard: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  timeBreakTag: {
    backgroundColor: '#FEF3C7',
  },
  timeBreakTagText: {
    color: '#B45309',
  },
  timeFreeTag: {
    backgroundColor: '#E2E8F0',
  },
  timeFreeTagText: {
    color: '#475569',
  },
  subjectBreakIconBox: {
    backgroundColor: '#FEF3C7',
  },
  subjectFreeIconBox: {
    backgroundColor: '#F1F5F9',
  },
  mutedSlotTitle: {
    color: '#475569',
    fontWeight: '700',
  },
  lessonInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0F172A',
    marginBottom: 8,
  },
  pctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pctChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  pctChipActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  pctChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  pctChipTextActive: {
    color: '#059669',
  },
  saveLessonBtn: {
    marginLeft: 'auto',
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  saveLessonBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

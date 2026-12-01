import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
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
import { supabaseDataService } from '@/services/supabase';
import { useAuthStore } from '@/store/authStore';
import { FacultyTimetableSlot } from '@/types/api';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TeacherTimetableScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedDay, setSelectedDay] = useState('Monday');
  const [selectedSlot, setSelectedSlot] = useState<FacultyTimetableSlot | null>(null);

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
      supabaseDataService.getFacultyBundle(user!.userId, user?.tenantId),
    enabled: Boolean(user?.userId),
  });

  const facultyTimetableQuery = useQuery({
    queryKey: ['teacher-timetable', user?.userId, selectedDay],
    queryFn: () => teacherService.getTimetable(user!.userId, selectedDay),
    enabled: Boolean(user?.userId),
  });

  const facultySlots: FacultyTimetableSlot[] = useMemo(() => {
    const dbRows = facultyBundleQuery.data?.timetable ?? [];
    if (dbRows.length > 0) {
      return dbRows
        .filter((r) => r.day_of_week?.toLowerCase() === selectedDay.toLowerCase())
        .sort((a, b) => a.period_number - b.period_number)
        .map((r) => ({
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
        }));
    }
    return facultyTimetableQuery.data?.daySchedule ?? [];
  }, [facultyBundleQuery.data?.timetable, facultyTimetableQuery.data?.daySchedule, selectedDay]);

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
          <View style={styles.slotsList}>
            {facultySlots.map((slot, idx) => (
              <TouchableOpacity
                key={slot.id || `${slot.subject}-${slot.periodNumber}-${idx}`}
                style={styles.slotCard}
                activeOpacity={0.75}
                onPress={() => setSelectedSlot(slot)}
              >
                <View style={styles.slotTimeRow}>
                  <View style={styles.timeTag}>
                    <Clock size={13} color="#059669" strokeWidth={2.2} />
                    <Text style={styles.timeTagText}>
                      {slot.timeRange ||
                        (slot.startTime && slot.endTime
                          ? `${slot.startTime} - ${slot.endTime}`
                          : `Period ${slot.periodNumber}`)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={styles.roomTag}>
                      <MapPin size={12} color="#64748B" />
                      <Text style={styles.roomTagText}>
                        {slot.room || '—'}
                      </Text>
                    </View>
                    <ChevronRight size={14} color="#94A3B8" />
                  </View>
                </View>

                <View style={styles.slotBody}>
                  <View style={styles.subjectIconBox}>
                    <BookOpen size={20} color="#059669" strokeWidth={2.2} />
                  </View>
                  <View style={styles.subjectInfoCol}>
                    <Text style={styles.subjectTitle}>{slot.subject}</Text>
                    <Text style={styles.subjectClassMeta}>
                      {slot.classTitle || '—'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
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
        <View style={styles.modalBackdrop}>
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

              {/* Lesson & Syllabus Checklist */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Session Agenda & Topic Tracker</Text>
                <View style={styles.agendaItem}>
                  <CheckCircle2 size={15} color="#059669" />
                  <Text style={styles.agendaText}>Curriculum topic delivery & lecture notes</Text>
                </View>
                <View style={styles.agendaItem}>
                  <CheckCircle2 size={15} color="#059669" />
                  <Text style={styles.agendaText}>Student engagement & interactive Q&A</Text>
                </View>
                <View style={[styles.agendaItem, { borderBottomWidth: 0 }]}>
                  <CheckCircle2 size={15} color="#059669" />
                  <Text style={styles.agendaText}>Homework assignment / classroom assessment</Text>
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
        </View>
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
});

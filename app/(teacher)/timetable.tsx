import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  MapPin,
} from 'lucide-react-native';
import { teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { FacultyTimetableSlot } from '@/types/api';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TeacherTimetableScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedDay, setSelectedDay] = useState('Monday');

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

  const facultyTimetableQuery = useQuery({
    queryKey: ['teacher-timetable', user?.userId, selectedDay],
    queryFn: () => teacherService.getTimetable(user!.userId, selectedDay),
    enabled: Boolean(user?.userId),
  });

  const facultySlots: FacultyTimetableSlot[] =
    facultyTimetableQuery.data?.daySchedule ?? [];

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
            refreshing={facultyTimetableQuery.isRefetching}
            onRefresh={() => {
              void facultyTimetableQuery.refetch();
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
              <View key={slot.id || `${slot.subject}-${slot.periodNumber}-${idx}`} style={styles.slotCard}>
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
                  <View style={styles.roomTag}>
                    <MapPin size={12} color="#64748B" />
                    <Text style={styles.roomTagText}>
                      {slot.room || 'Room 101'}
                    </Text>
                  </View>
                </View>

                <View style={styles.slotBody}>
                  <View style={styles.subjectIconBox}>
                    <BookOpen size={20} color="#059669" strokeWidth={2.2} />
                  </View>
                  <View style={styles.subjectInfoCol}>
                    <Text style={styles.subjectTitle}>{slot.subject}</Text>
                    <Text style={styles.subjectClassMeta}>
                      {slot.classTitle || 'Classroom Lecture'}
                    </Text>
                  </View>
                </View>
              </View>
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
});

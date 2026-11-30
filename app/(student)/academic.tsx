import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  MapPin,
  User,
  X,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { TimetableSlot } from '@/types/api';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

export default function StudentAcademicScreen() {
  const router = useRouter();
  const [selectedSlot, setSelectedSlot] = useState<{
    slot: TimetableSlot;
    day: string;
    className: string;
  } | null>(null);

  const timetableQuery = useQuery({
    queryKey: ['timetable'],
    queryFn: () => studentService.getTimetable(),
  });

  const handleBack = useCallback(() => {
    if (selectedSlot) {
      setSelectedSlot(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    }
  }, [router, selectedSlot]);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedSlot) {
        setSelectedSlot(null);
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [selectedSlot]);

  const schedule = timetableQuery.data?.schedule ?? {};
  const classKeys = Object.keys(schedule);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          {router.canGoBack() && (
            <Pressable
              onPress={handleBack}
              style={styles.headerBackCircle}
              accessibilityLabel="Go back"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft size={18} color="#0066FF" strokeWidth={2.5} />
            </Pressable>
          )}
          <View style={styles.headerIconCircle}>
            <Calendar size={20} color="#0066FF" strokeWidth={2.4} />
          </View>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Academic Timetable</Text>
            <Text style={styles.headerSubtitle}>
              {timetableQuery.data?.academicYear
                ? `Academic Year ${timetableQuery.data.academicYear}`
                : 'Active Term Schedule'}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={timetableQuery.isRefetching}
            onRefresh={() => void timetableQuery.refetch()}
          />
        }
      >
        {timetableQuery.isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color="#0066FF" size="small" />
            <Text style={styles.loadingText}>Fetching academic schedule...</Text>
          </View>
        ) : classKeys.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Calendar size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Timetable Published</Text>
            <Text style={styles.emptyDesc}>
              Institutional lecture slots have not been released for this term yet.
            </Text>
          </View>
        ) : (
          <View style={styles.classesContainer}>
            {classKeys.map((className) => {
              const days = schedule[className] ?? {};
              return (
                <View key={className} style={styles.classSection}>
                  <View style={styles.classNameBadge}>
                    <GraduationCap size={15} color="#0066FF" />
                    <Text style={styles.classNameText}>{className}</Text>
                  </View>

                  {Object.entries(days).map(([day, slots]) => (
                    <View key={day} style={styles.dayCard}>
                      <View style={styles.dayCardHeader}>
                        <Text style={styles.dayTitle}>{day}</Text>
                        <Text style={styles.slotsCountText}>{slots.length} Lectures</Text>
                      </View>

                      {slots.map((slot) => (
                        <AnimatedPressable
                          key={`${day}-${slot.period}`}
                          style={styles.slotRow}
                          scaleTo={0.97}
                          haptic="light"
                          onPress={() => {
                            void haptics.selection();
                            setSelectedSlot({ slot, day, className });
                          }}
                        >
                          <View style={styles.slotLeftInfo}>
                            <Text style={styles.slotSubject}>{slot.subject}</Text>
                            <View style={styles.slotMetaRow}>
                              <Text style={styles.slotMetaText}>
                                {slot.teacher} • Room {slot.room}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.slotRightCol}>
                            <View style={styles.timeBadge}>
                              <Clock size={11} color="#0066FF" />
                              <Text style={styles.timeBadgeText}>{slot.time}</Text>
                            </View>
                            <ChevronRight size={14} color="#94A3B8" />
                          </View>
                        </AnimatedPressable>
                      ))}
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Course & Lecture Session Dossier Modal */}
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
                <BookOpen size={22} color="#0066FF" strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dossierTitle}>
                  {selectedSlot?.slot.subject || 'Lecture Session'}
                </Text>
                <Text style={styles.dossierSubtitle}>
                  {selectedSlot?.day} • Period {selectedSlot?.slot.period} • {selectedSlot?.className}
                </Text>
              </View>
              <AnimatedPressable
                onPress={() => {
                  void haptics.selection();
                  setSelectedSlot(null);
                }}
                scaleTo={0.88}
                haptic="selection"
                style={styles.dossierCloseBtn}
                hitSlop={10}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </AnimatedPressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              {/* Metrics */}
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>TIME</Text>
                  <Text style={styles.dossierMetricVal}>{selectedSlot?.slot.time || '—'}</Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>ROOM</Text>
                  <Text style={styles.dossierMetricVal}>{selectedSlot?.slot.room || '—'}</Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>PERIOD</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#0066FF' }]}>
                    #{selectedSlot?.slot.period}
                  </Text>
                </View>
              </View>

              {/* Faculty Information */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Instructor & Course Delivery</Text>
                <View style={styles.infoRow}>
                  <User size={15} color="#0066FF" />
                  <Text style={styles.infoRowLabel}>Faculty Instructor</Text>
                  <Text style={styles.infoRowVal}>{selectedSlot?.slot.teacher || '—'}</Text>
                </View>
                <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                  <MapPin size={15} color="#0066FF" />
                  <Text style={styles.infoRowLabel}>Lecture Hall</Text>
                  <Text style={styles.infoRowVal}>Room {selectedSlot?.slot.room || '—'}</Text>
                </View>
              </View>

              {/* Preparation Checklist */}
              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Preparation & Checklist</Text>
                <View style={styles.checkItem}>
                  <CheckCircle2 size={15} color="#0066FF" />
                  <Text style={styles.checkItemText}>Carry required courseware & textbook</Text>
                </View>
                <View style={styles.checkItem}>
                  <CheckCircle2 size={15} color="#0066FF" />
                  <Text style={styles.checkItemText}>Review previous chapter homework notes</Text>
                </View>
                <View style={[styles.checkItem, { borderBottomWidth: 0 }]}>
                  <CheckCircle2 size={15} color="#0066FF" />
                  <Text style={styles.checkItemText}>Attendance mandatory for internal assessments</Text>
                </View>
              </View>
            </ScrollView>

            <AnimatedPressable
              scaleTo={0.96}
              haptic="selection"
              onPress={() => {
                void haptics.selection();
                setSelectedSlot(null);
              }}
              style={styles.dossierPrimaryBtn}
            >
              <Text style={styles.dossierPrimaryBtnText}>Done</Text>
            </AnimatedPressable>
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
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  headerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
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
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 16,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 32,
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  classesContainer: {
    gap: 18,
  },
  classSection: {
    gap: 12,
  },
  classNameBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  classNameText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0066FF',
  },
  dayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  dayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dayTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0066FF',
  },
  slotsCountText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  slotLeftInfo: {
    flex: 1,
    marginRight: 10,
  },
  slotSubject: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  slotMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  slotMetaText: {
    fontSize: 12,
    color: '#64748B',
  },
  slotRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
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
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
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
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  infoRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
    flex: 1,
  },
  infoRowVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  checkItemText: {
    fontSize: 12.5,
    color: '#334155',
    flex: 1,
  },
  dossierPrimaryBtn: {
    backgroundColor: '#0066FF',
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

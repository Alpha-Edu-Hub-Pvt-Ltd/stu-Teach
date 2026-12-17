import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react-native';
import {
  HomeroomStudentRecord,
  supabaseDataService,
} from '@/services/supabase';
import { formatLocalDateYmd } from '@/utils/date';
import { getApiErrorMessage } from '@/services/api';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';

interface StudentRegisterModalProps {
  visible: boolean;
  onClose: () => void;
  homeroom: string;
  institutionId: string;
  students: HomeroomStudentRecord[];
}

const ROW_HEIGHT = 34;
const HEADER_HEIGHT = 38;
const ROLL_COL_WIDTH = 38;
const NAME_COL_WIDTH = 114;
const DATE_COL_WIDTH = 24;
const SUMMARY_COL_WIDTH = 44;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StudentRegisterModal({
  visible,
  onClose,
  homeroom,
  institutionId,
  students,
}: StudentRegisterModalProps) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 0
  );
  const bottomInset = Math.max(insets.bottom, 12);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth()); // 0-indexed

  const isCurrentMonth =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth();
  const todayYmd = useMemo(() => formatLocalDateYmd(now), [now]);

  const daysInMonth = useMemo(
    () => new Date(selectedYear, selectedMonth + 1, 0).getDate(),
    [selectedMonth, selectedYear]
  );

  const monthPadded = String(selectedMonth + 1).padStart(2, '0');
  const monthStart = `${selectedYear}-${monthPadded}-01`;
  const monthEnd = `${selectedYear}-${monthPadded}-${String(daysInMonth).padStart(2, '0')}`;

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => {
      const rollA = parseInt(String(a.roll_number || ''), 10);
      const rollB = parseInt(String(b.roll_number || ''), 10);
      const hasRollA = !Number.isNaN(rollA);
      const hasRollB = !Number.isNaN(rollB);
      if (hasRollA && hasRollB && rollA !== rollB) return rollA - rollB;
      if (hasRollA !== hasRollB) return hasRollA ? -1 : 1;
      return (a.full_name || '').localeCompare(b.full_name || '');
    });
  }, [students]);

  const studentCodes = useMemo(
    () => sortedStudents.map((s) => s.student_code).filter(Boolean),
    [sortedStudents]
  );

  const registerQuery = useQuery({
    queryKey: [
      'homeroom-monthly-attendance',
      institutionId,
      homeroom,
      monthStart,
    ],
    queryFn: () =>
      supabaseDataService.getHomeroomMonthlyAttendance({
        institutionId,
        studentCodes,
        monthStart,
        monthEnd,
      }),
    enabled: visible && Boolean(institutionId) && studentCodes.length > 0,
    staleTime: 1000 * 60 * 5,
  });

  // Map: student_code -> Map<YYYY-MM-DD, normalizedStatus>
  const attendanceMap = useMemo(() => {
    const map = new Map<string, Map<string, 'P' | 'A' | 'L'>>();
    for (const row of registerQuery.data ?? []) {
      const code = (row.student_code || '').trim();
      const dateKey = (row.date || '').split('T')[0];
      if (!code || !dateKey) continue;
      const upper = (row.status || '').trim().toUpperCase();
      const mark: 'P' | 'A' | 'L' =
        upper === 'PRESENT'
          ? 'P'
          : upper === 'ABSENT'
            ? 'A'
            : 'L';
      let inner = map.get(code);
      if (!inner) {
        inner = new Map<string, 'P' | 'A' | 'L'>();
        map.set(code, inner);
      }
      inner.set(dateKey, mark);
    }
    return map;
  }, [registerQuery.data]);

  const dayColumns = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, idx) => {
      const dayNum = idx + 1;
      const d = new Date(selectedYear, selectedMonth, dayNum);
      const ymd = `${selectedYear}-${monthPadded}-${String(dayNum).padStart(2, '0')}`;
      return {
        dayNum,
        ymd,
        weekday: WEEKDAY_LETTERS[d.getDay()],
        isSunday: d.getDay() === 0,
        isToday: ymd === todayYmd,
      };
    });
  }, [daysInMonth, monthPadded, selectedMonth, selectedYear, todayYmd]);

  const goPrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(11);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (isCurrentMonth) return;
    if (selectedMonth === 11) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(0);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.safeContainer, { paddingBottom: bottomInset }]}>
        <StatusBar style="dark" />

        {/* Crisp Header */}
        <View style={[styles.header, { paddingTop: topInset + 10 }]}>
          <View style={styles.headerLeft}>
            <Pressable
              onPress={onClose}
              style={styles.backBtn}
              hitSlop={10}
              accessibilityLabel="Back to Home Class"
            >
              <ArrowLeft size={18} color="#059669" strokeWidth={2.4} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Student Register</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {homeroom} • {sortedStudents.length} Students
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => void registerQuery.refetch()}
            style={styles.refreshBtn}
            hitSlop={8}
            accessibilityLabel="Refresh register"
          >
            {registerQuery.isRefetching ? (
              <ActivityIndicator size="small" color="#059669" />
            ) : (
              <RotateCcw size={16} color="#059669" strokeWidth={2.2} />
            )}
          </Pressable>
        </View>

        {/* Month Selector & Compact Legend Bar */}
        <View style={styles.toolbar}>
          <View style={styles.monthSwitcher}>
            <Pressable
              onPress={goPrevMonth}
              style={styles.monthArrowBtn}
              hitSlop={8}
              accessibilityLabel="Previous month"
            >
              <ChevronLeft size={16} color="#334155" strokeWidth={2.4} />
            </Pressable>
            <Text style={styles.monthLabel}>
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </Text>
            <Pressable
              onPress={goNextMonth}
              disabled={isCurrentMonth}
              style={[
                styles.monthArrowBtn,
                isCurrentMonth && { opacity: 0.35 },
              ]}
              hitSlop={8}
              accessibilityLabel="Next month"
            >
              <ChevronRight size={16} color="#334155" strokeWidth={2.4} />
            </Pressable>
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, styles.cellPresent]}>
                <Check size={9} color="#059669" strokeWidth={3} />
              </View>
              <Text style={styles.legendText}>P</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, styles.cellAbsent]}>
                <X size={9} color="#DC2626" strokeWidth={3} />
              </View>
              <Text style={styles.legendText}>A</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, styles.cellLeave]}>
                <Text style={styles.leaveTinyText}>L</Text>
              </View>
              <Text style={styles.legendText}>Leave</Text>
            </View>
          </View>
        </View>

        {registerQuery.isError && (
          <View style={{ paddingHorizontal: 14 }}>
            <QueryErrorBanner
              message={getApiErrorMessage(
                registerQuery.error,
                'Unable to load attendance register'
              )}
              onRetry={() => void registerQuery.refetch()}
              isRetrying={registerQuery.isRefetching}
            />
          </View>
        )}

        {registerQuery.isLoading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#059669" />
            <Text style={styles.loadingText}>Loading monthly register...</Text>
          </View>
        ) : sortedStudents.length === 0 ? (
          <View style={styles.loadingState}>
            <Text style={styles.loadingText}>
              No students enrolled in {homeroom} yet.
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.verticalScroll}
            showsVerticalScrollIndicator
          >
            <View style={styles.matrixContainer}>
              {/* Sticky Left Pane: Roll No. + Student Name */}
              <View style={styles.leftPane}>
                {/* Header */}
                <View style={[styles.matrixHeaderRow, styles.leftHeaderRow]}>
                  <View style={[styles.rollCell, styles.headerCellBorder]}>
                    <Text style={styles.colHeaderText}>Roll</Text>
                  </View>
                  <View style={[styles.nameCell, styles.headerCellBorder]}>
                    <Text style={styles.colHeaderText}>Student Name</Text>
                  </View>
                </View>

                {/* Student Rows */}
                {sortedStudents.map((st, idx) => {
                  const isAltRow = idx % 2 === 1;
                  return (
                    <View
                      key={st.id}
                      style={[
                        styles.matrixRow,
                        isAltRow ? styles.rowAlt : styles.rowEven,
                      ]}
                    >
                      <View style={styles.rollCell}>
                        <Text style={styles.rollText} numberOfLines={1}>
                          {st.roll_number || String(idx + 1)}
                        </Text>
                      </View>
                      <View style={styles.nameCell}>
                        <Text style={styles.nameText} numberOfLines={1}>
                          {st.full_name}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Scrollable Right Pane: Dates (1..31) + P/A Summary */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                bounces={false}
              >
                <View>
                  {/* Date Header Row */}
                  <View style={styles.matrixHeaderRow}>
                    {dayColumns.map((col) => (
                      <View
                        key={col.ymd}
                        style={[
                          styles.dateHeaderCell,
                          col.isSunday && styles.sundayHeaderBg,
                          col.isToday && styles.todayHeaderBg,
                        ]}
                      >
                        <Text
                          style={[
                            styles.weekdayText,
                            col.isSunday && { color: '#DC2626' },
                            col.isToday && { color: '#059669' },
                          ]}
                        >
                          {col.weekday}
                        </Text>
                        <Text
                          style={[
                            styles.dayNumText,
                            col.isSunday && { color: '#DC2626' },
                            col.isToday && { color: '#059669', fontWeight: '900' },
                          ]}
                        >
                          {col.dayNum}
                        </Text>
                      </View>
                    ))}
                    <View style={styles.summaryHeaderCell}>
                      <Text style={styles.colHeaderText}>P / A</Text>
                    </View>
                  </View>

                  {/* Student Date Rows */}
                  {sortedStudents.map((st, idx) => {
                    const isAltRow = idx % 2 === 1;
                    const studentDays = attendanceMap.get(st.student_code);
                    let presentCount = 0;
                    let absentCount = 0;

                    return (
                      <View
                        key={st.id}
                        style={[
                          styles.matrixRow,
                          isAltRow ? styles.rowAlt : styles.rowEven,
                        ]}
                      >
                        {dayColumns.map((col) => {
                          const mark = studentDays?.get(col.ymd);
                          if (mark === 'P') presentCount += 1;
                          if (mark === 'A') absentCount += 1;

                          return (
                            <View
                              key={col.ymd}
                              style={[
                                styles.dateCell,
                                col.isSunday && styles.sundayCellBg,
                                col.isToday && styles.todayCellBg,
                              ]}
                            >
                              {mark === 'P' ? (
                                <View style={[styles.markSquare, styles.cellPresent]}>
                                  <Check size={10} color="#059669" strokeWidth={3} />
                                </View>
                              ) : mark === 'A' ? (
                                <View style={[styles.markSquare, styles.cellAbsent]}>
                                  <X size={10} color="#DC2626" strokeWidth={3} />
                                </View>
                              ) : mark === 'L' ? (
                                <View style={[styles.markSquare, styles.cellLeave]}>
                                  <Text style={styles.leaveTinyText}>L</Text>
                                </View>
                              ) : (
                                <Text style={styles.unmarkedDot}>·</Text>
                              )}
                            </View>
                          );
                        })}

                        <View style={styles.summaryCell}>
                          <Text style={styles.summaryPText}>{presentCount}</Text>
                          <Text style={styles.summarySep}>/</Text>
                          <Text style={styles.summaryAText}>{absentCount}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  monthArrowBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    minWidth: 106,
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 15,
    height: 15,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  verticalScroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  matrixContainer: {
    flexDirection: 'row',
  },
  leftPane: {
    width: ROLL_COL_WIDTH + NAME_COL_WIDTH,
    borderRightWidth: 1,
    borderRightColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    zIndex: 2,
  },
  matrixHeaderRow: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  leftHeaderRow: {
    backgroundColor: '#F1F5F9',
  },
  headerCellBorder: {
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  colHeaderText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  rollCell: {
    width: ROLL_COL_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
    paddingHorizontal: 4,
  },
  nameCell: {
    width: NAME_COL_WIDTH,
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  matrixRow: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowEven: {
    backgroundColor: '#FFFFFF',
  },
  rowAlt: {
    backgroundColor: '#F8FAFC',
  },
  rollText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  nameText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  dateHeaderCell: {
    width: DATE_COL_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  sundayHeaderBg: {
    backgroundColor: '#FEF2F2',
  },
  todayHeaderBg: {
    backgroundColor: '#ECFDF5',
  },
  weekdayText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#94A3B8',
    lineHeight: 10,
  },
  dayNumText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#334155',
    lineHeight: 13,
  },
  dateCell: {
    width: DATE_COL_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
  },
  sundayCellBg: {
    backgroundColor: 'rgba(254, 242, 242, 0.35)',
  },
  todayCellBg: {
    backgroundColor: 'rgba(236, 253, 245, 0.45)',
  },
  markSquare: {
    width: 17,
    height: 17,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellPresent: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  cellAbsent: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  cellLeave: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  leaveTinyText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#D97706',
  },
  unmarkedDot: {
    fontSize: 13,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  summaryHeaderCell: {
    width: SUMMARY_COL_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  summaryCell: {
    width: SUMMARY_COL_WIDTH,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  summaryPText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  summarySep: {
    fontSize: 10,
    color: '#94A3B8',
  },
  summaryAText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DC2626',
  },
});

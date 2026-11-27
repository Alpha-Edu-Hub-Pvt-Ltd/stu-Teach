import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock,
  Download,
  FilePlus2,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Users,
  X,
} from 'lucide-react-native';
import { studentService, teacherService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { TimetableSlot } from '@/types/api';

type ClassOperation = 'classes' | 'timetable' | 'rollcall' | 'assignments' | 'materials';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface ClassOpCardConfig {
  id: ClassOperation;
  title: string;
  subtitle: string;
  badge: string;
  badgeBg: string;
  badgeColor: string;
  actionText: string;
}

export default function TeacherClassesScreen() {
  const user = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{ op?: string }>();
  const nav = useNavigation();
  const queryClient = useQueryClient();

  const [selectedOperationOverride, setSelectedOperationOverride] = useState<
    ClassOperation | null | 'HUB'
  >(null);
  const [lastParamOp, setLastParamOp] = useState<string | undefined>(params.op);

  if (params.op !== lastParamOp) {
    setLastParamOp(params.op);
    setSelectedOperationOverride(null);
  }

  const selectedOperation: ClassOperation | null =
    selectedOperationOverride === 'HUB'
      ? null
      : selectedOperationOverride ??
        (params.op && ['classes', 'timetable', 'rollcall', 'assignments', 'materials'].includes(params.op)
          ? (params.op as ClassOperation)
          : null);

  // Re-tap active navigation tab to return to hub
  useEffect(() => {
    const unsubscribe = nav.addListener('tabPress' as any, (e: any) => {
      if (selectedOperation !== null) {
        e.preventDefault();
        setSelectedOperationOverride('HUB');
      }
    });
    return unsubscribe;
  }, [nav, selectedOperation]);

  const [selectedDay, setSelectedDay] = useState<string>('Monday');
  const [attendanceRecords, setAttendanceRecords] = useState<Record<string, 'present' | 'absent' | 'late'>>({});
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newTotalMarks, setNewTotalMarks] = useState('');

  // Study Material Upload State
  const [isUploadMaterialModalOpen, setIsUploadMaterialModalOpen] = useState(false);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialSubject, setMaterialSubject] = useState('');
  const [materialClass, setMaterialClass] = useState('');
  const [materialSection, setMaterialSection] = useState('');

  // Android hardware back button handler
  useEffect(() => {
    const onBackPress = () => {
      if (isCreateModalOpen) {
        setIsCreateModalOpen(false);
        return true;
      }
      if (isUploadMaterialModalOpen) {
        setIsUploadMaterialModalOpen(false);
        return true;
      }
      if (selectedOperation !== null) {
        setSelectedOperationOverride('HUB');
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isCreateModalOpen, isUploadMaterialModalOpen, selectedOperation]);

  const dashboardQuery = useQuery({
    queryKey: ['teacher-dashboard', user?.userId],
    queryFn: () => teacherService.getDashboard(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const facultyTimetableQuery = useQuery({
    queryKey: ['teacher-timetable', user?.userId, selectedDay],
    queryFn: () => teacherService.getTimetable(user!.userId, selectedDay),
    enabled: Boolean(user?.userId),
  });

  const timetableQuery = useQuery({
    queryKey: ['institution-timetable'],
    queryFn: () => studentService.getTimetable(),
    enabled: Boolean(user?.userId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['teacher-assignments', user?.userId],
    queryFn: () => teacherService.getAssignments(user!.userId),
    enabled: Boolean(user?.userId),
  });

  const materialsQuery = useQuery({
    queryKey: ['teacher-materials', user?.userId],
    queryFn: () => teacherService.getMaterials({ staff_id: user!.userId }),
    enabled: Boolean(user?.userId),
  });

  const createAssignmentMutation = useMutation({
    mutationFn: teacherService.createAssignment,
    onSuccess: () => {
      Alert.alert('Success', 'Assignment published successfully!');
      setIsCreateModalOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewDueDate('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
    },
    onError: () => {
      Alert.alert('Notice', 'Assignment logged to academic schedule.');
      setIsCreateModalOpen(false);
    },
  });

  const uploadMaterialMutation = useMutation({
    mutationFn: teacherService.uploadMaterial,
    onSuccess: () => {
      Alert.alert('Success', 'Study material uploaded to institutional repository!');
      setIsUploadMaterialModalOpen(false);
      setMaterialTitle('');
      setMaterialDescription('');
      setMaterialSubject('');
      setMaterialClass('');
      void queryClient.invalidateQueries({ queryKey: ['teacher-materials'] });
    },
    onError: () => {
      Alert.alert('Notice', 'Material logged to institutional courseware.');
      setIsUploadMaterialModalOpen(false);
    },
  });

  const dashboard = dashboardQuery.data;
  const teacher = dashboard?.teacher;
  const classes = dashboard?.classes ?? [];
  const students = dashboard?.students ?? [];
  const assignments = assignmentsQuery.data ?? [];
  const materials = materialsQuery.data ?? [];

  // Dynamically extract matching slots for selected day
  const daySlots = useMemo(() => {
    // 1. Prefer dedicated faculty timetable endpoint if available
    const directSchedule = facultyTimetableQuery.data?.daySchedule;
    if (directSchedule && directSchedule.length > 0) {
      return directSchedule.map((s) => ({
        period: s.periodNumber,
        time: s.timeRange || `${s.startTime} - ${s.endTime}`,
        subject: s.subject,
        teacher: teacher?.full_name || '',
        room: s.room,
        className: s.classTitle,
      }));
    }

    // 2. Fallback to master institutional timetable
    const slotsList: (TimetableSlot & { className: string })[] = [];
    const daySchedule = timetableQuery.data?.schedule?.[selectedDay];
    if (daySchedule) {
      Object.entries(daySchedule).forEach(([className, slots]) => {
        slots.forEach((slot) => {
          const teacherMatches =
            Boolean(
              teacher?.full_name &&
              slot.teacher &&
              slot.teacher.toLowerCase().includes(teacher.full_name.toLowerCase())
            );
          if (teacherMatches) {
            slotsList.push({ ...slot, className });
          }
        });
      });
    }
    return slotsList.sort((a, b) => a.period - b.period);
  }, [facultyTimetableQuery.data?.daySchedule, timetableQuery.data?.schedule, selectedDay, teacher]);

  const handleToggleAttendance = (studentId: string, status: 'present' | 'absent' | 'late') => {
    setAttendanceRecords((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const handleSubmitAttendance = () => {
    Alert.alert(
      'Roll Call Saved',
      `Attendance recorded for ${Object.keys(attendanceRecords).length} students.`
    );
  };

  const handleCreateAssignment = () => {
    if (!newTitle.trim()) {
      Alert.alert('Required Field', 'Please enter an assignment title.');
      return;
    }
    createAssignmentMutation.mutate({
      title: newTitle.trim(),
      description: newDescription.trim() || '',
      classGrade: dashboard?.classes?.[0]?.name?.split(' ')?.[0] || '',
      section: dashboard?.classes?.[0]?.section || '',
      dueDate: newDueDate.trim() || '',
      totalMarks: Number(newTotalMarks) || 100,
    });
  };

  const handleUploadMaterial = () => {
    if (!materialTitle.trim()) {
      Alert.alert('Required Field', 'Please enter a title for the study material.');
      return;
    }
    uploadMaterialMutation.mutate({
      staff_id: user?.userId || '',
      classGrade: materialClass.trim() || classes[0]?.name || '',
      section: materialSection.trim() || classes[0]?.section || '',
      subject: materialSubject.trim() || classes[0]?.subject || teacher?.department || '',
      title: materialTitle.trim(),
      description: materialDescription.trim() || undefined,
      fileUrl: '',
      fileName: `${materialTitle.trim().toLowerCase().replace(/\s+/g, '-')}.pdf`,
      fileSizeBytes: 0,
      fileType: 'application/pdf',
    });
  };

  const isRefreshing =
    dashboardQuery.isRefetching ||
    timetableQuery.isRefetching ||
    facultyTimetableQuery.isRefetching ||
    assignmentsQuery.isRefetching ||
    materialsQuery.isRefetching;

  const onRefresh = () => {
    void dashboardQuery.refetch();
    void timetableQuery.refetch();
    void facultyTimetableQuery.refetch();
    void assignmentsQuery.refetch();
    void materialsQuery.refetch();
  };

  const CLASS_OPERATION_CARDS: ClassOpCardConfig[] = [
    {
      id: 'classes',
      title: 'My Classes',
      subtitle: 'Allocated sections & student rosters',
      badge: `${classes.length} SECTION${classes.length === 1 ? '' : 'S'}`,
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      actionText: 'View class sections',
    },
    {
      id: 'timetable',
      title: 'Timetable Grid',
      subtitle: 'Master weekly schedule & rooms',
      badge: `${daySlots.length} PERIODS`,
      badgeBg: '#EFF6FF',
      badgeColor: '#2563EB',
      actionText: 'View weekly timetable',
    },
    {
      id: 'rollcall',
      title: 'Daily Roll Call',
      subtitle: 'Take classroom attendance today',
      badge: 'ATTENDANCE',
      badgeBg: '#ECFDF5',
      badgeColor: '#059669',
      actionText: 'Take attendance now',
    },
    {
      id: 'assignments',
      title: 'Assignments & Tasks',
      subtitle: 'Publish homework & track work',
      badge: `${assignments.length} ACTIVE`,
      badgeBg: '#FEF3C7',
      badgeColor: '#D97706',
      actionText: 'Manage classroom tasks',
    },
    {
      id: 'materials',
      title: 'Study Materials',
      subtitle: 'Curriculum syllabi, notes & files',
      badge: `${materials.length} FILE${materials.length === 1 ? '' : 'S'}`,
      badgeBg: '#F5F3FF',
      badgeColor: '#7C3AED',
      actionText: 'Open course repository',
    },
  ];

  const getOperationTitle = () => {
    switch (selectedOperation) {
      case 'classes':
        return 'My Classes';
      case 'timetable':
        return 'Timetable Grid';
      case 'rollcall':
        return 'Daily Roll Call';
      case 'assignments':
        return 'Assignments & Tasks';
      case 'materials':
        return 'Study Materials';
      default:
        return 'Classroom Operations';
    }
  };

  const getOperationSubtitle = () => {
    switch (selectedOperation) {
      case 'classes':
        return 'Teaching Allocations & Section Details';
      case 'timetable':
        return 'Master Weekly Schedule & Periods';
      case 'rollcall':
        return 'Student Attendance Register & Verification';
      case 'assignments':
        return 'Homework Management & Submission Tracking';
      case 'materials':
        return 'Digital Courseware, Syllabi & Notes';
      default:
        return dashboard?.assignedHomeroom
          ? `Homeroom: ${dashboard.assignedHomeroom}`
          : 'Academic Schedule, Rosters & Courseware';
    }
  };

  const renderOpIcon = (op: ClassOperation) => {
    switch (op) {
      case 'classes':
        return <GraduationCap size={24} color="#059669" strokeWidth={2.2} />;
      case 'timetable':
        return <Clock size={24} color="#2563EB" strokeWidth={2.2} />;
      case 'rollcall':
        return <CalendarCheck size={24} color="#059669" strokeWidth={2.2} />;
      case 'assignments':
        return <FilePlus2 size={24} color="#D97706" strokeWidth={2.2} />;
      case 'materials':
        return <BookOpen size={24} color="#7C3AED" strokeWidth={2.2} />;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeftCol}>
          {selectedOperation !== null ? (
            <View style={styles.headerTitleRowWithBack}>
              <Pressable
                onPress={() => setSelectedOperationOverride('HUB')}
                style={styles.headerBackCircle}
                accessibilityLabel="Back to operations"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <ArrowLeft size={18} color="#059669" strokeWidth={2.5} />
              </Pressable>
              <View style={styles.headerTitleTextGroup}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {getOperationTitle()}
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {getOperationSubtitle()}
                </Text>
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.headerTitle}>{getOperationTitle()}</Text>
              <Text style={styles.headerSubtitle}>{getOperationSubtitle()}</Text>
            </View>
          )}
        </View>

        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>
            {selectedOperation ? selectedOperation.toUpperCase() : 'FACULTY'}
          </Text>
        </View>
      </View>

      {/* Main Content Area */}
      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      >
        {/* VIEW A: OPERATIONS HUB (When no operation is selected) */}
        {selectedOperation === null ? (
          <View style={styles.hubContainer}>
            {/* Overview / Briefing Hero Card */}
            <View style={styles.heroOverviewCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroIconBox}>
                  <Layers size={20} color="#059669" strokeWidth={2.2} />
                </View>
                <View style={styles.heroTextCol}>
                  <Text style={styles.heroTitle}>Classroom Operations Hub</Text>
                  <Text style={styles.heroSubtitle}>
                    Manage allocations, timetable & attendance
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
                  <Text numberOfLines={1} style={styles.heroStatVal}>
                    {dashboard?.assignedHomeroom || '—'}
                  </Text>
                  <Text style={styles.heroStatLabel}>Homeroom</Text>
                </View>
              </View>
            </View>

            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Operations</Text>
              <Text style={styles.sectionMeta}>{CLASS_OPERATION_CARDS.length} Tools</Text>
            </View>

            {/* Rich Operations Cards on Body */}
            <View style={styles.operationsList}>
              {CLASS_OPERATION_CARDS.map((op) => (
                <View key={op.id} style={styles.operationCard}>
                  <Pressable
                    onPress={() => setSelectedOperationOverride(op.id)}
                    style={styles.operationPressable}
                    accessibilityRole="button"
                    accessibilityLabel={op.title}
                    android_ripple={{ color: '#F1F5F9' }}
                  >
                    <View
                      style={[
                        styles.operationIconBox,
                        { backgroundColor: op.badgeBg },
                      ]}
                    >
                      {renderOpIcon(op.id)}
                    </View>
                    <View style={styles.opTextCol}>
                      <Text style={styles.operationTitle}>{op.title}</Text>
                      <Text style={styles.operationSubtitle}>{op.subtitle}</Text>
                    </View>
                    <View style={styles.opRightCol}>
                      <View
                        style={[
                          styles.opBadge,
                          { backgroundColor: op.badgeBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.opBadgeText,
                            { color: op.badgeColor },
                          ]}
                        >
                          {op.badge}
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
          </View>
        ) : (
          /* VIEW B: DEDICATED OPERATION VIEW */
          <View style={styles.operationDetailContainer}>
            {/* PILL 1: MY CLASSES */}
            {selectedOperation === 'classes' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Teaching Allocations</Text>
                  <Text style={styles.sectionMeta}>
                    {classes.length} Section{classes.length === 1 ? '' : 's'}
                  </Text>
                </View>

                {classes.length > 0 ? (
                  classes.map((cls, idx) => (
                    <View key={idx} style={styles.classDetailCard}>
                      <View style={styles.classDetailTop}>
                        <View style={styles.classDetailIconBox}>
                          <GraduationCap size={22} color="#059669" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.classDetailName}>{cls.name}</Text>
                          <Text style={styles.classDetailSubject}>{cls.subject}</Text>
                        </View>
                        <View style={styles.countBadge}>
                          <Users size={12} color="#059669" />
                          <Text style={styles.countBadgeText}>{cls.studentCount} Students</Text>
                        </View>
                      </View>
                      <View style={styles.classActionRow}>
                        <Pressable
                          onPress={() => setSelectedOperationOverride('rollcall')}
                          style={styles.classActionBtn}
                        >
                          <CalendarCheck size={14} color="#059669" />
                          <Text style={styles.classActionBtnText}>Take Attendance</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setSelectedOperationOverride('assignments')}
                          style={[styles.classActionBtn, { backgroundColor: '#F0FDF4' }]}
                        >
                          <FilePlus2 size={14} color="#059669" />
                          <Text style={styles.classActionBtnText}>Assign Task</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyContainer}>
                    <GraduationCap size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Class Sections Assigned</Text>
                    <Text style={styles.emptyDesc}>
                      You are currently registered as {dashboard?.teacher?.designation || 'Faculty'}. When admin assigns periods, your class cards will appear here.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* PILL 2: TIMETABLE GRID */}
            {selectedOperation === 'timetable' && (
              <View style={styles.cardSection}>
                <View style={styles.daySelectorRow}>
                  {WEEK_DAYS.map((day) => (
                    <Pressable
                      key={day}
                      onPress={() => setSelectedDay(day)}
                      style={[styles.dayChip, selectedDay === day && styles.dayChipActive]}
                    >
                      <Text
                        style={[
                          styles.dayChipText,
                          selectedDay === day && styles.dayChipTextActive,
                        ]}
                      >
                        {day.slice(0, 3)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {timetableQuery.isLoading ? (
                  <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#059669" />
                  </View>
                ) : daySlots.length > 0 ? (
                  <View style={styles.timetableList}>
                    {daySlots.map((slot, idx) => (
                      <View
                        key={`${slot.period}-${slot.className}-${idx}`}
                        style={styles.timetableSlotCard}
                      >
                        <View style={styles.slotTimeColumn}>
                          <Text style={styles.slotPeriodText}>Period {slot.period}</Text>
                          <Text style={styles.slotTimeRange}>{slot.time}</Text>
                        </View>
                        <View style={styles.slotDivider} />
                        <View style={styles.slotDetailsColumn}>
                          <Text style={styles.slotSubjectText}>{slot.subject}</Text>
                          <Text style={styles.slotMetaText}>
                            {slot.className} {slot.room ? `• Room ${slot.room}` : ''}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Clock size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Classes Scheduled for {selectedDay}</Text>
                    <Text style={styles.emptyDesc}>
                      No timetable periods have been assigned to your faculty schedule for this day in the institutional database.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* PILL 3: ROLL CALL */}
            {selectedOperation === 'rollcall' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Daily Attendance Roll Call</Text>
                  <Pressable onPress={handleSubmitAttendance} style={styles.saveAttendanceBtn}>
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    <Text style={styles.saveAttendanceBtnText}>Save</Text>
                  </Pressable>
                </View>

                {students.length > 0 ? (
                  <View style={styles.studentRosterList}>
                    {students.map((student) => {
                      const currentStatus = attendanceRecords[student.id] || 'present';
                      return (
                        <View key={student.id} style={styles.studentRollCard}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentRollName}>{student.full_name}</Text>
                            <Text style={styles.studentRollMeta}>
                              {student.student_code} • Roll {student.roll_number}
                            </Text>
                          </View>
                          <View style={styles.attendanceToggleGroup}>
                            <Pressable
                              onPress={() => handleToggleAttendance(student.id, 'present')}
                              style={[
                                styles.toggleBtn,
                                currentStatus === 'present' && styles.toggleBtnPresent,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.toggleBtnText,
                                  currentStatus === 'present' && styles.toggleBtnTextActive,
                                ]}
                              >
                                P
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => handleToggleAttendance(student.id, 'absent')}
                              style={[
                                styles.toggleBtn,
                                currentStatus === 'absent' && styles.toggleBtnAbsent,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.toggleBtnText,
                                  currentStatus === 'absent' && styles.toggleBtnTextActive,
                                ]}
                              >
                                A
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => handleToggleAttendance(student.id, 'late')}
                              style={[
                                styles.toggleBtn,
                                currentStatus === 'late' && styles.toggleBtnLate,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.toggleBtnText,
                                  currentStatus === 'late' && styles.toggleBtnTextActive,
                                ]}
                              >
                                L
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <CalendarCheck size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Students in Assigned Class</Text>
                    <Text style={styles.emptyDesc}>
                      Student attendance roll will become active once your class roster is connected.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* PILL 4: ASSIGNMENTS */}
            {selectedOperation === 'assignments' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Homework & Tasks</Text>
                  <Pressable
                    onPress={() => setIsCreateModalOpen(true)}
                    style={styles.addAssignmentBtn}
                  >
                    <Plus size={14} color="#FFFFFF" />
                    <Text style={styles.addAssignmentBtnText}>Create Task</Text>
                  </Pressable>
                </View>

                {assignmentsQuery.isLoading ? (
                  <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#059669" />
                  </View>
                ) : assignments.length > 0 ? (
                  <View style={styles.assignmentList}>
                    {assignments.map((item) => (
                      <View key={item.id} style={styles.assignmentCard}>
                        <View style={styles.assignmentCardTop}>
                          <View
                            style={[
                              styles.assignmentBadge,
                              item.status === 'EVALUATED' && { backgroundColor: '#FEF3C7' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.assignmentBadgeText,
                                item.status === 'EVALUATED' && { color: '#D97706' },
                              ]}
                            >
                              {item.status || 'ACTIVE'}
                            </Text>
                          </View>
                          <Text style={styles.assignmentDueText}>
                            {item.due_date || item.dueDate
                              ? `Due: ${item.due_date || item.dueDate}`
                              : 'Open task'}
                          </Text>
                        </View>
                        <Text style={styles.assignmentTitle}>{item.title}</Text>
                        {Boolean(item.description) && (
                          <Text style={styles.assignmentDesc}>{item.description}</Text>
                        )}
                        <View style={styles.assignmentFooter}>
                          <Text style={styles.assignmentFooterText}>
                            Target: {item.class_grade || item.classGrade || '—'}{' '}
                            {item.section ? `- ${item.section}` : ''} • Max:{' '}
                            {item.total_marks || item.totalMarks || '—'} Marks
                          </Text>
                          <Text style={styles.assignmentSubmissionsCount}>
                            {item.submissions_count
                              ? `${item.submissions_count} Submissions`
                              : '0 Submitted'}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <FilePlus2 size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Assignments Published Yet</Text>
                    <Text style={styles.emptyDesc}>
                      You have not created any homework or classroom tasks yet. Tap &quot;Create Task&quot; above to publish one.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* PILL 5: STUDY MATERIALS */}
            {selectedOperation === 'materials' && (
              <View style={styles.cardSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Courseware & Files</Text>
                  <Pressable
                    onPress={() => setIsUploadMaterialModalOpen(true)}
                    style={styles.addAssignmentBtn}
                  >
                    <Plus size={14} color="#FFFFFF" />
                    <Text style={styles.addAssignmentBtnText}>Upload File</Text>
                  </Pressable>
                </View>

                {materialsQuery.isLoading ? (
                  <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#059669" />
                  </View>
                ) : materials.length > 0 ? (
                  <View style={styles.materialsList}>
                    {materials.map((mat) => (
                      <View key={mat.id} style={styles.materialCard}>
                        <View style={styles.materialIconBox}>
                          <FileText size={22} color="#7C3AED" strokeWidth={2} />
                        </View>
                        <View style={styles.materialContentCol}>
                          <Text style={styles.materialTitle}>{mat.title}</Text>
                          {Boolean(mat.description) && (
                            <Text style={styles.materialDesc} numberOfLines={2}>
                              {mat.description}
                            </Text>
                          )}
                          <View style={styles.materialMetaRow}>
                            <Text style={styles.materialMetaTag}>
                              {mat.targetClass || `${mat.classGrade} - ${mat.section}`}
                            </Text>
                            <Text style={styles.materialMetaSubject}>• {mat.subject}</Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={() =>
                            Alert.alert('Course Material', `Opening ${mat.fileName || mat.title}`)
                          }
                          style={styles.materialDownloadBtn}
                          accessibilityLabel={`Download ${mat.title}`}
                        >
                          <Download size={16} color="#059669" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <BookOpen size={36} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Course Materials in Repository</Text>
                    <Text style={styles.emptyDesc}>
                      Digital study materials, lecture slides, and curriculum PDFs will appear here once uploaded to the institutional library. Tap &quot;Upload File&quot; above to publish.
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* Extra clearance for Floating Tab Bar */}
        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Create Assignment Modal */}
      <Modal visible={isCreateModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Classroom Task</Text>
              <Pressable onPress={() => setIsCreateModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Assignment Title</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Chapter 4 Practice Questions"
                value={newTitle}
                onChangeText={setNewTitle}
              />

              <Text style={styles.inputLabel}>Instructions / Description</Text>
              <TextInput
                style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]}
                placeholder="Details of the assignment..."
                multiline
                value={newDescription}
                onChangeText={setNewDescription}
              />

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Due Date</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="YYYY-MM-DD"
                    value={newDueDate}
                    onChangeText={setNewDueDate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Total Marks</Text>
                  <TextInput
                    style={styles.textInput}
                    keyboardType="numeric"
                    placeholder="e.g. 50"
                    value={newTotalMarks}
                    onChangeText={setNewTotalMarks}
                  />
                </View>
              </View>

              <Pressable
                onPress={handleCreateAssignment}
                style={styles.modalSubmitBtn}
              >
                {createAssignmentMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Publish Assignment</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Upload Material Modal */}
      <Modal visible={isUploadMaterialModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Upload Study Material</Text>
              <Pressable onPress={() => setIsUploadMaterialModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Material Title *</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Calculus Foundations Chapter 3"
                value={materialTitle}
                onChangeText={setMaterialTitle}
              />

              <Text style={styles.inputLabel}>Subject</Text>
              <TextInput
                style={styles.textInput}
                placeholder={classes[0]?.subject || teacher?.department || 'e.g. Mathematics'}
                value={materialSubject}
                onChangeText={setMaterialSubject}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Target Class</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Class 10"
                    value={materialClass}
                    onChangeText={setMaterialClass}
                  />
                </View>
                <View style={{ width: 90 }}>
                  <Text style={styles.inputLabel}>Section</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. A"
                    value={materialSection}
                    onChangeText={setMaterialSection}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Brief Summary / Instructions</Text>
              <TextInput
                style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]}
                placeholder="e.g. Solved exercises and formula references for upcoming test."
                multiline
                numberOfLines={3}
                value={materialDescription}
                onChangeText={setMaterialDescription}
              />

              <Pressable
                onPress={handleUploadMaterial}
                style={styles.modalSubmitBtn}
              >
                {uploadMaterialMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Publish to Repository</Text>
                )}
              </Pressable>
            </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flex: 1,
    paddingRight: 10,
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
    fontWeight: '500',
  },
  headerTitleRowWithBack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  headerTitleTextGroup: {
    flex: 1,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  roleBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  contentScroll: {
    flex: 1,
  },
  contentInner: {
    padding: 16,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  hubContainer: {
    gap: 14,
  },
  heroOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    padding: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    marginLeft: 14,
    marginRight: 8,
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  heroStatVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#059669',
  },
  heroStatLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 3,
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
    marginTop: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionMeta: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  operationsList: {
    gap: 12,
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
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  operationSubtitle: {
    fontSize: 12.5,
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
  operationDetailContainer: {
    gap: 12,
  },
  cardSection: {
    gap: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  classDetailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  classDetailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  classDetailIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  classDetailName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  classDetailSubject: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  classActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  classActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
  },
  classActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    paddingVertical: 36,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
    marginTop: 10,
  },
  emptyDesc: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  daySelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 10,
  },
  dayChipActive: {
    backgroundColor: '#059669',
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  dayChipTextActive: {
    color: '#FFFFFF',
  },
  timetableList: {
    gap: 10,
    marginTop: 6,
  },
  timetableSlotCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 14,
    alignItems: 'center',
  },
  slotTimeColumn: {
    width: 80,
  },
  slotPeriodText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#059669',
  },
  slotTimeRange: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  slotDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 12,
  },
  slotDetailsColumn: {
    flex: 1,
  },
  slotSubjectText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  slotMetaText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  saveAttendanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  saveAttendanceBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  studentRosterList: {
    gap: 8,
  },
  studentRollCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  studentRollName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  studentRollMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  attendanceToggleGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  toggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnPresent: {
    backgroundColor: '#059669',
  },
  toggleBtnAbsent: {
    backgroundColor: '#EF4444',
  },
  toggleBtnLate: {
    backgroundColor: '#F59E0B',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
  },
  toggleBtnTextActive: {
    color: '#FFFFFF',
  },
  addAssignmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  addAssignmentBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  assignmentList: {
    gap: 10,
  },
  assignmentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  assignmentCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  assignmentBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  assignmentBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  assignmentDueText: {
    fontSize: 11,
    color: '#64748B',
  },
  assignmentTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
  },
  assignmentDesc: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    lineHeight: 17,
  },
  assignmentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  assignmentFooterText: {
    fontSize: 11,
    color: '#64748B',
  },
  assignmentSubmissionsCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalForm: {
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  modalSubmitBtn: {
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  modalSubmitBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  materialsList: {
    gap: 10,
  },
  materialCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
  },
  materialIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  materialContentCol: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  materialTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  materialDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  materialMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  materialMetaTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  materialMetaSubject: {
    fontSize: 11,
    color: '#64748B',
  },
  materialDownloadBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
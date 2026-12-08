import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  FileText,
  FolderOpen,
  GraduationCap,
  PenTool,
  Send,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react-native';
import { studentService } from '@/services/auth';
import { supabaseDataService } from '@/services/supabase';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { showSuccessToast } from '@/store/toastStore';
import { fetchWithLocalFallback } from '@/utils/localCache';
import { useAuthStore } from '@/store/authStore';
import {
  AssignmentItem,
  StudentSubmission,
} from '@/features/assignments';
import { TimetableSlot } from '@/types/api';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { haptics } from '@/utils/haptics';

type AcademicTab = 'TIMETABLE' | 'ASSIGNMENTS' | 'MATERIALS';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

function getDefaultWeekDay(): string {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = dayNames[new Date().getDay()];
  return today === 'Sunday' ? 'Monday' : today;
}

export default function StudentAcademicScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [manualTab, setManualTab] = useState<{
    param?: string;
    tab: AcademicTab;
  } | null>(null);

  const paramTab: AcademicTab =
    params.tab === 'assignments'
      ? 'ASSIGNMENTS'
      : params.tab === 'materials'
        ? 'MATERIALS'
        : 'TIMETABLE';

  const activeTab: AcademicTab =
    manualTab && manualTab.param === params.tab ? manualTab.tab : paramTab;

  const setActiveTab = useCallback(
    (tab: AcademicTab) => {
      setManualTab({ param: params.tab, tab });
    },
    [params.tab]
  );

  // Timetable State
  const [selectedDay, setSelectedDay] = useState<string>(getDefaultWeekDay);
  const [selectedSlot, setSelectedSlot] = useState<{
    slot: TimetableSlot;
    day: string;
    className: string;
  } | null>(null);

  // Assignments Filter State
  const [assignmentFilter, setAssignmentFilter] = useState<'ALL' | 'PENDING' | 'SUBMITTED' | 'GRADED'>('ALL');

  // Test Attempt Runner State
  const [activeTestAssignment, setActiveTestAssignment] = useState<AssignmentItem | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [testResultSummary, setTestResultSummary] = useState<{
    obtainedMarks: number;
    maxMarks: number;
    percentage: number;
    correctCount: number;
    totalCount: number;
    assignment: AssignmentItem;
    selectedAnswers: Record<string, number>;
  } | null>(null);

  // Homework Submission Modal State
  const [activeHomeworkAssignment, setActiveHomeworkAssignment] = useState<AssignmentItem | null>(null);
  const [homeworkAnswerText, setHomeworkAnswerText] = useState('');
  const [pickedSubmissionFile, setPickedSubmissionFile] = useState<{
    uri: string;
    name: string;
    mimeType?: string;
    size?: number;
  } | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);

  // View Submission / Feedback Modal State
  const [reviewSubmission, setReviewSubmission] = useState<{
    assignment: AssignmentItem;
    submission?: StudentSubmission;
  } | null>(null);

  // Unified Subject Hub Modal State
  const [selectedSubjectHub, setSelectedSubjectHub] = useState<{
    key: string;
    subjectId: string | null;
    subjectName: string;
    subjectCode?: string;
    isElective: boolean;
    teacherName: string;
    periodsPerWeek: number;
    latestCompletionPct: number | null;
    lessonLogs: {
      id: string;
      chapter_title: string;
      topic_covered?: string | null;
      completion_pct: number;
      lesson_date: string;
      teacher_name?: string | null;
    }[];
    timetableSlots: {
      day: string;
      period: number;
      time: string;
      room: string;
      teacher: string;
    }[];
    assignments: AssignmentItem[];
    materials: any[];
    marks: {
      exam_id: string;
      subject: string;
      marks_obtained: number | null;
      max_marks: number;
      passing_marks: number;
      is_absent: boolean;
    }[];
  } | null>(null);

  // Queries
  const profileQuery = useQuery({
    queryKey: ['student-profile', user?.userId],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-profile:${user!.userId}`,
        () => studentService.getProfile(user!.userId)
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const studentBundleQuery = useQuery({
    queryKey: ['student-bundle', user?.userId, user?.tenantId],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-bundle:${user!.userId}:${user?.tenantId || 'default'}`,
        () => supabaseDataService.getStudentBundle(user!.userId, user?.tenantId)
      ),
    enabled: Boolean(user?.userId),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const timetableQuery = useQuery({
    queryKey: ['timetable'],
    queryFn: () =>
      fetchWithLocalFallback(
        `student-timetable:${user?.userId || 'anon'}`,
        () => studentService.getTimetable()
      ),
    staleTime: 1000 * 60 * 60 * 6,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const student =
    profileQuery.data ??
    (studentBundleQuery.data?.student as typeof profileQuery.data);
  const studentGrade =
    studentBundleQuery.data?.homeroom?.class_grade || student?.class_grade || '';
  const studentSection =
    studentBundleQuery.data?.homeroom?.section || student?.section || '';
  const hasActiveClass = Boolean(studentGrade && studentSection);
  const hasScheduleError = studentBundleQuery.isError && !studentBundleQuery.data;

  const assignmentsQuery = useQuery({
    queryKey: ['student-assignments', studentGrade, studentSection, user?.tenantId],
    queryFn: () =>
      studentService.getAssignments(studentGrade, studentSection, user?.tenantId),
    enabled: Boolean(user?.userId && hasActiveClass),
  });

  const submissionsQuery = useQuery({
    queryKey: ['student-submissions', user?.userId],
    queryFn: () => studentService.getSubmissions(user?.userId),
    enabled: Boolean(user?.userId),
  });

  const schedule = useMemo(() => {
    const dbRows = studentBundleQuery.data?.timetable ?? [];
    const periodSlots = studentBundleQuery.data?.period_slots ?? [];
    if (dbRows.length > 0) {
      const grouped: Record<
        string,
        Record<
          string,
          (TimetableSlot & { isBreak?: boolean })[]
        >
      > = {};
      for (const row of dbRows) {
        const clsKey = row.class_name || `${row.grade} - Section ${row.section}`;
        if (!grouped[clsKey]) grouped[clsKey] = {};
        if (!grouped[clsKey][row.day_of_week]) grouped[clsKey][row.day_of_week] = [];
        grouped[clsKey][row.day_of_week].push({
          period: row.period_number,
          time: row.time_slot || `${row.start_time} - ${row.end_time}`,
          subject: row.subject,
          teacher: row.teacher_name || '—',
          room: row.room_number || '—',
          isBreak: Boolean(row.is_break),
        });
      }

      const breakSlots = periodSlots.filter((ps) => ps.is_break);
      if (breakSlots.length > 0) {
        for (const clsDays of Object.values(grouped)) {
          for (const slots of Object.values(clsDays)) {
            for (const bs of breakSlots) {
              const alreadyExists = slots.some(
                (s) => s.isBreak && s.period === bs.slot_order
              );
              if (!alreadyExists) {
                slots.push({
                  period: bs.slot_order,
                  time: `${bs.start_time} - ${bs.end_time}`,
                  subject: bs.break_name || bs.label || 'Break',
                  teacher: 'Recess',
                  room: '—',
                  isBreak: true,
                });
              }
            }
            slots.sort((a, b) => a.period - b.period);
          }
        }
      }
      return grouped;
    }
    if (studentBundleQuery.data) {
      return {};
    }
    if (!hasActiveClass) return {};
    const rawSchedule = timetableQuery.data?.schedule ?? {};
    const gradeToken = studentGrade.toLowerCase();
    const matched: typeof rawSchedule = {};
    for (const [k, v] of Object.entries(rawSchedule)) {
      if (k.toLowerCase().includes(gradeToken)) {
        matched[k] = v;
      }
    }
    return matched;
  }, [
    hasActiveClass,
    studentBundleQuery.data,
    studentGrade,
    timetableQuery.data?.schedule,
  ]);
  const classKeys = Object.keys(schedule);

  const studyMaterials = useMemo(
    () => studentBundleQuery.data?.study_materials ?? [],
    [studentBundleQuery.data?.study_materials]
  );

  const assignments = useMemo<AssignmentItem[]>(() => {
    if (!hasActiveClass) return [];
    const bundleAsg = (studentBundleQuery.data?.assignments ?? []).map((db: any) => ({
      id: db.id,
      institutionId: db.institution_id,
      title: db.title,
      description: db.description || '',
      subject: db.subject || '',
      classGrade: db.class_grade || studentGrade,
      section: db.section || studentSection,
      targetClass: db.class_target || `${studentGrade}-${studentSection}`,
      teacherId: db.teacher_id || '',
      teacherName: db.teacher_name || '—',
      dueDate: db.due_date,
      totalMarks: db.max_marks || 0,
      type: (db.assignment_type as any) || 'ONLINE_TEST',
      timeLimitMinutes: db.time_limit_minutes || undefined,
      status: (db.status as any) || 'ACTIVE',
      questions: db.questions || [],
      submissionsCount: db.total_submissions || 0,
      evaluatedCount: db.evaluated_count || 0,
      createdAt: db.created_at || new Date().toISOString(),
    }));
    if (bundleAsg.length > 0) return bundleAsg;
    return assignmentsQuery.data ?? [];
  }, [
    assignmentsQuery.data,
    hasActiveClass,
    studentBundleQuery.data?.assignments,
    studentGrade,
    studentSection,
  ]);

  const submissions = useMemo<StudentSubmission[]>(() => {
    const bundleSubs = (studentBundleQuery.data?.submissions ?? []).map((sub: any) => ({
      id: sub.id,
      assignmentId: sub.assignment_id,
      studentId: sub.student_id,
      studentName: sub.student_name,
      studentCode: sub.student_code,
      rollNumber: sub.roll_number || '',
      classGrade: sub.class_grade || '',
      section: sub.section || '',
      submittedAt: sub.submitted_at || new Date().toISOString(),
      status: sub.status || 'SUBMITTED',
      submissionType: sub.submission_type || 'HOMEWORK',
      writtenAnswer: sub.written_answer,
      attachedFileName: sub.attached_file_name,
      attachedFileSize: sub.attached_file_size,
      attachedFileUrl: sub.attached_file_url || undefined,
      selectedAnswers: sub.selected_answers,
      obtainedMarks: sub.obtained_marks,
      maxMarks: sub.max_marks || 0,
      feedback: sub.feedback,
      gradedBy: sub.graded_by,
      gradedAt: sub.graded_at,
    }));
    return bundleSubs.length > 0 ? bundleSubs : (submissionsQuery.data ?? []);
  }, [studentBundleQuery.data?.submissions, submissionsQuery.data]);

  // Match assignments with student's submissions map
  const submissionsMap = useMemo(() => {
    const map = new Map<string, StudentSubmission>();
    submissions.forEach((sub) => {
      map.set(sub.assignmentId, sub);
    });
    return map;
  }, [submissions]);

  // Aggregated Task Status
  const taskStats = useMemo(() => {
    let pending = 0;
    let submitted = 0;
    let graded = 0;

    assignments.forEach((asg) => {
      const sub = submissionsMap.get(asg.id);
      if (!sub) {
        pending++;
      } else if (sub.status === 'EVALUATED') {
        graded++;
      } else {
        submitted++;
      }
    });

    return { pending, submitted, graded, total: assignments.length };
  }, [assignments, submissionsMap]);

  // Filtered Assignments List
  const filteredAssignments = useMemo(() => {
    return assignments.filter((asg) => {
      const sub = submissionsMap.get(asg.id);
      if (assignmentFilter === 'PENDING') return !sub;
      if (assignmentFilter === 'SUBMITTED') return sub && sub.status !== 'EVALUATED';
      if (assignmentFilter === 'GRADED') return sub && sub.status === 'EVALUATED';
      return true;
    });
  }, [assignments, assignmentFilter, submissionsMap]);

  // Unified Canonical Subject Hub (aggregates teacher, syllabus logs, timetable, tasks, materials & marks)
  const subjectHubList = useMemo(() => {
    if (!hasActiveClass) return [];
    const bundle = studentBundleQuery.data;
    const rawClassSubjects = bundle?.class_subjects ?? [];
    const studentElectives = bundle?.student_electives ?? [];
    const enrolledElectiveIds = new Set(
      studentElectives.map((e) => e.subject_id).filter(Boolean)
    );
    const allLogs = bundle?.lesson_logs ?? [];
    const allTimetableRows = bundle?.timetable ?? [];
    const allPublishedMarks = bundle?.examinations?.published_marks ?? [];
    const assignmentSubjectIdMap = new Map<string, string>();
    (bundle?.assignments ?? []).forEach((raw: any) => {
      if (raw?.id && raw?.subject_id) {
        assignmentSubjectIdMap.set(String(raw.id), String(raw.subject_id));
      }
    });

    const norm = (val?: string | null) => String(val ?? '').trim().toLowerCase();
    const dayRank: Record<string, number> = {
      monday: 1,
      tuesday: 2,
      wednesday: 3,
      thursday: 4,
      friday: 5,
      saturday: 6,
      sunday: 7,
    };

    const seeds: {
      subjectId: string | null;
      subjectName: string;
      subjectCode?: string;
      isElective: boolean;
      teacherName?: string | null;
      periodsPerWeek: number;
    }[] = [];

    if (rawClassSubjects.length > 0) {
      rawClassSubjects.forEach((cs) => {
        // When student has explicit elective enrollments, hide unselected elective streams
        if (cs.is_elective && enrolledElectiveIds.size > 0 && !enrolledElectiveIds.has(cs.subject_id)) {
          return;
        }
        seeds.push({
          subjectId: cs.subject_id || null,
          subjectName: cs.subject_name || 'Subject',
          subjectCode: cs.subject_code,
          isElective: Boolean(cs.is_elective),
          teacherName: cs.teacher_name,
          periodsPerWeek: cs.periods_per_week || 0,
        });
      });
    } else {
      const seenNames = new Map<string, {
        subjectId: string | null;
        subjectName: string;
        teacherName?: string | null;
      }>();
      const registerName = (name?: string | null, subjectId?: string | null, teacherName?: string | null) => {
        const clean = String(name ?? '').trim();
        if (!clean || clean.toLowerCase() === 'break' || clean.toLowerCase() === 'recess') return;
        const key = clean.toLowerCase();
        if (!seenNames.has(key)) {
          seenNames.set(key, { subjectId: subjectId || null, subjectName: clean, teacherName });
        }
      };

      allTimetableRows.forEach((r: any) =>
        registerName(r.subject, r.subject_id, r.teacher_name)
      );
      if (seenNames.size === 0) {
        Object.values(schedule).forEach((clsDays) => {
          Object.values(clsDays).forEach((daySlots) => {
            daySlots.forEach((slot) => {
              if (!(slot as any).isBreak) registerName(slot.subject, null, slot.teacher);
            });
          });
        });
      }
      assignments.forEach((a) =>
        registerName(a.subject, assignmentSubjectIdMap.get(a.id) ?? null, a.teacherName)
      );
      studyMaterials.forEach((m: any) =>
        registerName(m.subject, m.subject_id ?? null, m.teacher_name)
      );
      allPublishedMarks.forEach((mk: any) =>
        registerName(mk.subject, mk.subject_id ?? null, null)
      );

      seenNames.forEach((v) => {
        seeds.push({
          subjectId: v.subjectId,
          subjectName: v.subjectName,
          isElective: false,
          teacherName: v.teacherName,
          periodsPerWeek: 0,
        });
      });
    }

    return seeds.map((seed) => {
      const targetNorm = norm(seed.subjectName);
      const matchesSubject = (candidateId?: string | null, candidateName?: string | null) => {
        if (seed.subjectId && candidateId && seed.subjectId === candidateId) return true;
        return Boolean(targetNorm) && norm(candidateName) === targetNorm;
      };

      const matchedLogs = allLogs
        .filter((l) => matchesSubject(l.subject_id, l.resolved_subject_name || l.subject_name))
        .sort((a, b) => String(b.lesson_date || '').localeCompare(String(a.lesson_date || '')));

      const matchedTimetable: {
        day: string;
        period: number;
        time: string;
        room: string;
        teacher: string;
      }[] = [];

      if (allTimetableRows.length > 0) {
        allTimetableRows.forEach((r: any) => {
          if (matchesSubject(r.subject_id, r.subject)) {
            matchedTimetable.push({
              day: r.day_of_week || '—',
              period: Number(r.period_number || 0),
              time: r.time_slot || (r.start_time && r.end_time ? `${r.start_time} - ${r.end_time}` : ''),
              room: r.room_number || '—',
              teacher: r.teacher_name || '—',
            });
          }
        });
      } else {
        Object.values(schedule).forEach((clsDays) => {
          Object.entries(clsDays).forEach(([day, slots]) => {
            slots.forEach((s) => {
              if (!(s as any).isBreak && matchesSubject(null, s.subject)) {
                matchedTimetable.push({
                  day,
                  period: s.period,
                  time: s.time,
                  room: s.room || '—',
                  teacher: s.teacher || '—',
                });
              }
            });
          });
        });
      }

      matchedTimetable.sort((a, b) => {
        const dr = (dayRank[norm(a.day)] ?? 99) - (dayRank[norm(b.day)] ?? 99);
        return dr !== 0 ? dr : a.period - b.period;
      });

      const matchedAssignments = assignments.filter((a) =>
        matchesSubject(assignmentSubjectIdMap.get(a.id) ?? null, a.subject)
      );
      const matchedMaterials = studyMaterials.filter((m: any) =>
        matchesSubject(m.subject_id ?? null, m.subject)
      );
      const matchedMarks = allPublishedMarks.filter((mk: any) =>
        matchesSubject(mk.subject_id ?? null, mk.subject)
      );

      const resolvedTeacher =
        (seed.teacherName && seed.teacherName.trim()) ||
        matchedTimetable.find((t) => t.teacher && t.teacher !== '—')?.teacher ||
        matchedLogs.find((l) => l.teacher_name)?.teacher_name ||
        '—';

      return {
        key: seed.subjectId || targetNorm || seed.subjectName,
        subjectId: seed.subjectId,
        subjectName: seed.subjectName,
        subjectCode: seed.subjectCode,
        isElective: seed.isElective,
        teacherName: resolvedTeacher,
        periodsPerWeek: seed.periodsPerWeek || matchedTimetable.length,
        latestCompletionPct:
          matchedLogs.length > 0 ? Number(matchedLogs[0].completion_pct ?? 0) : null,
        lessonLogs: matchedLogs,
        timetableSlots: matchedTimetable,
        assignments: matchedAssignments,
        materials: matchedMaterials,
        marks: matchedMarks,
      };
    });
  }, [
    assignments,
    hasActiveClass,
    schedule,
    studentBundleQuery.data,
    studyMaterials,
  ]);

  // Handle hardware & UI Back Navigation
  const handleBack = useCallback(() => {
    if (testResultSummary) {
      setTestResultSummary(null);
      return;
    }
    if (activeTestAssignment) {
      Alert.alert(
        'Exit Test?',
        'Your test progress will not be saved if you exit before submitting.',
        [
          { text: 'Continue Test', style: 'cancel' },
          {
            text: 'Exit',
            style: 'destructive',
            onPress: () => {
              setActiveTestAssignment(null);
              setSelectedAnswers({});
              setActiveQuestionIndex(0);
            },
          },
        ]
      );
      return;
    }
    if (activeHomeworkAssignment) {
      if (homeworkAnswerText.trim().length > 0 || Boolean(pickedSubmissionFile)) {
        Alert.alert(
          'Discard Homework Draft?',
          'Your unsaved response or attached file will be lost if you close now.',
          [
            { text: 'Keep Editing', style: 'cancel' },
            {
              text: 'Discard',
              style: 'destructive',
              onPress: () => {
                setActiveHomeworkAssignment(null);
                setHomeworkAnswerText('');
                setPickedSubmissionFile(null);
              },
            },
          ]
        );
        return;
      }
      setActiveHomeworkAssignment(null);
      return;
    }
    if (reviewSubmission) {
      setReviewSubmission(null);
      return;
    }
    if (selectedSlot) {
      setSelectedSlot(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    }
  }, [
    activeHomeworkAssignment,
    activeTestAssignment,
    homeworkAnswerText,
    pickedSubmissionFile,
    reviewSubmission,
    selectedSlot,
    testResultSummary,
    router,
  ]);

  useEffect(() => {
    const onBackPress = () => {
      if (testResultSummary || activeTestAssignment || activeHomeworkAssignment || reviewSubmission || selectedSlot) {
        handleBack();
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [activeHomeworkAssignment, activeTestAssignment, handleBack, reviewSubmission, selectedSlot, testResultSummary]);

  // Submit Assignment Mutation
  const submitAssignmentMutation = useMutation({
    mutationFn: studentService.submitAssignment,
    onSuccess: () => {
      void haptics.success();
      void queryClient.invalidateQueries({ queryKey: ['student-submissions'] });
      void queryClient.invalidateQueries({ queryKey: ['student-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['student-bundle'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['assignment-submissions'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-pending-evaluations'] });
    },
    onError: () => {
      Alert.alert('Error', 'Unable to submit task. Please try again.');
    },
  });

  // Start Online Test
  const handleStartTest = (asg: AssignmentItem) => {
    void haptics.selection();
    if (!asg.questions || asg.questions.length === 0) {
      Alert.alert('Notice', 'No questions have been attached to this test yet.');
      return;
    }
    const totalSeconds = Math.max(1, asg.timeLimitMinutes || 20) * 60;
    setRemainingSeconds(totalSeconds);
    setActiveTestAssignment(asg);
    setActiveQuestionIndex(0);
    setSelectedAnswers({});
  };

  // Select Option in Test
  const handleSelectOption = (questionId: string, optionIndex: number) => {
    void haptics.selection();
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  };

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const timerActiveForIdRef = useRef<string | null>(null);
  const hasAutoSubmittedRef = useRef<boolean>(false);

  const finalizeAndSubmitTest = useCallback(() => {
    if (!activeTestAssignment || !activeTestAssignment.questions) return;
    const questions = activeTestAssignment.questions;

    // Auto grade objective questions
    let totalObtained = 0;
    let correctCount = 0;

    questions.forEach((q) => {
      const studentAnswer = selectedAnswers[q.id];
      if (studentAnswer === q.correctOptionIndex) {
        totalObtained += q.marks;
        correctCount++;
      }
    });

    const max = activeTestAssignment.totalMarks || 20;
    const percentage = Math.round((totalObtained / max) * 100);

    // Record submission
    submitAssignmentMutation.mutate({
      assignmentId: activeTestAssignment.id,
      studentId: user?.userId || '',
      studentName: student?.full_name || `${user?.firstName ?? 'Student'} ${user?.lastName ?? ''}`.trim(),
      studentCode: student?.student_code || '',
      rollNumber: student?.roll_number || '',
      classGrade: studentGrade,
      section: studentSection,
      status: 'EVALUATED',
      submissionType: 'ONLINE_TEST',
      selectedAnswers,
      obtainedMarks: totalObtained,
      maxMarks: max,
      feedback:
        percentage >= 80
          ? 'Excellent analytical accuracy and rapid question resolution!'
          : 'Good attempt. Review the step-by-step rationales below.',
      gradedBy: activeTestAssignment.teacherName || 'Faculty',
      gradedAt: new Date().toISOString(),
    });

    // Show result dialog with revealed solutions
    setTestResultSummary({
      obtainedMarks: totalObtained,
      maxMarks: max,
      percentage,
      correctCount,
      totalCount: questions.length,
      assignment: activeTestAssignment,
      selectedAnswers: { ...selectedAnswers },
    });

    setActiveTestAssignment(null);
  }, [
    activeTestAssignment,
    selectedAnswers,
    student?.full_name,
    student?.roll_number,
    student?.student_code,
    studentGrade,
    studentSection,
    submitAssignmentMutation,
    user?.firstName,
    user?.lastName,
    user?.userId,
  ]);

  const finalizeTestRef = useRef(finalizeAndSubmitTest);
  useEffect(() => {
    finalizeTestRef.current = finalizeAndSubmitTest;
  }, [finalizeAndSubmitTest]);

  useEffect(() => {
    if (!activeTestAssignment) {
      timerActiveForIdRef.current = null;
      hasAutoSubmittedRef.current = false;
      return;
    }

    timerActiveForIdRef.current = activeTestAssignment.id;
    hasAutoSubmittedRef.current = false;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [activeTestAssignment]);

  useEffect(() => {
    if (
      activeTestAssignment &&
      timerActiveForIdRef.current === activeTestAssignment.id &&
      remainingSeconds === 0 &&
      !hasAutoSubmittedRef.current
    ) {
      hasAutoSubmittedRef.current = true;
      void haptics.warning();
      finalizeTestRef.current();
      Alert.alert(
        'Time Expired',
        'Your test time limit reached 00:00 and your answers have been automatically submitted.'
      );
    }
  }, [activeTestAssignment, remainingSeconds]);

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };
  const isLowTimeWarning = remainingSeconds > 0 && remainingSeconds <= 60;

  // Submit Test Handler
  const handleConfirmSubmitTest = () => {
    if (!activeTestAssignment || !activeTestAssignment.questions) return;
    const questions = activeTestAssignment.questions;
    const answeredCount = Object.keys(selectedAnswers).length;

    Alert.alert(
      'Submit Online Test',
      `You have answered ${answeredCount} of ${questions.length} questions. Are you ready to submit your test for evaluation?`,
      [
        { text: 'Review Answers', style: 'cancel' },
        {
          text: 'Confirm & Submit',
          onPress: finalizeAndSubmitTest,
        },
      ]
    );
  };

  // Pick real attachment via DocumentPicker
  const handlePickHomeworkFile = async () => {
    try {
      void haptics.selection();
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'image/*',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets && res.assets[0]) {
        const asset = res.assets[0];
        setPickedSubmissionFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        });
      }
    } catch {
      Alert.alert('File Picker', 'Unable to access device files right now.');
    }
  };

  // Submit Homework Handler
  const handleConfirmSubmitHomework = async () => {
    if (!activeHomeworkAssignment) return;
    if (!homeworkAnswerText.trim() && !pickedSubmissionFile) {
      Alert.alert('Required Content', 'Please provide a written response or attach a solution file.');
      return;
    }

    let uploadedUrl: string | undefined;
    let formattedSize: string | undefined;

    if (pickedSubmissionFile) {
      try {
        setIsUploadingAttachment(true);
        const instId = student?.institution_id || user?.tenantId || 'general';
        uploadedUrl = await supabaseDataService.uploadStudyMaterialFile({
          uri: pickedSubmissionFile.uri,
          fileName: pickedSubmissionFile.name,
          mimeType: pickedSubmissionFile.mimeType,
          institutionId: instId,
          folderPrefix: 'submissions',
        });
        if (pickedSubmissionFile.size) {
          formattedSize =
            pickedSubmissionFile.size >= 1024 * 1024
              ? `${(pickedSubmissionFile.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(pickedSubmissionFile.size / 1024))} KB`;
        }
      } catch (err: any) {
        Alert.alert(
          'Attachment Upload Failed',
          err?.message || 'Unable to upload worksheet attachment. Please try again.'
        );
        return;
      } finally {
        setIsUploadingAttachment(false);
      }
    }

    const submittingHomework = Boolean(activeHomeworkAssignment);
    submitAssignmentMutation.mutate(
      {
        assignmentId: activeHomeworkAssignment.id,
        studentId: user?.userId || '',
        studentName: student?.full_name || `${user?.firstName ?? 'Student'} ${user?.lastName ?? ''}`.trim(),
        studentCode: student?.student_code || '',
        rollNumber: student?.roll_number || '',
        classGrade: studentGrade,
        section: studentSection,
        status: 'SUBMITTED',
        submissionType: 'HOMEWORK',
        writtenAnswer: homeworkAnswerText.trim(),
        attachedFileName: pickedSubmissionFile?.name,
        attachedFileSize: formattedSize,
        attachedFileUrl: uploadedUrl,
        maxMarks: activeHomeworkAssignment.totalMarks || 25,
      },
      {
        onSuccess: () => {
          if (submittingHomework) {
            showSuccessToast('Homework submitted to your subject faculty');
            setActiveHomeworkAssignment(null);
            setHomeworkAnswerText('');
            setPickedSubmissionFile(null);
          }
        },
      }
    );
  };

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
            <GraduationCap size={20} color="#0066FF" strokeWidth={2.4} />
          </View>
          <View style={styles.headerTitleTextGroup}>
            <Text style={styles.headerTitle}>Academic</Text>
            <Text style={styles.headerSubtitle}>
              {hasActiveClass
                ? `${studentGrade} - Section ${studentSection} • Campus Portal`
                : 'Campus Academic Portal'}
            </Text>
          </View>
        </View>
      </View>

      {/* TOP SEGMENTED SWITCHER (Timetable | Assignments | Materials) */}
      <View style={styles.segmentedTrack}>
        <Pressable
          onPress={() => {
            void haptics.selection();
            setActiveTab('TIMETABLE');
          }}
          style={[styles.segmentBtn, activeTab === 'TIMETABLE' && styles.segmentBtnActive]}
        >
          <Calendar
            size={14}
            color={activeTab === 'TIMETABLE' ? '#0066FF' : '#64748B'}
            strokeWidth={2.2}
          />
          <Text style={[styles.segmentBtnText, activeTab === 'TIMETABLE' && styles.segmentBtnTextActive]}>
            Schedule
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void haptics.selection();
            setActiveTab('ASSIGNMENTS');
          }}
          style={[styles.segmentBtn, activeTab === 'ASSIGNMENTS' && styles.segmentBtnActive]}
        >
          <PenTool
            size={14}
            color={activeTab === 'ASSIGNMENTS' ? '#0066FF' : '#64748B'}
            strokeWidth={2.2}
          />
          <Text style={[styles.segmentBtnText, activeTab === 'ASSIGNMENTS' && styles.segmentBtnTextActive]}>
            Tasks
          </Text>
          {taskStats.pending > 0 && (
            <View style={styles.segmentBadge}>
              <Text style={styles.segmentBadgeText}>{taskStats.pending}</Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => {
            void haptics.selection();
            setActiveTab('MATERIALS');
          }}
          style={[styles.segmentBtn, activeTab === 'MATERIALS' && styles.segmentBtnActive]}
        >
          <FolderOpen
            size={14}
            color={activeTab === 'MATERIALS' ? '#0066FF' : '#64748B'}
            strokeWidth={2.2}
          />
          <Text style={[styles.segmentBtnText, activeTab === 'MATERIALS' && styles.segmentBtnTextActive]}>
            Materials
          </Text>
          {studyMaterials.length > 0 && (
            <View style={styles.segmentBadge}>
              <Text style={styles.segmentBadgeText}>{studyMaterials.length}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* UNIFIED SUBJECT HUB STRIP */}
      {hasActiveClass && subjectHubList.length > 0 && (
        <View style={styles.subjectHubStripWrap}>
          <View style={styles.subjectHubStripHeader}>
            <Text style={styles.subjectHubStripLabel}>MY SUBJECTS HUB</Text>
            <Text style={styles.subjectHubStripHint}>Tap for syllabus & resources</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.subjectHubScrollContent}
          >
            {subjectHubList.map((sub) => (
              <Pressable
                key={sub.key}
                onPress={() => {
                  void haptics.selection();
                  setSelectedSubjectHub(sub);
                }}
                style={({ pressed }) => [
                  styles.subjectHubChip,
                  pressed && { opacity: 0.78, transform: [{ scale: 0.98 }] },
                ]}
              >
                <BookOpen size={13} color="#0066FF" />
                <Text style={styles.subjectHubChipText} numberOfLines={1}>
                  {sub.subjectName}
                </Text>
                {sub.latestCompletionPct !== null && (
                  <View style={styles.subjectHubPctPill}>
                    <Text style={styles.subjectHubPctText}>
                      {sub.latestCompletionPct}%
                    </Text>
                  </View>
                )}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ============================================================== */}
      {/* TAB 1: ACADEMIC TIMETABLE                                      */}
      {/* ============================================================== */}
      {activeTab === 'TIMETABLE' && (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            hasScheduleError && styles.centeredScrollContent,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={timetableQuery.isRefetching || studentBundleQuery.isRefetching}
              onRefresh={() => {
                void timetableQuery.refetch();
                void studentBundleQuery.refetch();
              }}
            />
          }
        >
          {studentBundleQuery.isLoading ? (
            <SkeletonList count={3} />
          ) : hasScheduleError ? (
            <View style={styles.centeredErrorContainer}>
              <QueryErrorBanner
                onRetry={() => {
                  void studentBundleQuery.refetch();
                  void timetableQuery.refetch();
                }}
                isRetrying={timetableQuery.isRefetching || studentBundleQuery.isRefetching}
              />
            </View>
          ) : !hasActiveClass && !profileQuery.isLoading ? (
            <View style={styles.emptyContainer}>
              <GraduationCap size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Class Not Assigned Yet</Text>
              <Text style={styles.emptyDesc}>
                Your institution administrator will assign your class and section to unlock your class timetable.
              </Text>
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
              {/* Day Selector Pill Strip */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dayPillsRow}
              >
                {WEEK_DAYS.map((day) => {
                  const isSelected = selectedDay === day;
                  const isToday = day === getDefaultWeekDay();
                  return (
                    <Pressable
                      key={day}
                      onPress={() => {
                        void haptics.selection();
                        setSelectedDay(day);
                      }}
                      style={[styles.dayPillBtn, isSelected && styles.dayPillBtnActive]}
                    >
                      <Text style={[styles.dayPillText, isSelected && styles.dayPillTextActive]}>
                        {day.slice(0, 3)}
                      </Text>
                      {isToday && (
                        <View
                          style={[
                            styles.todayDot,
                            isSelected && { backgroundColor: '#FFFFFF' },
                          ]}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>

              {classKeys.map((className) => {
                const days = schedule[className] ?? {};
                const daySlots =
                  days[selectedDay] ??
                  Object.entries(days).find(
                    ([d]) => d.toLowerCase() === selectedDay.toLowerCase()
                  )?.[1] ??
                  [];
                const lectureCount = daySlots.filter(
                  (s) => !(s as { isBreak?: boolean }).isBreak
                ).length;

                return (
                  <View key={className} style={styles.classSection}>
                    <View style={styles.daySummaryHeader}>
                      <View style={styles.classNameBadge}>
                        <GraduationCap size={14} color="#0066FF" />
                        <Text style={styles.classNameText}>{className}</Text>
                      </View>
                      <Text style={styles.slotsCountText}>
                        {selectedDay} • {lectureCount} {lectureCount === 1 ? 'Lecture' : 'Lectures'}
                      </Text>
                    </View>

                    {daySlots.length === 0 ? (
                      <View style={styles.emptyDayCard}>
                        <Calendar size={28} color="#94A3B8" />
                        <Text style={styles.emptyDayTitle}>No classes on {selectedDay}</Text>
                        <Text style={styles.emptyDayDesc}>
                          Select another day above or pull down to refresh your timetable.
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.dayCard}>
                        {daySlots.map((slot, idx) => {
                          const isBreakSlot = Boolean((slot as { isBreak?: boolean }).isBreak);
                          const isLast = idx === daySlots.length - 1;
                          return (
                            <AnimatedPressable
                              key={`${selectedDay}-${slot.period}-${slot.subject}-${idx}`}
                              style={[
                                styles.slotRow,
                                isBreakSlot && styles.slotBreakRow,
                                isLast && { borderBottomWidth: 0 },
                              ]}
                              scaleTo={isBreakSlot ? 1 : 0.97}
                              haptic="light"
                              disabled={isBreakSlot}
                              onPress={() => {
                                void haptics.selection();
                                setSelectedSlot({ slot, day: selectedDay, className });
                              }}
                            >
                              <View
                                style={[
                                  styles.periodBadge,
                                  isBreakSlot && styles.periodBreakBadge,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.periodBadgeText,
                                    isBreakSlot && styles.periodBreakBadgeText,
                                  ]}
                                >
                                  {isBreakSlot ? 'BRK' : `P${slot.period}`}
                                </Text>
                              </View>

                              <View style={styles.slotLeftInfo}>
                                <Text
                                  style={[
                                    styles.slotSubject,
                                    isBreakSlot && styles.slotBreakSubject,
                                  ]}
                                >
                                  {slot.subject}
                                </Text>
                                <View style={styles.slotMetaRow}>
                                  <Text style={styles.slotMetaText}>
                                    {isBreakSlot
                                      ? 'Campus Break'
                                      : `${slot.teacher} • Room ${slot.room}`}
                                  </Text>
                                </View>
                              </View>

                              <View style={styles.slotRightCol}>
                                <View
                                  style={[
                                    styles.timeBadge,
                                    isBreakSlot && styles.timeBreakBadge,
                                  ]}
                                >
                                  <Clock size={11} color={isBreakSlot ? '#B45309' : '#0066FF'} />
                                  <Text
                                    style={[
                                      styles.timeBadgeText,
                                      isBreakSlot && styles.timeBreakBadgeText,
                                    ]}
                                  >
                                    {slot.time}
                                  </Text>
                                </View>
                                {!isBreakSlot && <ChevronRight size={14} color="#94A3B8" />}
                              </View>
                            </AnimatedPressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* ============================================================== */}
      {/* TAB 2: ASSIGNMENTS & ONLINE TESTS                              */}
      {/* ============================================================== */}
      {activeTab === 'ASSIGNMENTS' && (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={
                assignmentsQuery.isRefetching ||
                submissionsQuery.isRefetching ||
                studentBundleQuery.isRefetching
              }
              onRefresh={() => {
                void assignmentsQuery.refetch();
                void submissionsQuery.refetch();
                void studentBundleQuery.refetch();
              }}
            />
          }
        >
          {/* Quick Metrics Banner */}
          <View style={styles.statsBannerGrid}>
            <View style={styles.statBannerCard}>
              <Text style={[styles.statBannerNum, { color: '#D97706' }]}>{taskStats.pending}</Text>
              <Text style={styles.statBannerLabel}>Action Required</Text>
            </View>
            <View style={styles.statBannerCard}>
              <Text style={[styles.statBannerNum, { color: '#0066FF' }]}>{taskStats.submitted}</Text>
              <Text style={styles.statBannerLabel}>Under Review</Text>
            </View>
            <View style={styles.statBannerCard}>
              <Text style={[styles.statBannerNum, { color: '#059669' }]}>{taskStats.graded}</Text>
              <Text style={styles.statBannerLabel}>Evaluated</Text>
            </View>
          </View>

          {/* Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsRow}>
            <Pressable
              onPress={() => setAssignmentFilter('ALL')}
              style={[styles.asgFilterPill, assignmentFilter === 'ALL' && styles.asgFilterPillActive]}
            >
              <Text style={[styles.asgFilterPillText, assignmentFilter === 'ALL' && styles.asgFilterPillTextActive]}>
                All Tasks ({assignments.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setAssignmentFilter('PENDING')}
              style={[styles.asgFilterPill, assignmentFilter === 'PENDING' && styles.asgFilterPillActive]}
            >
              <Text style={[styles.asgFilterPillText, assignmentFilter === 'PENDING' && styles.asgFilterPillTextActive]}>
                To Do ({taskStats.pending})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setAssignmentFilter('SUBMITTED')}
              style={[styles.asgFilterPill, assignmentFilter === 'SUBMITTED' && styles.asgFilterPillActive]}
            >
              <Text style={[styles.asgFilterPillText, assignmentFilter === 'SUBMITTED' && styles.asgFilterPillTextActive]}>
                Submitted ({taskStats.submitted})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setAssignmentFilter('GRADED')}
              style={[styles.asgFilterPill, assignmentFilter === 'GRADED' && styles.asgFilterPillActive]}
            >
              <Text style={[styles.asgFilterPillText, assignmentFilter === 'GRADED' && styles.asgFilterPillTextActive]}>
                Graded ({taskStats.graded})
              </Text>
            </Pressable>
          </ScrollView>

          {/* List of Tasks */}
          {!hasActiveClass && !profileQuery.isLoading && !studentBundleQuery.isLoading ? (
            <View style={styles.emptyContainer}>
              <GraduationCap size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Class Not Assigned Yet</Text>
              <Text style={styles.emptyDesc}>
                Once your institution administrator assigns your class, all class assignments and quizzes will appear here automatically.
              </Text>
            </View>
          ) : filteredAssignments.length > 0 ? (
            <View style={styles.tasksList}>
              {filteredAssignments.map((item) => {
                const sub = submissionsMap.get(item.id);
                const isTest = item.type === 'ONLINE_TEST';
                const isGraded = sub?.status === 'EVALUATED';
                const isSubmitted = Boolean(sub);

                return (
                  <View key={item.id} style={styles.taskCard}>
                    {/* Top Meta */}
                    <View style={styles.taskCardTop}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View
                          style={[
                            styles.taskTypeBadge,
                            isTest ? { backgroundColor: '#EFF6FF' } : { backgroundColor: '#F0FDF4' },
                          ]}
                        >
                          {isTest ? (
                            <PenTool size={11} color="#0066FF" strokeWidth={2.4} />
                          ) : (
                            <FileText size={11} color="#059669" strokeWidth={2.4} />
                          )}
                          <Text
                            style={[
                              styles.taskTypeBadgeText,
                              isTest ? { color: '#0066FF' } : { color: '#059669' },
                            ]}
                          >
                            {isTest ? 'ONLINE TEST' : 'HOMEWORK'}
                          </Text>
                        </View>
                        <Text style={styles.taskSubjectText}>{item.subject}</Text>
                      </View>

                      <View style={styles.dueRow}>
                        <Calendar size={12} color="#64748B" />
                        <Text style={styles.dueText}>Due: {item.dueDate}</Text>
                      </View>
                    </View>

                    {/* Title & Instructions */}
                    <Text style={styles.taskTitle}>{item.title}</Text>
                    <Text style={styles.taskDesc} numberOfLines={2}>
                      {item.description}
                    </Text>

                    {/* Evaluated Score / Remarks Banner */}
                    {isGraded && (
                      <View style={styles.gradedScoreBanner}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Award size={16} color="#059669" />
                          <Text style={styles.gradedScoreText}>
                            Score: {sub?.obtainedMarks} / {sub?.maxMarks} (
                            {Math.round(((sub?.obtainedMarks ?? 0) / (sub?.maxMarks || 1)) * 100)}%)
                          </Text>
                        </View>
                        {Boolean(sub?.feedback) && (
                          <Text style={styles.gradedFeedbackText}>
                            &quot;{sub?.feedback}&quot;
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Footer Row with Status & Action Button */}
                    <View style={styles.taskCardFooter}>
                      <Text style={styles.taskMarksText}>Max: {item.totalMarks} Marks</Text>

                      {isGraded ? (
                        <Pressable
                          onPress={() => {
                            void haptics.selection();
                            setReviewSubmission({ assignment: item, submission: sub });
                          }}
                          style={styles.reviewBtn}
                        >
                          <Text style={styles.reviewBtnText}>Review Answers</Text>
                          <ChevronRight size={14} color="#059669" />
                        </Pressable>
                      ) : isSubmitted ? (
                        <Pressable
                          onPress={() => {
                            void haptics.selection();
                            setReviewSubmission({ assignment: item, submission: sub });
                          }}
                          style={styles.submittedPill}
                        >
                          <CheckCircle2 size={13} color="#D97706" />
                          <Text style={styles.submittedPillText}>Submitted • Under Review</Text>
                        </Pressable>
                      ) : isTest ? (
                        <Pressable
                          onPress={() => handleStartTest(item)}
                          style={styles.startTestBtn}
                        >
                          <Sparkles size={13} color="#FFFFFF" />
                          <Text style={styles.startTestBtnText}>Attempt Test</Text>
                          <ArrowRight size={13} color="#FFFFFF" strokeWidth={2.4} />
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() => {
                            void haptics.selection();
                            setActiveHomeworkAssignment(item);
                            setHomeworkAnswerText('');
                            setPickedSubmissionFile(null);
                          }}
                          style={styles.submitHomeworkBtn}
                        >
                          <Send size={13} color="#FFFFFF" />
                          <Text style={styles.submitHomeworkBtnText}>Submit Task</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <FileCheck2 size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Assignments Found</Text>
              <Text style={styles.emptyDesc}>
                You have no active tasks matching the selected filter.
              </Text>
            </View>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* ============================================================== */}
      {/* TAB 3: STUDY MATERIALS                                         */}
      {/* ============================================================== */}
      {activeTab === 'MATERIALS' && (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={studentBundleQuery.isRefetching}
              onRefresh={() => {
                void studentBundleQuery.refetch();
              }}
            />
          }
        >
          {!hasActiveClass && !studentBundleQuery.isLoading ? (
            <View style={styles.emptyContainer}>
              <FolderOpen size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Class Not Assigned Yet</Text>
              <Text style={styles.emptyDesc}>
                Your institution administrator will assign your class to unlock class study materials.
              </Text>
            </View>
          ) : studentBundleQuery.isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color="#0066FF" size="small" />
              <Text style={styles.loadingText}>Loading study materials...</Text>
            </View>
          ) : studyMaterials.length > 0 ? (
            <View style={styles.tasksList}>
              {studyMaterials.map((item: any) => (
                <View key={item.id} style={styles.materialCard}>
                  <View style={styles.materialTopRow}>
                    <View style={styles.materialSubjectPill}>
                      <Text style={styles.materialSubjectText}>
                        {item.subject || 'Subject'}
                      </Text>
                    </View>
                    {Boolean(item.file_type) && (
                      <Text style={styles.materialTypeText}>
                        {String(item.file_type).toUpperCase()}
                      </Text>
                    )}
                  </View>

                  <Text style={styles.taskTitle}>{item.title}</Text>
                  {Boolean(item.description) && (
                    <Text style={styles.taskDesc} numberOfLines={2}>
                      {item.description}
                    </Text>
                  )}

                  <View style={styles.taskCardFooter}>
                    <Text style={styles.taskMarksText}>
                      {item.teacher_name || 'Faculty'} •{' '}
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })
                        : 'Recent'}
                    </Text>
                    <Pressable
                      onPress={() => {
                        void haptics.selection();
                        if (!item.file_url) {
                          Alert.alert('Unavailable', 'File link has not been attached yet.');
                          return;
                        }
                        void Linking.openURL(String(item.file_url)).catch(() =>
                          Alert.alert('Cannot Open File', 'Please check your internet connection or URL.')
                        );
                      }}
                      style={styles.materialOpenBtn}
                    >
                      <FileText size={13} color="#FFFFFF" />
                      <Text style={styles.materialOpenBtnText}>Open File</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <FolderOpen size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Study Materials</Text>
              <Text style={styles.emptyDesc}>
                Notes and reference files shared by teachers appear here.
              </Text>
            </View>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* ============================================================== */}
      {/* UNIFIED SUBJECT HUB MODAL                                      */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(selectedSubjectHub)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedSubjectHub(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.subjectHubModalCard}>
            <View style={styles.subjectHubModalHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={styles.subjectHubModalTitle}>
                    {selectedSubjectHub?.subjectName}
                  </Text>
                  {selectedSubjectHub?.subjectCode ? (
                    <View style={styles.subjectHubCodePill}>
                      <Text style={styles.subjectHubCodeText}>
                        {selectedSubjectHub.subjectCode}
                      </Text>
                    </View>
                  ) : null}
                  {selectedSubjectHub?.isElective ? (
                    <View style={[styles.subjectHubCodePill, { backgroundColor: '#F5F3FF' }]}>
                      <Text style={[styles.subjectHubCodeText, { color: '#6D28D9' }]}>
                        Elective
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.subjectHubModalSub}>
                  Faculty: {selectedSubjectHub?.teacherName || 'Assigned Faculty'}
                  {selectedSubjectHub?.periodsPerWeek
                    ? ` • ${selectedSubjectHub.periodsPerWeek} periods/wk`
                    : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedSubjectHub(null)}
                style={styles.subjectHubCloseBtn}
              >
                <X size={18} color="#475569" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.subjectHubModalBody}
            >
              {/* Syllabus Progress Card */}
              <View style={styles.subjectHubSectionCard}>
                <View style={styles.subjectHubProgressHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <GraduationCap size={15} color="#0066FF" />
                    <Text style={styles.subjectHubSectionTitle}>Syllabus Progress</Text>
                  </View>
                  <Text style={styles.subjectHubProgressValue}>
                    {selectedSubjectHub?.latestCompletionPct !== null &&
                    selectedSubjectHub?.latestCompletionPct !== undefined
                      ? `${selectedSubjectHub.latestCompletionPct}% Completed`
                      : 'Not Logged Yet'}
                  </Text>
                </View>
                <View style={styles.subjectHubProgressTrack}>
                  <View
                    style={[
                      styles.subjectHubProgressFill,
                      {
                        width: `${Math.min(
                          100,
                          Math.max(0, selectedSubjectHub?.latestCompletionPct ?? 0)
                        )}%`,
                      },
                    ]}
                  />
                </View>
                {selectedSubjectHub && selectedSubjectHub.lessonLogs.length > 0 ? (
                  <View style={{ marginTop: 10, gap: 8 }}>
                    {selectedSubjectHub.lessonLogs.slice(0, 4).map((log) => (
                      <View key={log.id} style={styles.subjectHubLogRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.subjectHubLogTitle}>{log.chapter_title}</Text>
                          {log.topic_covered ? (
                            <Text style={styles.subjectHubLogMeta} numberOfLines={2}>
                              {log.topic_covered}
                            </Text>
                          ) : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.subjectHubLogPct}>{log.completion_pct}%</Text>
                          <Text style={styles.subjectHubLogDate}>{log.lesson_date}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subjectHubEmptyNote}>
                    Daily chapter & topic updates from your teacher will appear here.
                  </Text>
                )}
              </View>

              {/* Weekly Timetable Slots */}
              <View style={styles.subjectHubSectionCard}>
                <View style={styles.subjectHubSectionHeaderRow}>
                  <Calendar size={15} color="#0284C7" />
                  <Text style={styles.subjectHubSectionTitle}>
                    Weekly Schedule ({selectedSubjectHub?.timetableSlots.length ?? 0})
                  </Text>
                </View>
                {selectedSubjectHub && selectedSubjectHub.timetableSlots.length > 0 ? (
                  <View style={styles.subjectHubSlotWrap}>
                    {selectedSubjectHub.timetableSlots.map((slot, idx) => (
                      <View
                        key={`${slot.day}-${slot.period}-${idx}`}
                        style={styles.subjectHubSlotChip}
                      >
                        <Text style={styles.subjectHubSlotDay}>
                          {slot.day.slice(0, 3)} • P{slot.period}
                        </Text>
                        <Text style={styles.subjectHubSlotTime}>
                          {slot.time || 'Scheduled'} ({slot.room})
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subjectHubEmptyNote}>No weekly timetable slots linked.</Text>
                )}
              </View>

              {/* Subject Tasks & Assignments */}
              <View style={styles.subjectHubSectionCard}>
                <View style={styles.subjectHubSectionHeaderRow}>
                  <CheckCircle2 size={15} color="#D97706" />
                  <Text style={styles.subjectHubSectionTitle}>
                    Tasks & Assessments ({selectedSubjectHub?.assignments.length ?? 0})
                  </Text>
                </View>
                {selectedSubjectHub && selectedSubjectHub.assignments.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    {selectedSubjectHub.assignments.map((asg) => {
                      const sub = submissionsMap.get(asg.id);
                      return (
                        <Pressable
                          key={asg.id}
                          onPress={() => {
                            setSelectedSubjectHub(null);
                            setActiveTab('ASSIGNMENTS');
                          }}
                          style={styles.subjectHubItemRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.subjectHubItemTitle}>{asg.title}</Text>
                            <Text style={styles.subjectHubItemMeta}>
                              Due {new Date(asg.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} • {asg.totalMarks} marks
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.subjectHubStatusTag,
                              { backgroundColor: sub ? '#DCFCE7' : '#FEF3C7' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.subjectHubStatusTagText,
                                { color: sub ? '#15803D' : '#B45309' },
                              ]}
                            >
                              {sub ? sub.status : 'Pending'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.subjectHubEmptyNote}>No assignments for this subject yet.</Text>
                )}
              </View>

              {/* Study Materials */}
              <View style={styles.subjectHubSectionCard}>
                <View style={styles.subjectHubSectionHeaderRow}>
                  <FileText size={15} color="#059669" />
                  <Text style={styles.subjectHubSectionTitle}>
                    Study Materials ({selectedSubjectHub?.materials.length ?? 0})
                  </Text>
                </View>
                {selectedSubjectHub && selectedSubjectHub.materials.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    {selectedSubjectHub.materials.map((mat: any) => (
                      <View key={mat.id} style={styles.subjectHubItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.subjectHubItemTitle}>{mat.title}</Text>
                          <Text style={styles.subjectHubItemMeta}>
                            {String(mat.file_type || 'RESOURCE').toUpperCase()} • {mat.teacher_name || 'Faculty'}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => {
                            if (!mat.file_url) {
                              Alert.alert('Unavailable', 'File link is not attached yet.');
                              return;
                            }
                            void Linking.openURL(String(mat.file_url)).catch(() =>
                              Alert.alert('Cannot Open File', 'Please verify your internet connection.')
                            );
                          }}
                          style={styles.subjectHubOpenFileBtn}
                        >
                          <Text style={styles.subjectHubOpenFileText}>Open</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subjectHubEmptyNote}>No study notes uploaded for this subject yet.</Text>
                )}
              </View>

              {/* Published Exam Marks */}
              <View style={styles.subjectHubSectionCard}>
                <View style={styles.subjectHubSectionHeaderRow}>
                  <Award size={15} color="#7C3AED" />
                  <Text style={styles.subjectHubSectionTitle}>
                    Published Exam Marks ({selectedSubjectHub?.marks.length ?? 0})
                  </Text>
                </View>
                {selectedSubjectHub && selectedSubjectHub.marks.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    {selectedSubjectHub.marks.map((mk, idx) => (
                      <View key={`${mk.exam_id}-${idx}`} style={styles.subjectHubItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.subjectHubItemTitle}>{mk.subject}</Text>
                          <Text style={styles.subjectHubItemMeta}>
                            Pass mark: {mk.passing_marks} / {mk.max_marks}
                          </Text>
                        </View>
                        <Text style={styles.subjectHubMarkScore}>
                          {mk.is_absent
                            ? 'Absent'
                            : `${mk.marks_obtained ?? '—'} / ${mk.max_marks}`}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subjectHubEmptyNote}>No published examination marks yet.</Text>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* INTERACTIVE TEST RUNNER MODAL                                  */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(activeTestAssignment)}
        transparent
        animationType="slide"
        onRequestClose={handleBack}
      >
        <SafeAreaView style={styles.testModalSafe} edges={['top', 'bottom']}>
          {activeTestAssignment && activeTestAssignment.questions && (
            <View style={styles.testContainer}>
              {/* Test Header */}
              <View style={styles.testHeader}>
                <Pressable onPress={handleBack} style={styles.closeTestBtn}>
                  <X size={18} color="#475569" strokeWidth={2.4} />
                </Pressable>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={styles.testSubjectTag}>{activeTestAssignment.subject}</Text>
                  <Text style={styles.testHeaderTitle} numberOfLines={1}>
                    {activeTestAssignment.title}
                  </Text>
                </View>
                <View style={[styles.timerBadge, isLowTimeWarning && styles.timerBadgeWarning]}>
                  <Clock size={11} color={isLowTimeWarning ? '#DC2626' : '#0066FF'} />
                  <Text style={[styles.timerBadgeText, isLowTimeWarning && styles.timerBadgeTextWarning]}>
                    {formatCountdown(remainingSeconds)}
                  </Text>
                </View>
              </View>

              {/* Progress Bar */}
              <View style={styles.progressBarTrack}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.round(
                        ((activeQuestionIndex + 1) / activeTestAssignment.questions.length) * 100
                      )}%`,
                    },
                  ]}
                />
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.testBodyContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Active Question Info */}
                <View style={styles.questionIndexRow}>
                  <Text style={styles.questionCountText}>
                    Question {activeQuestionIndex + 1} of {activeTestAssignment.questions.length}
                  </Text>
                  <Text style={styles.questionMarksBadge}>
                    {activeTestAssignment.questions[activeQuestionIndex].marks} Marks
                  </Text>
                </View>

                {/* Question Prompt */}
                <View style={styles.questionCard}>
                  <Text style={styles.questionPromptText}>
                    {activeTestAssignment.questions[activeQuestionIndex].question}
                  </Text>
                </View>

                {/* Options List */}
                <View style={styles.optionsList}>
                  {activeTestAssignment.questions[activeQuestionIndex].options.map((option, optIdx) => {
                    const currentQId = activeTestAssignment.questions![activeQuestionIndex].id;
                    const isSelected = selectedAnswers[currentQId] === optIdx;

                    const optionLetters = ['A', 'B', 'C', 'D'];
                    const letter = optionLetters[optIdx] || String(optIdx + 1);

                    return (
                      <Pressable
                        key={`${currentQId}-opt-${optIdx}`}
                        onPress={() => handleSelectOption(currentQId, optIdx)}
                        style={[
                          styles.optionCard,
                          isSelected && styles.optionCardSelected,
                        ]}
                      >
                        <View
                          style={[
                            styles.optionLetterCircle,
                            isSelected && styles.optionLetterCircleSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.optionLetterText,
                              isSelected && styles.optionLetterTextSelected,
                            ]}
                          >
                            {letter}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.optionContentText,
                            isSelected && styles.optionContentTextSelected,
                          ]}
                        >
                          {option}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Test Navigation Bar */}
              <View style={styles.testFooterRow}>
                <Pressable
                  onPress={() => {
                    void haptics.selection();
                    setActiveQuestionIndex((prev) => Math.max(prev - 1, 0));
                  }}
                  disabled={activeQuestionIndex === 0}
                  style={[
                    styles.testNavBtn,
                    activeQuestionIndex === 0 && styles.testNavBtnDisabled,
                  ]}
                >
                  <ArrowLeft size={16} color={activeQuestionIndex === 0 ? '#94A3B8' : '#475569'} />
                  <Text
                    style={[
                      styles.testNavBtnText,
                      activeQuestionIndex === 0 && { color: '#94A3B8' },
                    ]}
                  >
                    Previous
                  </Text>
                </Pressable>

                {activeQuestionIndex < activeTestAssignment.questions.length - 1 ? (
                  <Pressable
                    onPress={() => {
                      void haptics.selection();
                      setActiveQuestionIndex((prev) => prev + 1);
                    }}
                    style={styles.testNextBtn}
                  >
                    <Text style={styles.testNextBtnText}>Next Question</Text>
                    <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={handleConfirmSubmitTest}
                    style={styles.testSubmitBtn}
                  >
                    <Sparkles size={16} color="#FFFFFF" />
                    <Text style={styles.testSubmitBtnText}>Submit Test</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>

      {/* ============================================================== */}
      {/* TEST RESULT & SCORE BREAKDOWN CELEBRATORY MODAL               */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(testResultSummary)}
        transparent
        animationType="slide"
        onRequestClose={() => setTestResultSummary(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.resultDialogCard}>
            <View style={styles.resultHeader}>
              <View style={styles.trophyCircle}>
                <Trophy size={32} color="#059669" strokeWidth={2.2} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.resultTitle}>Test Completed & Scored!</Text>
                <Text style={styles.resultSubtitle}>
                  Correct solutions and explanations are now revealed below.
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  void haptics.selection();
                  setTestResultSummary(null);
                }}
                style={styles.closeCircleBtn}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            {/* Score & Accuracy Box */}
            <View style={styles.resultScoreBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={styles.resultScoreValue}>
                  {testResultSummary?.obtainedMarks} / {testResultSummary?.maxMarks} Marks
                </Text>
                <View style={styles.accuracyPill}>
                  <Text style={styles.accuracyPillText}>
                    {testResultSummary?.percentage}% Accuracy
                  </Text>
                </View>
              </View>
              <Text style={styles.resultAccuracyText}>
                {testResultSummary?.correctCount} of {testResultSummary?.totalCount} Questions Answered Correctly
              </Text>
            </View>

            {/* REVEALED SOLUTIONS BREAKDOWN RIGHT HERE */}
            <View style={styles.solutionsHeaderRow}>
              <Sparkles size={15} color="#0066FF" />
              <Text style={styles.solutionsHeaderTitle}>
                Revealed Solution Key ({testResultSummary?.assignment.questions?.length ?? 0} Questions)
              </Text>
            </View>

            <ScrollView
              style={{ maxHeight: 360, width: '100%' }}
              contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {testResultSummary?.assignment.questions?.map((q, idx) => {
                const studentAns = testResultSummary.selectedAnswers?.[q.id];
                const isCorrect = studentAns === q.correctOptionIndex;
                const letters = ['A', 'B', 'C', 'D'];

                return (
                  <View key={q.id} style={styles.solutionCard}>
                    <View style={styles.solutionCardTop}>
                      <Text style={styles.solutionQNum}>Question {idx + 1}</Text>
                      <View
                        style={[
                          styles.solutionBadge,
                          isCorrect ? { backgroundColor: '#ECFDF5' } : { backgroundColor: '#FEF2F2' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.solutionBadgeText,
                            isCorrect ? { color: '#059669' } : { color: '#DC2626' },
                          ]}
                        >
                          {isCorrect ? `+${q.marks} Marks` : '0 Marks'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.solutionPrompt}>{q.question}</Text>

                    {/* Student Selection */}
                    <View
                      style={[
                        styles.studentChoiceRow,
                        isCorrect ? styles.studentChoiceCorrect : styles.studentChoiceWrong,
                      ]}
                    >
                      {isCorrect ? (
                        <CheckCircle2 size={15} color="#059669" />
                      ) : (
                        <X size={15} color="#DC2626" />
                      )}
                      <Text
                        style={[
                          styles.studentChoiceText,
                          isCorrect ? { color: '#065F46' } : { color: '#991B1B' },
                        ]}
                      >
                        Your Answer:{' '}
                        {studentAns !== undefined
                          ? `(${letters[studentAns]}) ${q.options[studentAns]}`
                          : 'Unanswered'}
                      </Text>
                    </View>

                    {/* Correct Answer Display */}
                    {!isCorrect && (
                      <View style={styles.correctAnswerRow}>
                        <Check size={14} color="#059669" strokeWidth={2.6} />
                        <Text style={styles.correctAnswerText}>
                          Correct Answer: ({letters[q.correctOptionIndex]}) {q.options[q.correctOptionIndex]}
                        </Text>
                      </View>
                    )}

                    {/* Educational Explanation */}
                    {Boolean(q.explanation) && (
                      <View style={styles.solutionExplanationBox}>
                        <Text style={styles.solutionExplanationLabel}>Rationale:</Text>
                        <Text style={styles.solutionExplanationText}>{q.explanation}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={() => {
                void haptics.selection();
                setTestResultSummary(null);
              }}
              style={styles.closeResultBtn}
            >
              <Text style={styles.closeResultBtnText}>Done & Return to Tasks</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* HOMEWORK SUBMISSION MODAL                                      */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(activeHomeworkAssignment)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveHomeworkAssignment(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.homeworkModalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalHeaderTitle}>Submit Assignment</Text>
                <Text style={styles.modalHeaderSubtitle}>
                  {activeHomeworkAssignment?.title}
                </Text>
              </View>
              <Pressable
                onPress={() => setActiveHomeworkAssignment(null)}
                style={styles.closeCircleBtn}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
              <View style={{ gap: 12, paddingVertical: 8 }}>
                <View style={styles.instructionsBox}>
                  <Text style={styles.instructionsTitle}>Faculty Prompt:</Text>
                  <Text style={styles.instructionsText}>
                    {activeHomeworkAssignment?.description}
                  </Text>
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={styles.inputLabel}>Written Response / Solution Steps *</Text>
                  <TextInput
                    style={[styles.textInput, { height: 95, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Type your complete solution or response..."
                    value={homeworkAnswerText}
                    onChangeText={setHomeworkAnswerText}
                  />
                </View>

                {/* Real Document Picker Attachment */}
                <View style={{ gap: 6 }}>
                  <Text style={styles.inputLabel}>Attached Worksheet / File</Text>
                  {pickedSubmissionFile ? (
                    <View style={styles.attachedFilePill}>
                      <FileText size={14} color="#0066FF" />
                      <Text style={[styles.attachedFilePillText, { flex: 1 }]} numberOfLines={1}>
                        {pickedSubmissionFile.name}
                      </Text>
                      <Pressable onPress={() => setPickedSubmissionFile(null)} hitSlop={8}>
                        <X size={14} color="#DC2626" />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => void handlePickHomeworkFile()}
                      style={styles.attachBtn}
                    >
                      <FileCheck2 size={15} color="#0066FF" />
                      <Text style={styles.attachBtnText}>Attach Worksheet (PDF / Image)</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </ScrollView>

            <View style={styles.homeworkActionsRow}>
              <Pressable
                onPress={() => setActiveHomeworkAssignment(null)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmSubmitHomework()}
                disabled={isUploadingAttachment || submitAssignmentMutation.isPending}
                style={[
                  styles.confirmSubmitBtn,
                  (isUploadingAttachment || submitAssignmentMutation.isPending) && { opacity: 0.75 },
                ]}
              >
                {isUploadingAttachment || submitAssignmentMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={15} color="#FFFFFF" />
                    <Text style={styles.confirmSubmitBtnText}>Submit to Faculty</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ============================================================== */}
      {/* REVIEW SUBMISSION & FEEDBACK MODAL                             */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(reviewSubmission)}
        transparent
        animationType="slide"
        onRequestClose={() => setReviewSubmission(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.reviewModalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalHeaderTitle}>Submission Review</Text>
                <Text style={styles.modalHeaderSubtitle}>
                  {reviewSubmission?.assignment.title}
                </Text>
              </View>
              <Pressable
                onPress={() => setReviewSubmission(null)}
                style={styles.closeCircleBtn}
              >
                <X size={18} color="#475569" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={{ gap: 12, paddingVertical: 10 }}>
                {reviewSubmission?.submission?.status === 'EVALUATED' && (
                  <View style={styles.scoreSummaryCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Award size={20} color="#059669" />
                      <Text style={styles.scoreSummaryVal}>
                        Marks: {reviewSubmission.submission.obtainedMarks} / {reviewSubmission.submission.maxMarks}
                      </Text>
                    </View>
                    {Boolean(reviewSubmission.submission.feedback) && (
                      <Text style={styles.scoreFeedbackBody}>
                        Teacher Remarks: &quot;{reviewSubmission.submission.feedback}&quot;
                      </Text>
                    )}
                  </View>
                )}

                {Boolean(reviewSubmission?.submission?.writtenAnswer) && (
                  <View style={styles.reviewAnswerBox}>
                    <Text style={styles.reviewAnswerLabel}>Your Submitted Answer:</Text>
                    <Text style={styles.reviewAnswerText}>
                      {reviewSubmission?.submission?.writtenAnswer}
                    </Text>
                  </View>
                )}

                {/* For Online Tests: Question by Question Key */}
                {reviewSubmission?.assignment.type === 'ONLINE_TEST' &&
                  reviewSubmission.assignment.questions?.map((q, idx) => {
                    const studentChoice = reviewSubmission.submission?.selectedAnswers?.[q.id];
                    const isCorrect = studentChoice === q.correctOptionIndex;

                    return (
                      <View key={q.id} style={styles.reviewQuestionItem}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.reviewQNum}>Question {idx + 1}</Text>
                          <Text
                            style={[
                              styles.reviewQStatus,
                              isCorrect ? { color: '#059669' } : { color: '#DC2626' },
                            ]}
                          >
                            {isCorrect ? `+${q.marks} Marks` : '0 Marks'}
                          </Text>
                        </View>
                        <Text style={styles.reviewQPrompt}>{q.question}</Text>
                        <Text style={styles.reviewQChoice}>
                          Your Choice: {studentChoice !== undefined ? q.options[studentChoice] : 'Not answered'}
                        </Text>
                        {!isCorrect && (
                          <Text style={styles.reviewQCorrect}>
                            Correct: {q.options[q.correctOptionIndex]}
                          </Text>
                        )}
                        {Boolean(q.explanation) && (
                          <Text style={styles.reviewQExplanation}>
                            Rationale: {q.explanation}
                          </Text>
                        )}
                      </View>
                    );
                  })}
              </View>
            </ScrollView>

            <Pressable
              onPress={() => setReviewSubmission(null)}
              style={styles.closeReviewBtn}
            >
              <Text style={styles.closeReviewBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* TIMETABLE SLOT DOSSIER MODAL                                   */}
      {/* ============================================================== */}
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
              <View style={styles.dossierHeaderTextGroup}>
                <Text style={styles.dossierSubjectName}>
                  {selectedSlot?.slot.subject}
                </Text>
                <Text style={styles.dossierClassName}>
                  {selectedSlot?.className} • {selectedSlot?.day}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedSlot(null)}
                style={styles.dossierCloseBtn}
                accessibilityLabel="Close lecture dossier"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={18} color="#64748B" strokeWidth={2.4} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.dossierScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
            >
              <View style={styles.dossierMetricsCard}>
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>PERIOD</Text>
                  <Text style={styles.dossierMetricVal}>
                    #{selectedSlot?.slot.period}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>TIME</Text>
                  <Text style={[styles.dossierMetricVal, { color: '#0066FF' }]}>
                    {selectedSlot?.slot.time}
                  </Text>
                </View>
                <View style={styles.dossierMetricDivider} />
                <View style={styles.dossierMetricItem}>
                  <Text style={styles.dossierMetricLabel}>ROOM</Text>
                  <Text style={styles.dossierMetricVal}>
                    {selectedSlot?.slot.room}
                  </Text>
                </View>
              </View>

              <View style={styles.dossierSectionCard}>
                <Text style={styles.dossierSectionTitle}>Faculty Information</Text>
                <View style={styles.dossierRow}>
                  <Text style={styles.dossierRowLabel}>Lecturer</Text>
                  <Text style={styles.dossierRowVal}>{selectedSlot?.slot.teacher}</Text>
                </View>
                <View style={[styles.dossierRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.dossierRowLabel}>Location</Text>
                  <Text style={styles.dossierRowVal}>{selectedSlot?.slot.room}</Text>
                </View>
              </View>
            </ScrollView>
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
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
    fontWeight: '500',
  },
  /* SEGMENTED SWITCHER */
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EFF4FB',
    marginHorizontal: 18,
    marginTop: 12,
    borderRadius: 14,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentBtnTextActive: {
    color: '#0066FF',
    fontWeight: '700',
  },
  segmentBadge: {
    backgroundColor: '#D97706',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  segmentBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 14,
  },
  centeredScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centeredErrorContainer: {
    width: '100%',
    paddingVertical: 24,
  },
  /* TIMETABLE STYLES */
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 30,
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  classesContainer: {
    gap: 14,
  },
  classSection: {
    gap: 10,
  },
  classNameBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  classNameText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  dayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  dayPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
  },
  dayPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayPillBtnActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  dayPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  dayPillTextActive: {
    color: '#FFFFFF',
  },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#0066FF',
  },
  daySummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  emptyDayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyDayTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyDayDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  periodBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  periodBreakBadge: {
    backgroundColor: '#FEF3C7',
  },
  periodBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0066FF',
  },
  periodBreakBadgeText: {
    color: '#B45309',
  },
  dayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 8,
  },
  dayTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  slotsCountText: {
    fontSize: 11,
    color: '#64748B',
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  slotLeftInfo: {
    flex: 1,
    gap: 2,
  },
  slotSubject: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  slotMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotMetaText: {
    fontSize: 11,
    color: '#64748B',
  },
  slotRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  timeBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#0066FF',
  },
  slotBreakRow: {
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 10,
    borderRadius: 10,
    marginVertical: 2,
    borderBottomWidth: 0,
  },
  slotBreakSubject: {
    color: '#B45309',
  },
  timeBreakBadge: {
    backgroundColor: '#FEF3C7',
  },
  timeBreakBadgeText: {
    color: '#B45309',
  },
  materialCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  materialTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  materialSubjectPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  materialSubjectText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  materialTypeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  materialOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0066FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  materialOpenBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* ASSIGNMENTS TAB STYLES */
  statsBannerGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statBannerCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 2,
  },
  statBannerNum: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  statBannerLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  asgFilterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  asgFilterPillActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  asgFilterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  asgFilterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  tasksList: {
    gap: 12,
  },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 9,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1.5,
  },
  taskCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  taskTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  taskTypeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  taskSubjectText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dueText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  taskDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  gradedScoreBanner: {
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  gradedScoreText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  gradedFeedbackText: {
    fontSize: 11,
    color: '#065F46',
    fontStyle: 'italic',
  },
  taskCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  taskMarksText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  startTestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0066FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  startTestBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  submitHomeworkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  submitHomeworkBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  submittedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  submittedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  reviewBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  /* TEST RUNNER MODAL */
  testModalSafe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  testContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  testHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  closeTestBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testSubjectTag: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0066FF',
    letterSpacing: 0.5,
  },
  testHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    maxWidth: 200,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  timerBadgeWarning: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  timerBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  timerBadgeTextWarning: {
    color: '#DC2626',
  },
  progressBarTrack: {
    height: 3,
    backgroundColor: '#E2E8F0',
    width: '100%',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#0066FF',
  },
  testBodyContent: {
    padding: 20,
    gap: 16,
  },
  questionIndexRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  questionCountText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  questionMarksBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  questionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  questionPromptText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 23,
  },
  optionsList: {
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  optionCardSelected: {
    borderColor: '#0066FF',
    backgroundColor: '#F0F7FF',
  },
  optionLetterCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterCircleSelected: {
    backgroundColor: '#0066FF',
  },
  optionLetterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  optionLetterTextSelected: {
    color: '#FFFFFF',
  },
  optionContentText: {
    flex: 1,
    fontSize: 14,
    color: '#334155',
    fontWeight: '500',
  },
  optionContentTextSelected: {
    color: '#0F172A',
    fontWeight: '700',
  },
  testFooterRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  testNavBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  testNavBtnDisabled: {
    opacity: 0.5,
  },
  testNavBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  testNextBtn: {
    flex: 1.5,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#0066FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  testNextBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  testSubmitBtn: {
    flex: 1.5,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  testSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* MODAL OVERLAYS & DIALOGS */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  resultDialogCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 24,
    padding: 18,
    gap: 10,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  trophyCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#A7F3D0',
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  resultSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  resultScoreBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    width: '100%',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  resultScoreValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#059669',
  },
  accuracyPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  accuracyPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  resultAccuracyText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  solutionsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
    marginTop: 2,
  },
  solutionsHeaderTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  solutionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 6,
  },
  solutionCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  solutionQNum: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  solutionBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  solutionBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  solutionPrompt: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
  },
  studentChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginTop: 2,
  },
  studentChoiceCorrect: {
    backgroundColor: '#ECFDF5',
  },
  studentChoiceWrong: {
    backgroundColor: '#FEF2F2',
  },
  studentChoiceText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  correctAnswerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  correctAnswerText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#15803D',
  },
  solutionExplanationBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#0066FF',
    marginTop: 2,
    gap: 2,
  },
  solutionExplanationLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  solutionExplanationText: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 15,
  },
  closeResultBtn: {
    backgroundColor: '#0066FF',
    width: '100%',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  closeResultBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* HOMEWORK MODAL */
  homeworkModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 36,
    gap: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  modalHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalHeaderSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  closeCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  instructionsTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  instructionsText: {
    fontSize: 12.5,
    color: '#1E293B',
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  attachedFilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  attachedFilePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0066FF',
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#0066FF',
    borderStyle: 'dashed',
    backgroundColor: '#F8FAFC',
  },
  attachBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  homeworkActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  confirmSubmitBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmSubmitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  /* REVIEW MODAL */
  reviewModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 36,
    gap: 12,
  },
  scoreSummaryCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 6,
  },
  scoreSummaryVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  scoreFeedbackBody: {
    fontSize: 12,
    color: '#065F46',
    fontStyle: 'italic',
  },
  reviewAnswerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewAnswerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  reviewAnswerText: {
    fontSize: 12.5,
    color: '#1E293B',
    lineHeight: 18,
  },
  reviewQuestionItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewQNum: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  reviewQStatus: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  reviewQPrompt: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  reviewQChoice: {
    fontSize: 12,
    color: '#334155',
  },
  reviewQCorrect: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
  },
  reviewQExplanation: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
  },
  closeReviewBtn: {
    backgroundColor: '#F1F5F9',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  closeReviewBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  /* TIMETABLE DOSSIER MODAL */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdropPressable: {
    flex: 1,
  },
  modalSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 36,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dossierIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  dossierHeaderTextGroup: {
    flex: 1,
  },
  dossierSubjectName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierClassName: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  dossierCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierScroll: {
    flexGrow: 0,
  },
  dossierMetricsCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dossierMetricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  dossierMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  dossierMetricVal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  dossierMetricDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  dossierSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  dossierSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  dossierRowLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  dossierRowVal: {
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '600',
  },
  subjectHubStripWrap: {
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  subjectHubStripHeader: {
    paddingHorizontal: 18,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectHubStripLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.7,
  },
  subjectHubStripHint: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '500',
  },
  subjectHubScrollContent: {
    paddingHorizontal: 18,
    gap: 8,
    paddingBottom: 2,
  },
  subjectHubChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  subjectHubChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    maxWidth: 150,
  },
  subjectHubPctPill: {
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  subjectHubPctText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0066FF',
  },
  subjectHubModalCard: {
    width: '100%',
    maxHeight: '86%',
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  subjectHubModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  subjectHubModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subjectHubCodePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  subjectHubCodeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0066FF',
  },
  subjectHubModalSub: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 4,
  },
  subjectHubCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectHubModalBody: {
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  subjectHubSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subjectHubSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },
  subjectHubSectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  subjectHubProgressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  subjectHubProgressValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0066FF',
  },
  subjectHubProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  subjectHubProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#0066FF',
  },
  subjectHubLogRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  subjectHubLogTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  subjectHubLogMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  subjectHubLogPct: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  subjectHubLogDate: {
    fontSize: 10.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  subjectHubSlotWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectHubSlotChip: {
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subjectHubSlotDay: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0369A1',
  },
  subjectHubSlotTime: {
    fontSize: 11,
    color: '#475569',
    marginTop: 1,
  },
  subjectHubItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  subjectHubItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  subjectHubItemMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  subjectHubStatusTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  subjectHubStatusTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  subjectHubOpenFileBtn: {
    backgroundColor: '#0066FF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  subjectHubOpenFileText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  subjectHubMarkScore: {
    fontSize: 13,
    fontWeight: '800',
    color: '#6D28D9',
  },
  subjectHubEmptyNote: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
});

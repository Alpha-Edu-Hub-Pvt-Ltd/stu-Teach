import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  CloudUpload,
  GraduationCap,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react-native';
import {
  ClassSubjectInfo,
  computeGradeFromPercentage,
  ExamMarkRecord,
  parseClassGradeSection,
  resolveExamGradingScale,
  supabaseDataService,
} from '../../services/supabase';
import {
  enqueueOfflineMutation,
  isLikelyNetworkError,
} from '../../utils/offlineQueue';
import { dispatchPushNotification } from '../../services/notifications';
import { TeacherDashboardResponse } from '../../types/api';
import { showAppAlert } from '@/store/dialogStore';

interface HomeroomMarksEntryProps {
  userId?: string;
  institutionId?: string;
  evaluatorName?: string;
  dashboard?: TeacherDashboardResponse;
  onSavedSuccess?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

interface StudentMarkDraft {
  marks: string;
  isAbsent: boolean;
  remarks: string;
}

interface StudentMarkRowProps {
  student: {
    id: string;
    full_name: string;
    roll_number?: string | null;
    student_code: string;
  };
  existingRow?: ExamMarkRecord;
  edit?: Partial<StudentMarkDraft>;
  maxMarks: number;
  passingMarks: number;
  isExamLocked: boolean;
  activeGradingScale: ReturnType<typeof resolveExamGradingScale>;
  onUpdateDraft: (studentId: string, patch: Partial<StudentMarkDraft>) => void;
}

const StudentMarkRow = React.memo(function StudentMarkRow({
  student,
  existingRow,
  edit,
  maxMarks,
  passingMarks,
  isExamLocked,
  activeGradingScale,
  onUpdateDraft,
}: StudentMarkRowProps) {
  const draft: StudentMarkDraft = {
    marks:
      edit?.marks !== undefined
        ? edit.marks
        : existingRow &&
            existingRow.marks_obtained !== null &&
            existingRow.marks_obtained !== undefined
          ? String(existingRow.marks_obtained)
          : '',
    isAbsent:
      edit?.isAbsent !== undefined ? edit.isAbsent : Boolean(existingRow?.is_absent),
    remarks: edit?.remarks !== undefined ? edit.remarks : (existingRow?.remarks ?? ''),
  };

  const numeric = Number(draft.marks);
  const hasValidNum =
    !draft.isAbsent &&
    draft.marks.trim() !== '' &&
    !Number.isNaN(numeric) &&
    numeric >= 0 &&
    numeric <= (maxMarks || 100);
  const pct = hasValidNum
    ? Math.round((numeric / (maxMarks || 100)) * 1000) / 10
    : null;
  const gradeInfo =
    pct !== null ? computeGradeFromPercentage(pct, activeGradingScale) : null;

  return (
    <View style={styles.studentMarkCard}>
      <View style={styles.studentCardTop}>
        <View style={{ flex: 1 }}>
          <View style={styles.studentNameRow}>
            <Text style={styles.studentName}>{student.full_name}</Text>
            {existingRow?.status === 'published' && (
              <View style={styles.publishedTag}>
                <Text style={styles.publishedTagText}>PUBLISHED</Text>
              </View>
            )}
          </View>
          <Text style={styles.studentSub}>
            Roll {student.roll_number || '—'} • {student.student_code}
          </Text>
        </View>

        <Pressable
          disabled={isExamLocked}
          onPress={() =>
            onUpdateDraft(student.id, {
              isAbsent: !draft.isAbsent,
              marks: !draft.isAbsent ? '' : draft.marks,
            })
          }
          style={[
            styles.absentBtn,
            draft.isAbsent && styles.absentBtnActive,
            isExamLocked && styles.disabledControl,
          ]}
        >
          <Text
            style={[
              styles.absentBtnText,
              draft.isAbsent && styles.absentBtnTextActive,
            ]}
          >
            {draft.isAbsent ? 'ABSENT' : 'Mark AB'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.entryRow}>
        <View style={styles.scoreInputWrap}>
          <TextInput
            value={draft.isAbsent ? 'AB' : draft.marks}
            onChangeText={(txt) =>
              onUpdateDraft(student.id, {
                marks: txt.replace(/[^0-9.]/g, ''),
                isAbsent: false,
              })
            }
            editable={!isExamLocked && !draft.isAbsent}
            keyboardType="decimal-pad"
            placeholder={`0 - ${maxMarks}`}
            placeholderTextColor="#94A3B8"
            style={[
              styles.scoreInput,
              draft.isAbsent && styles.scoreInputDisabled,
            ]}
          />
          <Text style={styles.maxMarksSuffix}>/ {maxMarks}</Text>
        </View>

        <View style={styles.liveEvalBadge}>
          {draft.isAbsent ? (
            <Text style={[styles.liveGradeText, { color: '#DC2626' }]}>
              AB • 0%
            </Text>
          ) : gradeInfo ? (
            <Text
              style={[
                styles.liveGradeText,
                {
                  color: numeric >= (passingMarks || 33) ? '#059669' : '#DC2626',
                },
              ]}
            >
              {gradeInfo.grade} • {pct}%
            </Text>
          ) : (
            <Text style={styles.liveGradeMuted}>Pending</Text>
          )}
        </View>
      </View>

      <TextInput
        value={draft.remarks}
        editable={!isExamLocked}
        onChangeText={(txt) => onUpdateDraft(student.id, { remarks: txt })}
        placeholder="Optional remarks for report card..."
        placeholderTextColor="#94A3B8"
        style={styles.remarksInput}
      />
    </View>
  );
});

export function HomeroomMarksEntry({
  userId,
  institutionId,
  evaluatorName,
  dashboard,
  onSavedSuccess,
  onDirtyChange,
}: HomeroomMarksEntryProps) {
  const queryClient = useQueryClient();

  const staffQuery = useQuery({
    queryKey: ['teacher-staff-homeroom', userId, institutionId],
    queryFn: () =>
      supabaseDataService.getTeacherStaffRecord({
        staffId: userId,
        institutionId,
      }),
    enabled: Boolean(userId),
  });

  const homeroomClassQuery = useQuery({
    queryKey: ['teacher-canonical-homeroom', userId, institutionId],
    queryFn: () => supabaseDataService.getHomeroomByTeacher(userId!, institutionId),
    enabled: Boolean(userId),
  });

  const resolvedInstitutionId =
    institutionId ||
    homeroomClassQuery.data?.institution_id ||
    staffQuery.data?.institution_id ||
    '';

  const rawHomeroom =
    (homeroomClassQuery.data
      ? `${homeroomClassQuery.data.class_grade}-${homeroomClassQuery.data.section}`
      : '') ||
    dashboard?.assignedHomeroom ||
    dashboard?.teacher?.academic_duties?.homeroomClass ||
    staffQuery.data?.academic_duties?.homeroomClass ||
    '';

  const parsedHomeroom = useMemo(
    () => parseClassGradeSection(rawHomeroom),
    [rawHomeroom]
  );

  const hasHomeroom = Boolean(parsedHomeroom.classGrade && parsedHomeroom.section);

  const examsQuery = useQuery({
    queryKey: ['institutional-examinations', resolvedInstitutionId],
    queryFn: () => supabaseDataService.getExaminations(resolvedInstitutionId),
    enabled: Boolean(resolvedInstitutionId && hasHomeroom),
  });

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');

  const activeExamId = useMemo(() => {
    if (selectedExamId && exams.some((ex) => ex.id === selectedExamId)) {
      return selectedExamId;
    }
    return exams[0]?.id ?? '';
  }, [exams, selectedExamId]);

  const activeExam = useMemo(
    () => exams.find((ex) => ex.id === activeExamId) ?? null,
    [exams, activeExamId]
  );

  const gradingScalesQuery = useQuery({
    queryKey: ['grading-scales', resolvedInstitutionId],
    queryFn: () => supabaseDataService.getGradingScales(resolvedInstitutionId),
    enabled: Boolean(resolvedInstitutionId && hasHomeroom),
    staleTime: 1000 * 60 * 60 * 6,
  });

  const activeGradingScale = useMemo(
    () =>
      resolveExamGradingScale(
        gradingScalesQuery.data,
        activeExam?.grading_scale_name
      ),
    [gradingScalesQuery.data, activeExam?.grading_scale_name]
  );

  const isExamLocked = Boolean(activeExam?.is_locked);

  const studentsQuery = useQuery({
    queryKey: [
      'homeroom-students',
      resolvedInstitutionId,
      parsedHomeroom.classGrade,
      parsedHomeroom.section,
    ],
    queryFn: () =>
      supabaseDataService.getHomeroomStudents({
        institutionId: resolvedInstitutionId,
        classGrade: parsedHomeroom.classGrade,
        section: parsedHomeroom.section,
      }),
    enabled: Boolean(resolvedInstitutionId && hasHomeroom),
  });

  const subjectsQuery = useQuery({
    queryKey: [
      'homeroom-subjects',
      resolvedInstitutionId,
      activeExamId,
      parsedHomeroom.classGrade,
      parsedHomeroom.section,
    ],
    queryFn: () =>
      supabaseDataService.getHomeroomClassSubjects({
        institutionId: resolvedInstitutionId,
        examId: activeExamId,
        classGrade: parsedHomeroom.classGrade,
        section: parsedHomeroom.section,
      }),
    enabled: Boolean(resolvedInstitutionId && activeExamId && hasHomeroom),
    staleTime: 1000 * 60 * 30,
  });

  const classMarksQuery = useQuery({
    queryKey: [
      'class-exam-marks',
      resolvedInstitutionId,
      activeExamId,
      parsedHomeroom.classGrade,
      parsedHomeroom.section,
    ],
    queryFn: () =>
      supabaseDataService.getClassExamMarks({
        institutionId: resolvedInstitutionId,
        examId: activeExamId,
        classGrade: parsedHomeroom.classGrade,
        section: parsedHomeroom.section,
      }),
    enabled: Boolean(resolvedInstitutionId && activeExamId && hasHomeroom),
  });

  const electiveEnrollmentsQuery = useQuery({
    queryKey: ['class-electives', resolvedInstitutionId, homeroomClassQuery.data?.id],
    queryFn: () =>
      supabaseDataService.getClassElectiveEnrollments(
        resolvedInstitutionId,
        homeroomClassQuery.data!.id
      ),
    enabled: Boolean(resolvedInstitutionId && homeroomClassQuery.data?.id),
  });

  const classSubjectsMetaQuery = useQuery({
    queryKey: ['faculty-bundle', userId, resolvedInstitutionId],
    queryFn: () =>
      supabaseDataService.getFacultyBundle(userId!, resolvedInstitutionId),
    enabled: Boolean(userId && resolvedInstitutionId && hasHomeroom),
    staleTime: 1000 * 60 * 30,
  });

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const allClassStudents = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);
  const [selectedSubjectName, setSelectedSubjectName] = useState<string>('');

  const selectedSubject: ClassSubjectInfo | null = useMemo(() => {
    if (!selectedSubjectName) return null;
    return (
      subjects.find(
        (s) => s.subject.toLowerCase() === selectedSubjectName.toLowerCase()
      ) ?? null
    );
  }, [subjects, selectedSubjectName]);

  const students = useMemo(() => {
    if (!selectedSubject) return allClassStudents;
    const classSubjectsMeta = classSubjectsMetaQuery.data?.class_subjects ?? [];
    const matchedSub = classSubjectsMeta.find(
      (cs) => cs.subject_name?.toLowerCase() === selectedSubject.subject.toLowerCase()
    );
    if (!matchedSub?.is_elective || !matchedSub.subject_id) {
      return allClassStudents;
    }
    const enrolledIds = new Set(
      (electiveEnrollmentsQuery.data ?? [])
        .filter((e) => e.subject_id === matchedSub.subject_id)
        .map((e) => e.student_id)
    );
    return enrolledIds.size > 0
      ? allClassStudents.filter((st) => enrolledIds.has(st.id))
      : allClassStudents;
  }, [
    allClassStudents,
    classSubjectsMetaQuery.data?.class_subjects,
    electiveEnrollmentsQuery.data,
    selectedSubject,
  ]);
  const existingMarks = useMemo(
    () => classMarksQuery.data ?? [],
    [classMarksQuery.data]
  );

  const existingMarksMap = useMemo(() => {
    const map = new Map<string, ExamMarkRecord>();
    for (const m of existingMarks) {
      map.set(`${m.student_id}::${m.subject.toLowerCase()}`, m);
    }
    return map;
  }, [existingMarks]);

  const [editsByKey, setEditsByKey] = useState<
    Record<string, Partial<StudentMarkDraft>>
  >({});

  const prevDirtyRef = useRef(false);
  useEffect(() => {
    const isDirty = Object.keys(editsByKey).length > 0;
    if (prevDirtyRef.current !== isDirty) {
      prevDirtyRef.current = isDirty;
      onDirtyChange?.(isDirty);
    }
  }, [editsByKey, onDirtyChange]);

  const getDraftKey = useCallback(
    (studentId: string, subjName: string) =>
      `${activeExamId}::${subjName.toLowerCase()}::${studentId}`,
    [activeExamId]
  );

  const getEffectiveDraft = (studentId: string): StudentMarkDraft => {
    if (!selectedSubject) {
      return { marks: '', isAbsent: false, remarks: '' };
    }
    const existing = existingMarksMap.get(
      `${studentId}::${selectedSubject.subject.toLowerCase()}`
    );
    const base: StudentMarkDraft = {
      marks:
        existing && existing.marks_obtained !== null && existing.marks_obtained !== undefined
          ? String(existing.marks_obtained)
          : '',
      isAbsent: Boolean(existing?.is_absent),
      remarks: existing?.remarks ?? '',
    };
    const edit = editsByKey[getDraftKey(studentId, selectedSubject.subject)];
    return edit ? { ...base, ...edit } : base;
  };

  const subjectStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { entered: number; published: number; total: number }
    >();
    const total = students.length;
    for (const subj of subjects) {
      const matching = existingMarks.filter(
        (m) => m.subject.toLowerCase() === subj.subject.toLowerCase()
      );
      const entered = matching.filter(
        (m) => m.is_absent || (m.marks_obtained !== null && m.marks_obtained !== undefined)
      ).length;
      const published = matching.filter((m) => m.status === 'published').length;
      map.set(subj.subject.toLowerCase(), { entered, published, total });
    }
    return map;
  }, [subjects, existingMarks, students.length]);

  const upsertMutation = useMutation({
    mutationFn: async (payload: { status: 'draft' | 'published'; entries: ExamMarkRecord[] }) => {
      try {
        await supabaseDataService.upsertExamMarks(payload.entries);
        return { queuedOffline: false };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await enqueueOfflineMutation({
            type: 'UPSERT_EXAM_MARKS',
            payload: payload.entries,
          });
          return { queuedOffline: true };
        }
        throw err;
      }
    },
    onSuccess: (res, variables) => {
      const savedSubjectPrefix = selectedSubject
        ? `${activeExamId}::${selectedSubject.subject.toLowerCase()}::`
        : '';
      if (savedSubjectPrefix) {
        setEditsByKey((prev) => {
          const next: Record<string, Partial<StudentMarkDraft>> = {};
          for (const [k, v] of Object.entries(prev)) {
            if (!k.startsWith(savedSubjectPrefix)) {
              next[k] = v;
            }
          }
          return next;
        });
      }
      if (res?.queuedOffline) {
        showAppAlert(
          'Marks Saved Offline',
          `${variables.entries.length} mark record(s) for ${selectedSubject?.subject} queued offline and will sync automatically when connectivity returns.`
        );
        onSavedSuccess?.();
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['class-exam-marks'] });
      queryClient.invalidateQueries({ queryKey: ['student-exam-reports'] });
      if (variables.status === 'published') {
        const targetIds = Array.from(
          new Set(
            variables.entries
              .map((entry) => entry.student_id)
              .filter((id): id is string => Boolean(id))
          )
        );
        void dispatchPushNotification({
          institutionId: resolvedInstitutionId,
          targetRoles: ['STUDENT'],
          targetUserIds: targetIds.length > 0 ? targetIds : undefined,
          title: 'Exam Results Published',
          body: `${selectedSubject?.subject || 'Subject'} marks for ${parsedHomeroom.classGrade}-${parsedHomeroom.section} are now available.`,
          category: 'exam',
          route: '/(student)/(tabs)/examination',
        });
      }
      showAppAlert(
        variables.status === 'published' ? 'Marks Published' : 'Draft Saved',
        variables.status === 'published'
          ? `${variables.entries.length} student record(s) for ${selectedSubject?.subject} in ${parsedHomeroom.classGrade}-${parsedHomeroom.section} are now live on student report cards.`
          : `${variables.entries.length} draft record(s) saved for ${selectedSubject?.subject}.`
      );
      onSavedSuccess?.();
    },
    onError: (err: unknown) => {
      showAppAlert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save examination marks to Supabase.'
      );
    },
  });

  const updateDraft = useCallback(
    (studentId: string, patch: Partial<StudentMarkDraft>) => {
      if (!selectedSubject) return;
      const key = getDraftKey(studentId, selectedSubject.subject);
      setEditsByKey((prev) => ({
        ...prev,
        [key]: {
          ...(prev[key] ?? {}),
          ...patch,
        },
      }));
    },
    [getDraftKey, selectedSubject]
  );

  const handleSaveMarks = (targetStatus: 'draft' | 'published') => {
    if (!activeExamId || !selectedSubject || !resolvedInstitutionId) return;
    if (isExamLocked) {
      showAppAlert(
        'Results Locked',
        'Administration has locked this examination. Marks cannot be modified.'
      );
      return;
    }

    const maxMarks = selectedSubject.maxMarks || 100;
    const passingMarks = selectedSubject.passingMarks || 33;
    const entries: ExamMarkRecord[] = [];
    const errors: string[] = [];

    for (const student of students) {
      const draft = getEffectiveDraft(student.id);

      if (draft.isAbsent) {
        entries.push({
          institution_id: resolvedInstitutionId,
          exam_id: activeExamId,
          student_id: student.id,
          student_code: student.student_code,
          student_name: student.full_name,
          class_grade: student.class_grade || parsedHomeroom.classGrade,
          section: student.section || parsedHomeroom.section,
          roll_number: student.roll_number ?? null,
          subject: selectedSubject.subject,
          marks_obtained: null,
          max_marks: maxMarks,
          passing_marks: passingMarks,
          is_absent: true,
          is_exempt: false,
          percentage: 0,
          grade: 'AB',
          grade_point: 0,
          is_pass: false,
          evaluator_name:
            evaluatorName ||
            staffQuery.data?.full_name ||
            dashboard?.teacher?.full_name ||
            'Homeroom Faculty',
          remarks: draft.remarks.trim() || 'Marked absent during examination.',
          status: targetStatus,
        });
        continue;
      }

      const trimmed = draft.marks.trim();
      if (!trimmed) {
        if (targetStatus === 'published') {
          errors.push(`${student.full_name} has no marks entered`);
        }
        continue;
      }

      const numeric = Number(trimmed);
      if (Number.isNaN(numeric) || numeric < 0 || numeric > maxMarks) {
        errors.push(`${student.full_name}: marks must be between 0 and ${maxMarks}`);
        continue;
      }

      const pct = maxMarks > 0 ? Math.round((numeric / maxMarks) * 1000) / 10 : 0;
      const gradeInfo = computeGradeFromPercentage(pct, activeGradingScale);

      entries.push({
        institution_id: resolvedInstitutionId,
        exam_id: activeExamId,
        student_id: student.id,
        student_code: student.student_code,
        student_name: student.full_name,
        class_grade: student.class_grade || parsedHomeroom.classGrade,
        section: student.section || parsedHomeroom.section,
        roll_number: student.roll_number ?? null,
        subject: selectedSubject.subject,
        marks_obtained: numeric,
        max_marks: maxMarks,
        passing_marks: passingMarks,
        is_absent: false,
        is_exempt: false,
        percentage: pct,
        grade: gradeInfo.grade,
        grade_point: gradeInfo.gradePoint,
        is_pass: numeric >= passingMarks,
        evaluator_name:
          evaluatorName ||
          staffQuery.data?.full_name ||
          dashboard?.teacher?.full_name ||
          'Homeroom Faculty',
        remarks: draft.remarks.trim() || null,
        status: targetStatus,
      });
    }

    if (errors.length > 0) {
      showAppAlert('Validation Check', errors.slice(0, 4).join('\n'));
      return;
    }

    if (entries.length === 0) {
      showAppAlert(
        'Nothing to Save',
        'Enter marks or mark a student Absent before saving.'
      );
      return;
    }

    upsertMutation.mutate({ status: targetStatus, entries });
  };

  if ((staffQuery.isLoading || homeroomClassQuery.isLoading) && !rawHomeroom) {
    return (
      <View style={styles.centerCard}>
        <ActivityIndicator color="#059669" />
        <Text style={styles.mutedText}>Verifying homeroom assignment...</Text>
      </View>
    );
  }

  if (!hasHomeroom) {
    return (
      <View style={styles.restrictedCard}>
        <View style={styles.restrictedIconBox}>
          <ShieldCheck size={26} color="#D97706" />
        </View>
        <Text style={styles.restrictedTitle}>Homeroom Faculty Access Only</Text>
        <Text style={styles.restrictedDesc}>
          Examination marks entry across class subjects is exclusively authorized for each
          class&apos;s designated Homeroom Faculty. No homeroom class is currently assigned
          to your staff profile in the database.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Homeroom Class Banner */}
      <View style={styles.homeroomBanner}>
        <View style={styles.homeroomIconBox}>
          <GraduationCap size={20} color="#059669" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.homeroomEyebrow}>ASSIGNED HOMEROOM CLASS</Text>
          <Text style={styles.homeroomTitle}>
            {parsedHomeroom.classGrade} • Section {parsedHomeroom.section}
          </Text>
          <Text style={styles.homeroomSub}>
            Authorized to evaluate all subjects for {students.length} enrolled student
            {students.length === 1 ? '' : 's'}
          </Text>
        </View>
      </View>

      {/* Step 1: Select Examination from DB */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>1. Select Examination</Text>
        {examsQuery.isLoading ? (
          <ActivityIndicator size="small" color="#059669" />
        ) : exams.length === 0 ? (
          <View style={styles.emptyBox}>
            <Calendar size={22} color="#94A3B8" />
            <Text style={styles.emptyText}>
              No examinations found for your institution yet.
            </Text>
          </View>
        ) : (
          <View style={styles.examChipsWrap}>
            {exams.map((exam) => {
              const isSelected = exam.id === activeExamId;
              return (
                <Pressable
                  key={exam.id}
                  onPress={() => {
                    setSelectedExamId(exam.id);
                    setSelectedSubjectName('');
                  }}
                  style={[styles.examChip, isSelected && styles.examChipActive]}
                >
                  <Text
                    style={[
                      styles.examChipTitle,
                      isSelected && styles.examChipTitleActive,
                    ]}
                  >
                    {exam.title}
                  </Text>
                  <Text
                    style={[
                      styles.examChipMeta,
                      isSelected && styles.examChipMetaActive,
                    ]}
                  >
                    {exam.term || exam.phase || 'Exam'} • {exam.status || 'Active'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* Step 2: Select Subject OR Enter Student Marks */}
      {activeExam && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionLabel}>
              {selectedSubject
                ? `3. Enter Marks — ${selectedSubject.subject}`
                : '2. Select Class Subject'}
            </Text>
            {selectedSubject && (
              <Pressable
                onPress={() => setSelectedSubjectName('')}
                style={styles.changeSubjectBtn}
              >
                <ArrowLeftRight size={14} color="#059669" />
                <Text style={styles.changeSubjectText}>All Subjects</Text>
              </Pressable>
            )}
          </View>

          {subjectsQuery.isLoading ? (
            <ActivityIndicator size="small" color="#059669" style={{ marginTop: 8 }} />
          ) : !selectedSubject ? (
            subjects.length === 0 ? (
              <View style={styles.emptyBox}>
                <BookOpen size={22} color="#94A3B8" />
                <Text style={styles.emptyText}>
                  No subjects found for {parsedHomeroom.classGrade}-
                  {parsedHomeroom.section} in this exam or timetable.
                </Text>
              </View>
            ) : (
              <View style={styles.subjectsGrid}>
                {subjects.map((subj) => {
                  const stats = subjectStatsMap.get(subj.subject.toLowerCase()) ?? {
                    entered: 0,
                    published: 0,
                    total: students.length,
                  };
                  const isComplete = stats.total > 0 && stats.entered >= stats.total;
                  return (
                    <Pressable
                      key={subj.subject}
                      onPress={() => setSelectedSubjectName(subj.subject)}
                      style={styles.subjectCard}
                    >
                      <View style={styles.subjectCardTop}>
                        <View style={styles.subjectIconBadge}>
                          <BookOpen size={16} color="#059669" />
                        </View>
                        <View
                          style={[
                            styles.progressPill,
                            isComplete
                              ? styles.progressPillDone
                              : styles.progressPillPending,
                          ]}
                        >
                          <Text
                            style={[
                              styles.progressPillText,
                              isComplete
                                ? styles.progressPillTextDone
                                : styles.progressPillTextPending,
                            ]}
                          >
                            {stats.entered}/{stats.total} Entered
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.subjectName}>{subj.subject}</Text>
                      <Text style={styles.subjectMeta}>
                        Max {subj.maxMarks} • Pass {subj.passingMarks}
                        {stats.published > 0 ? ` • ${stats.published} Published` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : (
            <View style={{ gap: 12 }}>
              {/* Quick subject switcher pills */}
              <View style={styles.quickSubjectRow}>
                {subjects.map((s) => {
                  const active =
                    s.subject.toLowerCase() === selectedSubject.subject.toLowerCase();
                  return (
                    <Pressable
                      key={s.subject}
                      onPress={() => setSelectedSubjectName(s.subject)}
                      style={[
                        styles.quickSubjectPill,
                        active && styles.quickSubjectPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickSubjectText,
                          active && styles.quickSubjectTextActive,
                        ]}
                      >
                        {s.subject}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.subjectMetaBanner}>
                <Text style={styles.subjectMetaBannerText}>
                  Max Marks: {selectedSubject.maxMarks} • Passing:{' '}
                  {selectedSubject.passingMarks} • Class Roster: {students.length}
                </Text>
              </View>

              {isExamLocked && (
                <View style={styles.lockedBanner}>
                  <Lock size={15} color="#B45309" />
                  <Text style={styles.lockedBannerText}>
                    Results Locked by Admin — View Only
                  </Text>
                </View>
              )}

              {studentsQuery.isLoading || classMarksQuery.isLoading ? (
                <ActivityIndicator color="#059669" style={{ marginVertical: 20 }} />
              ) : students.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Users size={22} color="#94A3B8" />
                  <Text style={styles.emptyText}>
                    No students enrolled in {parsedHomeroom.classGrade}-
                    {parsedHomeroom.section}.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <FlatList
                    data={students}
                    keyExtractor={(item) => item.id}
                    scrollEnabled={false}
                    keyboardShouldPersistTaps="handled"
                    initialNumToRender={12}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === 'android'}
                    ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
                    renderItem={({ item: student }) => {
                      const subjKey = selectedSubject.subject.toLowerCase();
                      const existingRow = existingMarksMap.get(`${student.id}::${subjKey}`);
                      const edit = editsByKey[getDraftKey(student.id, selectedSubject.subject)];
                      return (
                        <StudentMarkRow
                          student={student}
                          existingRow={existingRow}
                          edit={edit}
                          maxMarks={selectedSubject.maxMarks}
                          passingMarks={selectedSubject.passingMarks || 33}
                          isExamLocked={isExamLocked}
                          activeGradingScale={activeGradingScale}
                          onUpdateDraft={updateDraft}
                        />
                      );
                    }}
                  />

                  <View style={styles.actionFooter}>
                    <Pressable
                      disabled={upsertMutation.isPending || isExamLocked}
                      onPress={() => handleSaveMarks('draft')}
                      style={[styles.draftBtn, isExamLocked && styles.disabledControl]}
                    >
                      <Text style={styles.draftBtnText}>Save Draft</Text>
                    </Pressable>
                    <Pressable
                      disabled={upsertMutation.isPending || isExamLocked}
                      onPress={() => handleSaveMarks('published')}
                      style={[styles.publishBtn, isExamLocked && styles.disabledControl]}
                    >
                      {upsertMutation.isPending ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <CloudUpload size={16} color="#FFFFFF" />
                          <Text style={styles.publishBtnText}>Publish Marks</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  mutedText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  restrictedCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    gap: 8,
  },
  restrictedIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  restrictedTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#92400E',
    textAlign: 'center',
  },
  restrictedDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#B45309',
    textAlign: 'center',
    fontWeight: '500',
  },
  homeroomBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  homeroomIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeroomEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.7,
  },
  homeroomTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 1,
  },
  homeroomSub: {
    fontSize: 12,
    color: '#047857',
    fontWeight: '600',
    marginTop: 2,
  },
  sectionBlock: { gap: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  changeSubjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  changeSubjectText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    textAlign: 'center',
  },
  examChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  examChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 140,
  },
  examChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  examChipTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  examChipTitleActive: { color: '#FFFFFF' },
  examChipMeta: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  examChipMetaActive: { color: '#D1FAE5' },
  subjectsGrid: { gap: 10 },
  subjectCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subjectCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  subjectIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  progressPillDone: { backgroundColor: '#DCFCE7' },
  progressPillPending: { backgroundColor: '#F1F5F9' },
  progressPillText: { fontSize: 11, fontWeight: '800' },
  progressPillTextDone: { color: '#15803D' },
  progressPillTextPending: { color: '#475569' },
  subjectName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  subjectMeta: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 3 },
  quickSubjectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  quickSubjectPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickSubjectPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  quickSubjectText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  quickSubjectTextActive: { color: '#FFFFFF' },
  subjectMetaBanner: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subjectMetaBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  studentMarkCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  studentCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  studentNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  studentName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  studentSub: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
  publishedTag: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  publishedTagText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
  absentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  absentBtnActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  absentBtnText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  absentBtnTextActive: { color: '#DC2626' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  scoreInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    flex: 1,
  },
  scoreInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    paddingVertical: 9,
  },
  scoreInputDisabled: { color: '#DC2626' },
  maxMarksSuffix: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  liveEvalBadge: {
    minWidth: 94,
    alignItems: 'flex-end',
  },
  liveGradeText: { fontSize: 13, fontWeight: '800' },
  liveGradeMuted: { fontSize: 12, fontWeight: '600', color: '#94A3B8' },
  remarksInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  actionFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  draftBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftBtnText: { fontSize: 14, fontWeight: '800', color: '#334155' },
  publishBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  lockedBannerText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
    flex: 1,
  },
  disabledControl: {
    opacity: 0.45,
  },
});

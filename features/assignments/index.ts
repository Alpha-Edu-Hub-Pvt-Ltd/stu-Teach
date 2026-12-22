import { readLocalCache, writeLocalCache } from '@/utils/localCache';
import { secureStorage } from '@/utils/storage';
import { apiClient } from '@/services/api';
import { supabaseDataService } from '@/services/supabase';

let activeScopeUserGetter: (() => { userId?: string; tenantId?: string; role?: string } | null) | null = null;

export function registerAssignmentScopeUserGetter(
  getter: () => { userId?: string; tenantId?: string; role?: string } | null
): void {
  activeScopeUserGetter = getter;
}

export type AssignmentType = 'HOMEWORK' | 'ONLINE_TEST' | 'PROJECT';
export type AssignmentStatus = 'ACTIVE' | 'DUE_SOON' | 'EVALUATED' | 'CLOSED';
export type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'EVALUATED' | 'LATE';

export interface TestQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex?: number;
  marks: number;
  explanation?: string;
}

export interface AssignmentItem {
  id: string;
  institutionId?: string;
  title: string;
  description: string;
  subject: string;
  subjectId?: string | null;
  classGrade: string;
  section: string;
  targetClass: string;
  teacherId: string;
  teacherName: string;
  dueDate: string;
  totalMarks: number;
  type: AssignmentType;
  timeLimitMinutes?: number;
  status: AssignmentStatus;
  questions?: TestQuestion[];
  submissionsCount?: number;
  evaluatedCount?: number;
  createdAt: string;
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  rollNumber: string;
  classGrade: string;
  section: string;
  submittedAt: string;
  status: SubmissionStatus;
  submissionType: AssignmentType;
  writtenAnswer?: string;
  attachedFileName?: string;
  attachedFileSize?: string;
  attachedFileUrl?: string;
  selectedAnswers?: Record<string, number>; // questionId -> optionIndex
  obtainedMarks?: number;
  maxMarks: number;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
  gradedResult?: {
    obtainedMarks: number;
    maxMarks: number;
    percentage: number;
    correctCount: number;
    totalCount: number;
    questions: TestQuestion[];
  } | null;
}

const STORAGE_ASSIGNMENTS_KEY = 'alpha_edu_assignments_v1';
const STORAGE_SUBMISSIONS_KEY = 'alpha_edu_submissions_v1';

class AssignmentRepository {
  private assignmentsCache: AssignmentItem[] | null = null;
  private submissionsCache: StudentSubmission[] | null = null;
  private activeScopeKey: string | null = null;

  private getScopeKey(institutionId?: string): string {
    const user = activeScopeUserGetter?.() ?? null;
    const uid = (user?.userId || 'anon').replace(/[^a-zA-Z0-9._-]/g, '_');
    const inst = (institutionId || user?.tenantId || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
    return `${inst}_${uid}`;
  }

  private getStorageKeys(scopeKey: string) {
    const safeScope = scopeKey.replace(/[^a-zA-Z0-9._-]/g, '_');
    return {
      assignmentsKey: `${STORAGE_ASSIGNMENTS_KEY}_${safeScope}`,
      submissionsKey: `${STORAGE_SUBMISSIONS_KEY}_${safeScope}`,
    };
  }

  private ensureScope(institutionId?: string): string {
    const scopeKey = this.getScopeKey(institutionId);
    if (this.activeScopeKey && this.activeScopeKey !== scopeKey) {
      this.assignmentsCache = null;
      this.submissionsCache = null;
    }
    this.activeScopeKey = scopeKey;
    return scopeKey;
  }

  async clearCache(): Promise<void> {
    const scopeKey = this.activeScopeKey || this.getScopeKey();
    const { assignmentsKey, submissionsKey } = this.getStorageKeys(scopeKey);
    this.assignmentsCache = null;
    this.submissionsCache = null;
    this.activeScopeKey = null;
    await Promise.allSettled([
      secureStorage.removeItem(STORAGE_ASSIGNMENTS_KEY),
      secureStorage.removeItem(STORAGE_SUBMISSIONS_KEY),
      secureStorage.removeItem(assignmentsKey),
      secureStorage.removeItem(submissionsKey),
    ]);
  }

  async getAssignments(institutionId?: string): Promise<AssignmentItem[]> {
    const scopeKey = this.ensureScope(institutionId);
    const { assignmentsKey } = this.getStorageKeys(scopeKey);
    const activeRole = activeScopeUserGetter?.()?.role;

    if (activeRole === 'STUDENT') {
      try {
        const res = await apiClient.get<{
          success?: boolean;
          assignments?: any[];
        }>('/api/student/assignments');
        if (res.data?.success && Array.isArray(res.data.assignments)) {
          const mapped: AssignmentItem[] = res.data.assignments.map((db) => ({
            id: db.id,
            title: db.title,
            description: db.description || '',
            subject: db.subject || '',
            classGrade: db.class_grade || '',
            section: db.section || '',
            targetClass: db.class_target || '',
            teacherId: db.teacher_id || '',
            teacherName: db.teacher_name || 'Faculty',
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
          this.assignmentsCache = mapped;
          await this.persistAssignments(assignmentsKey);
          return this.assignmentsCache;
        }
      } catch {
        // Fall through to cache/storage
      }
    } else {
      // Teacher flow: load live institutional assignments from Supabase scoped by institutionId
      try {
        const dbItems = await supabaseDataService.getAssignments(
          undefined,
          institutionId
        );
        if (dbItems) {
          const mapped: AssignmentItem[] = dbItems.map((db) => ({
            id: db.id,
            title: db.title,
            description: db.description || '',
            subject: db.subject || '',
            classGrade: db.class_grade || '',
            section: db.section || '',
            targetClass: db.class_target || '',
            teacherId: db.teacher_id || '',
            teacherName: db.teacher_name || 'Faculty',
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
          this.assignmentsCache = mapped;
          await this.persistAssignments(assignmentsKey);
          return this.assignmentsCache;
        }
      } catch {
        // Fall through to cache/storage
      }
    }

    if (this.assignmentsCache) return this.assignmentsCache;

    try {
      const cached = await readLocalCache<AssignmentItem[]>(assignmentsKey);
      if (cached?.data) {
        this.assignmentsCache = cached.data;
        return this.assignmentsCache;
      }
    } catch {
      // Empty fallback
    }
    this.assignmentsCache = [];
    return this.assignmentsCache;
  }

  async getSubmissions(assignmentId?: string, institutionId?: string): Promise<StudentSubmission[]> {
    const scopeKey = this.ensureScope(institutionId);
    const { submissionsKey } = this.getStorageKeys(scopeKey);
    // Attempt loading live submissions from Supabase
    try {
      const dbSubs = await supabaseDataService.getAssignmentSubmissions(assignmentId, institutionId);
      if (dbSubs && dbSubs.length > 0) {
        const mapped: StudentSubmission[] = dbSubs.map((row) => ({
          id: row.id,
          assignmentId: row.assignment_id,
          studentId: row.student_id,
          studentName: row.student_name,
          studentCode: row.student_code,
          rollNumber: row.roll_number || '',
          classGrade: row.class_grade || '',
          section: row.section || '',
          submittedAt: row.submitted_at || new Date().toISOString(),
          status: (row.status as SubmissionStatus) || 'SUBMITTED',
          submissionType: (row.submission_type as AssignmentType) || 'ONLINE_TEST',
          writtenAnswer: row.written_answer || undefined,
          attachedFileName: row.attached_file_name || undefined,
          attachedFileSize: row.attached_file_size || undefined,
          attachedFileUrl: row.attached_file_url || undefined,
          selectedAnswers: row.selected_answers || undefined,
          obtainedMarks: row.obtained_marks !== null && row.obtained_marks !== undefined ? Number(row.obtained_marks) : undefined,
          maxMarks: Number(row.max_marks || 20),
          feedback: row.feedback || undefined,
          gradedBy: row.graded_by || undefined,
          gradedAt: row.graded_at || undefined,
        }));
        if (!assignmentId) {
          this.submissionsCache = mapped;
          await this.persistSubmissions(submissionsKey);
        }
        return mapped;
      }
    } catch {
      // Fall through to cache/storage
    }

    if (this.submissionsCache) {
      return assignmentId
        ? this.submissionsCache.filter((s) => s.assignmentId === assignmentId)
        : this.submissionsCache;
    }

    try {
      const cached = await readLocalCache<StudentSubmission[]>(submissionsKey);
      if (cached?.data) {
        this.submissionsCache = cached.data;
        return assignmentId
          ? this.submissionsCache.filter((s) => s.assignmentId === assignmentId)
          : this.submissionsCache;
      }
    } catch {
      // Fallback to initial
    }
    this.submissionsCache = [];
    return assignmentId
      ? this.submissionsCache.filter((s) => s.assignmentId === assignmentId)
      : this.submissionsCache;
  }

  async createAssignment(assignment: Omit<AssignmentItem, 'id' | 'createdAt'>): Promise<AssignmentItem> {
    const institutionId = assignment.institutionId || activeScopeUserGetter?.()?.tenantId;
    const assignments = await this.getAssignments(institutionId);

    // Synchronize to Supabase institutional_assignments first so we share its real UUID
    const createdInDb = await supabaseDataService.createAssignment({
      institution_id: assignment.institutionId,
      teacher_id: assignment.teacherId,
      title: assignment.title,
      description: assignment.description,
      class_target: assignment.targetClass,
      class_grade: assignment.classGrade,
      section: assignment.section,
      subject: assignment.subject,
      subject_id: assignment.subjectId || null,
      assignment_type: assignment.type,
      due_date: assignment.dueDate,
      max_marks: assignment.totalMarks,
      time_limit_minutes: assignment.timeLimitMinutes,
      questions: assignment.questions,
      teacher_name: assignment.teacherName,
    });

    const newAssignment: AssignmentItem = {
      ...assignment,
      id: createdInDb?.id || `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: createdInDb?.created_at || new Date().toISOString(),
      submissionsCount: 0,
      evaluatedCount: 0,
    };

    this.assignmentsCache = [newAssignment, ...assignments];
    await this.persistAssignments();
    return newAssignment;
  }

  async extendDueDate(assignmentId: string, newDueDate: string): Promise<void> {
    const institutionId = activeScopeUserGetter?.()?.tenantId;
    await supabaseDataService.extendAssignmentDueDate(assignmentId, newDueDate, institutionId);
    const assignments = await this.getAssignments(institutionId);
    this.assignmentsCache = assignments.map((a) =>
      a.id === assignmentId ? { ...a, dueDate: newDueDate } : a
    );
    await this.persistAssignments();
  }

  async submitAssignment(submission: Omit<StudentSubmission, 'id' | 'submittedAt'>): Promise<StudentSubmission> {
    const institutionId = activeScopeUserGetter?.()?.tenantId;
    const res = await apiClient.post<{
      success?: boolean;
      submission?: any;
      gradedResult?: StudentSubmission['gradedResult'];
    }>(`/api/student/assignments/${encodeURIComponent(submission.assignmentId)}/submit`, {
      selectedAnswers: submission.selectedAnswers,
      writtenAnswer: submission.writtenAnswer,
      attachedFileName: submission.attachedFileName,
      attachedFileSize: submission.attachedFileSize,
      attachedFileUrl: submission.attachedFileUrl,
    });

    const savedInDb = res.data?.submission;
    const gradedResult = res.data?.gradedResult ?? null;

    const submissions = await this.getSubmissions(undefined, institutionId);
    const existingIndex = submissions.findIndex(
      (s) => s.assignmentId === submission.assignmentId && s.studentId === submission.studentId
    );

    const newSubmission: StudentSubmission = {
      ...submission,
      id: savedInDb?.id || (existingIndex >= 0 ? submissions[existingIndex].id : `sub-${Date.now()}`),
      submittedAt: savedInDb?.submitted_at || new Date().toISOString(),
      status: (savedInDb?.status as SubmissionStatus) || submission.status,
      obtainedMarks:
        typeof savedInDb?.obtained_marks === 'number'
          ? savedInDb.obtained_marks
          : gradedResult?.obtainedMarks ?? submission.obtainedMarks,
      maxMarks:
        typeof savedInDb?.max_marks === 'number'
          ? savedInDb.max_marks
          : gradedResult?.maxMarks ?? submission.maxMarks,
      feedback: savedInDb?.feedback ?? submission.feedback,
      gradedBy: savedInDb?.graded_by ?? submission.gradedBy,
      gradedAt: savedInDb?.graded_at ?? submission.gradedAt,
      gradedResult,
    };

    if (existingIndex >= 0) {
      submissions[existingIndex] = newSubmission;
      this.submissionsCache = [...submissions];
    } else {
      this.submissionsCache = [newSubmission, ...submissions];
    }
    await this.persistSubmissions();

    // Update assignment submission count
    const assignments = await this.getAssignments(institutionId);
    const asgIndex = assignments.findIndex((a) => a.id === submission.assignmentId);
    if (asgIndex >= 0) {
      const asgSubmissions = this.submissionsCache.filter((s) => s.assignmentId === submission.assignmentId);
      assignments[asgIndex] = {
        ...assignments[asgIndex],
        submissionsCount: asgSubmissions.length,
        evaluatedCount: asgSubmissions.filter((s) => s.status === 'EVALUATED').length,
      };
      this.assignmentsCache = [...assignments];
      await this.persistAssignments();
    }

    return newSubmission;
  }

  async gradeSubmission(
    submissionId: string,
    obtainedMarks: number,
    feedback: string,
    gradedBy: string
  ): Promise<StudentSubmission> {
    const institutionId = activeScopeUserGetter?.()?.tenantId;
    const submissions = await this.getSubmissions(undefined, institutionId);
    const index = submissions.findIndex((s) => s.id === submissionId);
    if (index === -1) {
      throw new Error('Submission not found');
    }

    const updated: StudentSubmission = {
      ...submissions[index],
      obtainedMarks,
      feedback,
      gradedBy,
      status: 'EVALUATED',
      gradedAt: new Date().toISOString(),
    };

    await supabaseDataService.gradeSubmissionInDb({
      submissionId,
      assignmentId: updated.assignmentId,
      institutionId,
      obtainedMarks,
      feedback,
      gradedBy,
    });

    submissions[index] = updated;
    this.submissionsCache = [...submissions];
    await this.persistSubmissions();

    // Update assignment evaluated count
    const assignments = await this.getAssignments(institutionId);
    const asgIndex = assignments.findIndex((a) => a.id === updated.assignmentId);
    if (asgIndex >= 0) {
      const asgSubmissions = this.submissionsCache.filter((s) => s.assignmentId === updated.assignmentId);
      assignments[asgIndex] = {
        ...assignments[asgIndex],
        evaluatedCount: asgSubmissions.filter((s) => s.status === 'EVALUATED').length,
      };
      this.assignmentsCache = [...assignments];
      await this.persistAssignments();
    }

    return updated;
  }

  private async persistAssignments(key?: string): Promise<void> {
    if (this.assignmentsCache) {
      const storageKey = key || this.getStorageKeys(this.ensureScope()).assignmentsKey;
      await writeLocalCache(storageKey, this.assignmentsCache);
    }
  }

  private async persistSubmissions(key?: string): Promise<void> {
    if (this.submissionsCache) {
      const storageKey = key || this.getStorageKeys(this.ensureScope()).submissionsKey;
      await writeLocalCache(storageKey, this.submissionsCache);
    }
  }
}

export const assignmentRepo = new AssignmentRepository();

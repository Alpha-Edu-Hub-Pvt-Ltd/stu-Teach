import { secureStorage } from '@/utils/storage';
import { supabaseDataService } from '@/services/supabase';

export type AssignmentType = 'HOMEWORK' | 'ONLINE_TEST' | 'PROJECT';
export type AssignmentStatus = 'ACTIVE' | 'DUE_SOON' | 'EVALUATED' | 'CLOSED';
export type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'EVALUATED' | 'LATE';

export interface TestQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  marks: number;
  explanation?: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  subject: string;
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
  selectedAnswers?: Record<string, number>; // questionId -> optionIndex
  obtainedMarks?: number;
  maxMarks: number;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
}

const STORAGE_ASSIGNMENTS_KEY = 'alpha_edu_assignments_v1';
const STORAGE_SUBMISSIONS_KEY = 'alpha_edu_submissions_v1';

// Initial realistic institutional assignments tied to Class 10-A and Class 12-B
export const INITIAL_ASSIGNMENTS: AssignmentItem[] = [
  {
    id: 'asg-math-01',
    title: 'Calculus & Quadratic Equations Mastery Test',
    description:
      'Timed objective diagnostic evaluation testing algebraic decomposition, root discriminant formulas, and quadratic graphing principles.',
    subject: 'Mathematics',
    classGrade: 'Class 10',
    section: 'A',
    targetClass: 'Class 10-A',
    teacherId: 'fac-uuid-1234',
    teacherName: 'Dr. Anand Ramanujan',
    dueDate: '2026-12-08',
    totalMarks: 20,
    type: 'ONLINE_TEST',
    timeLimitMinutes: 20,
    status: 'ACTIVE',
    questions: [
      {
        id: 'q1',
        question: 'What is the discriminant formula of the quadratic equation ax² + bx + c = 0?',
        options: ['b² - 4ac', 'b² + 4ac', '2b - 4ac', '√(b² - 4ac)'],
        correctOptionIndex: 0,
        marks: 5,
        explanation: 'The discriminant is denoted by Δ = b² - 4ac, determining the nature of roots.',
      },
      {
        id: 'q2',
        question: 'If the discriminant Δ > 0 and is a perfect square, what is the nature of the roots?',
        options: ['Real, distinct, and rational', 'Real and equal', 'Complex conjugate', 'Irrational only'],
        correctOptionIndex: 0,
        marks: 5,
        explanation: 'When Δ > 0 and is a perfect square, roots are real, distinct, and rational numbers.',
      },
      {
        id: 'q3',
        question: 'What are the roots of the quadratic polynomial x² - 5x + 6 = 0?',
        options: ['x = 2 and x = 3', 'x = -2 and x = -3', 'x = 1 and x = 6', 'x = -1 and x = -6'],
        correctOptionIndex: 0,
        marks: 5,
        explanation: 'Factoring: (x - 2)(x - 3) = 0 yields x = 2 and x = 3.',
      },
      {
        id: 'q4',
        question: 'What is the sum of the roots (α + β) of the quadratic equation 2x² - 8x + 6 = 0?',
        options: ['4', '-4', '3', '-3'],
        correctOptionIndex: 0,
        marks: 5,
        explanation: 'Sum of roots is -b/a = -(-8)/2 = 8/2 = 4.',
      },
    ],
    submissionsCount: 2,
    evaluatedCount: 1,
    createdAt: '2026-11-28T10:00:00Z',
  },
  {
    id: 'asg-math-02',
    title: 'Geometry & Coordinate Theorems Worksheet',
    description:
      'Complete problems 1 through 12 from NCERT Chapter 7 coordinate plane theorems. Demonstrate full algebraic steps for section formulas.',
    subject: 'Mathematics',
    classGrade: 'Class 10',
    section: 'A',
    targetClass: 'Class 10-A',
    teacherId: 'fac-uuid-1234',
    teacherName: 'Dr. Anand Ramanujan',
    dueDate: '2026-12-10',
    totalMarks: 25,
    type: 'HOMEWORK',
    status: 'ACTIVE',
    submissionsCount: 1,
    evaluatedCount: 0,
    createdAt: '2026-11-29T14:30:00Z',
  },
  {
    id: 'asg-calc-01',
    title: 'Differential Calculus & Chain Rule Diagnostic',
    description:
      'Comprehensive midterm preparation on parametric derivatives, trigonometric differentiation, and tangent approximations.',
    subject: 'Calculus',
    classGrade: 'Class 12',
    section: 'B',
    targetClass: 'Class 12-B',
    teacherId: 'fac-uuid-1234',
    teacherName: 'Dr. Anand Ramanujan',
    dueDate: '2026-12-12',
    totalMarks: 50,
    type: 'ONLINE_TEST',
    timeLimitMinutes: 30,
    status: 'ACTIVE',
    questions: [
      {
        id: 'qc1',
        question: 'What is the derivative of f(x) = sin(x²)?',
        options: ['2x cos(x²)', 'cos(x²)', '2 cos(x)', '-2x cos(x²)'],
        correctOptionIndex: 0,
        marks: 10,
        explanation: 'By the chain rule: d/dx[sin(u)] = cos(u) * du/dx = cos(x²) * 2x.',
      },
      {
        id: 'qc2',
        question: 'Evaluate the limit lim (x->0) [sin(x) / x]:',
        options: ['1', '0', 'Infinity', 'Undefined'],
        correctOptionIndex: 0,
        marks: 10,
        explanation: 'Fundamental trigonometric limit equals 1.',
      },
    ],
    submissionsCount: 1,
    evaluatedCount: 1,
    createdAt: '2026-11-25T08:00:00Z',
  },
];

// Initial submissions empty by default - populated strictly by real student activity in database
export const INITIAL_SUBMISSIONS: StudentSubmission[] = [];

class AssignmentRepository {
  private assignmentsCache: AssignmentItem[] | null = null;
  private submissionsCache: StudentSubmission[] | null = null;

  async getAssignments(): Promise<AssignmentItem[]> {
    // Attempt loading live institutional assignments from Supabase
    try {
      const dbItems = await supabaseDataService.getAssignments();
      if (dbItems && dbItems.length > 0) {
        const mapped: AssignmentItem[] = dbItems.map((db) => ({
          id: db.id,
          title: db.title,
          description: db.description || '',
          subject: db.subject || 'General',
          classGrade: db.class_grade || 'Class 10',
          section: db.section || 'A',
          targetClass: db.class_target || 'Class 10-A',
          teacherId: db.teacher_id || 'fac-uuid',
          teacherName: db.teacher_name || 'Faculty',
          dueDate: db.due_date,
          totalMarks: db.max_marks || 100,
          type: (db.assignment_type as any) || 'ONLINE_TEST',
          timeLimitMinutes: db.time_limit_minutes || undefined,
          status: (db.status as any) || 'ACTIVE',
          questions: db.questions || [],
          submissionsCount: db.total_submissions || 0,
          evaluatedCount: db.evaluated_count || 0,
          createdAt: db.created_at || new Date().toISOString(),
        }));
        this.assignmentsCache = mapped;
        await this.persistAssignments();
        return this.assignmentsCache;
      }
    } catch {
      // Fall through to cache/storage
    }

    if (this.assignmentsCache) return this.assignmentsCache;

    try {
      const stored = await secureStorage.getItem(STORAGE_ASSIGNMENTS_KEY);
      if (stored) {
        this.assignmentsCache = JSON.parse(stored) as AssignmentItem[];
        return this.assignmentsCache;
      }
    } catch {
      // Fallback to initial
    }
    this.assignmentsCache = [...INITIAL_ASSIGNMENTS];
    await this.persistAssignments();
    return this.assignmentsCache;
  }

  async getSubmissions(assignmentId?: string): Promise<StudentSubmission[]> {
    // Attempt loading live submissions from Supabase
    try {
      const dbSubs = await supabaseDataService.getAssignmentSubmissions(assignmentId);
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
          selectedAnswers: row.selected_answers || undefined,
          obtainedMarks: row.obtained_marks !== null && row.obtained_marks !== undefined ? Number(row.obtained_marks) : undefined,
          maxMarks: Number(row.max_marks || 20),
          feedback: row.feedback || undefined,
          gradedBy: row.graded_by || undefined,
          gradedAt: row.graded_at || undefined,
        }));
        if (!assignmentId) {
          this.submissionsCache = mapped;
          await this.persistSubmissions();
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
      const stored = await secureStorage.getItem(STORAGE_SUBMISSIONS_KEY);
      if (stored) {
        this.submissionsCache = JSON.parse(stored) as StudentSubmission[];
        return assignmentId
          ? this.submissionsCache.filter((s) => s.assignmentId === assignmentId)
          : this.submissionsCache;
      }
    } catch {
      // Fallback to initial
    }
    this.submissionsCache = [...INITIAL_SUBMISSIONS];
    await this.persistSubmissions();
    return assignmentId
      ? this.submissionsCache.filter((s) => s.assignmentId === assignmentId)
      : this.submissionsCache;
  }

  async createAssignment(assignment: Omit<AssignmentItem, 'id' | 'createdAt'>): Promise<AssignmentItem> {
    const assignments = await this.getAssignments();

    // Synchronize to Supabase institutional_assignments first so we share its real UUID
    const createdInDb = await supabaseDataService.createAssignment({
      title: assignment.title,
      description: assignment.description,
      class_target: assignment.targetClass,
      class_grade: assignment.classGrade,
      section: assignment.section,
      subject: assignment.subject,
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
    await supabaseDataService.extendAssignmentDueDate(assignmentId, newDueDate);
    const assignments = await this.getAssignments();
    this.assignmentsCache = assignments.map((a) =>
      a.id === assignmentId ? { ...a, dueDate: newDueDate } : a
    );
    await this.persistAssignments();
  }

  async submitAssignment(submission: Omit<StudentSubmission, 'id' | 'submittedAt'>): Promise<StudentSubmission> {
    const savedInDb = await supabaseDataService.upsertAssignmentSubmission({
      assignment_id: submission.assignmentId,
      student_id: submission.studentId,
      student_name: submission.studentName,
      student_code: submission.studentCode,
      roll_number: submission.rollNumber,
      class_grade: submission.classGrade,
      section: submission.section,
      status: submission.status,
      submission_type: submission.submissionType,
      written_answer: submission.writtenAnswer,
      attached_file_name: submission.attachedFileName,
      attached_file_size: submission.attachedFileSize,
      selected_answers: submission.selectedAnswers,
      obtained_marks: submission.obtainedMarks,
      max_marks: submission.maxMarks,
      feedback: submission.feedback,
      graded_by: submission.gradedBy,
      graded_at: submission.gradedAt,
    });

    const submissions = await this.getSubmissions();
    // Check if student already submitted this assignment
    const existingIndex = submissions.findIndex(
      (s) => s.assignmentId === submission.assignmentId && s.studentId === submission.studentId
    );

    const newSubmission: StudentSubmission = {
      ...submission,
      id: savedInDb?.id || (existingIndex >= 0 ? submissions[existingIndex].id : `sub-${Date.now()}`),
      submittedAt: savedInDb?.submitted_at || new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      submissions[existingIndex] = newSubmission;
      this.submissionsCache = [...submissions];
    } else {
      this.submissionsCache = [newSubmission, ...submissions];
    }
    await this.persistSubmissions();

    // Update assignment submission count
    const assignments = await this.getAssignments();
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
    const submissions = await this.getSubmissions();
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

    void supabaseDataService.gradeSubmissionInDb({
      submissionId,
      assignmentId: updated.assignmentId,
      obtainedMarks,
      feedback,
      gradedBy,
    });

    submissions[index] = updated;
    this.submissionsCache = [...submissions];
    await this.persistSubmissions();

    // Update assignment evaluated count
    const assignments = await this.getAssignments();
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

  private async persistAssignments(): Promise<void> {
    if (this.assignmentsCache) {
      try {
        await secureStorage.setItem(STORAGE_ASSIGNMENTS_KEY, JSON.stringify(this.assignmentsCache));
      } catch {
        // Ignore
      }
    }
  }

  private async persistSubmissions(): Promise<void> {
    if (this.submissionsCache) {
      try {
        await secureStorage.setItem(STORAGE_SUBMISSIONS_KEY, JSON.stringify(this.submissionsCache));
      } catch {
        // Ignore
      }
    }
  }
}

export const assignmentRepo = new AssignmentRepository();

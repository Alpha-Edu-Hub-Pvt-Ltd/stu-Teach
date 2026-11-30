import { secureStorage } from '@/utils/storage';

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

// Initial submissions matching student STU-2026-101 and peers
export const INITIAL_SUBMISSIONS: StudentSubmission[] = [
  {
    id: 'sub-001',
    assignmentId: 'asg-math-01',
    studentId: 'd748f2c3-88bc-4613-ba14-5b4d7904001a',
    studentName: 'Anupam Yadav',
    studentCode: 'STU-2026-101',
    rollNumber: '101',
    classGrade: 'Class 10',
    section: 'A',
    submittedAt: '2026-11-29T16:20:00Z',
    status: 'EVALUATED',
    submissionType: 'ONLINE_TEST',
    selectedAnswers: { q1: 0, q2: 0, q3: 0, q4: 0 },
    obtainedMarks: 20,
    maxMarks: 20,
    feedback: 'Outstanding mastery of quadratic relations and root characteristics!',
    gradedBy: 'Dr. Anand Ramanujan',
    gradedAt: '2026-11-29T18:00:00Z',
  },
  {
    id: 'sub-002',
    assignmentId: 'asg-math-01',
    studentId: 'stu-peer-102',
    studentName: 'Priya Sharma',
    studentCode: 'STU-2026-102',
    rollNumber: '102',
    classGrade: 'Class 10',
    section: 'A',
    submittedAt: '2026-11-30T11:15:00Z',
    status: 'SUBMITTED',
    submissionType: 'ONLINE_TEST',
    selectedAnswers: { q1: 0, q2: 1, q3: 0, q4: 0 },
    obtainedMarks: 15,
    maxMarks: 20,
  },
  {
    id: 'sub-003',
    assignmentId: 'asg-math-02',
    studentId: 'stu-peer-103',
    studentName: 'Rohit Verma',
    studentCode: 'STU-2026-103',
    rollNumber: '103',
    classGrade: 'Class 10',
    section: 'A',
    submittedAt: '2026-11-30T14:40:00Z',
    status: 'SUBMITTED',
    submissionType: 'HOMEWORK',
    writtenAnswer: 'Completed questions 1 to 12. Attached handwritten solution sheet scanned via CamScanner.',
    attachedFileName: 'rohit_geometry_worksheet.pdf',
    attachedFileSize: '1.8 MB',
    maxMarks: 25,
  },
];

class AssignmentRepository {
  private assignmentsCache: AssignmentItem[] | null = null;
  private submissionsCache: StudentSubmission[] | null = null;

  async getAssignments(): Promise<AssignmentItem[]> {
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

  async getSubmissions(): Promise<StudentSubmission[]> {
    if (this.submissionsCache) return this.submissionsCache;
    try {
      const stored = await secureStorage.getItem(STORAGE_SUBMISSIONS_KEY);
      if (stored) {
        this.submissionsCache = JSON.parse(stored) as StudentSubmission[];
        return this.submissionsCache;
      }
    } catch {
      // Fallback to initial
    }
    this.submissionsCache = [...INITIAL_SUBMISSIONS];
    await this.persistSubmissions();
    return this.submissionsCache;
  }

  async createAssignment(assignment: Omit<AssignmentItem, 'id' | 'createdAt'>): Promise<AssignmentItem> {
    const assignments = await this.getAssignments();
    const newAssignment: AssignmentItem = {
      ...assignment,
      id: `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
      submissionsCount: 0,
      evaluatedCount: 0,
    };
    this.assignmentsCache = [newAssignment, ...assignments];
    await this.persistAssignments();
    return newAssignment;
  }

  async submitAssignment(submission: Omit<StudentSubmission, 'id' | 'submittedAt'>): Promise<StudentSubmission> {
    const submissions = await this.getSubmissions();
    // Check if student already submitted this assignment
    const existingIndex = submissions.findIndex(
      (s) => s.assignmentId === submission.assignmentId && s.studentId === submission.studentId
    );

    const newSubmission: StudentSubmission = {
      ...submission,
      id: existingIndex >= 0 ? submissions[existingIndex].id : `sub-${Date.now()}`,
      submittedAt: new Date().toISOString(),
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

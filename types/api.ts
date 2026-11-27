export type AppRole = 'STUDENT' | 'TEACHER';

export interface UserSession {
  userId: string;
  tenantId: string;
  role: AppRole;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  mustChangePassword: boolean;
  institutionName?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: UserSession;
  redirectUrl?: string;
  error?: string;
}

export interface ChangePasswordRequest {
  email: string;
  oldPassword: string;
  newPassword: string;
}

export interface ChangePasswordResponse {
  success: boolean;
  message?: string;
  error?: string;
}

export interface StudentFeeHistoryItem {
  receiptNo: string;
  date: string;
  amount: number;
  term: string;
  status: string;
}

export interface StudentRemarkItem {
  date: string;
  author: string;
  text: string;
}

export interface StudentProfile {
  id: string;
  institution_id: string;
  institution_name: string;
  student_code: string;
  full_name: string;
  student_email: string;
  class_grade: string;
  section: string;
  roll_number: string;
  dob: string;
  gender: string;
  blood_group: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact: string;
  address: string;
  attendance_percentage: string;
  fee_status: 'Paid' | 'Due' | 'Pending';
  fee_amount_due: number;
  fee_amount_paid: number;
  fee_history: StudentFeeHistoryItem[];
  remarks: StudentRemarkItem[];
  status: string;
}

export interface TeacherProfile {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  institution_name?: string;
  address?: string;
  qualifications?: string;
  leave_balance?: number;
  salary_net?: number;
  academic_duties?: {
    homeroomClass?: string;
    subjectsTaught?: string[];
  };
}

export interface TeacherAssignmentItem {
  id: string;
  title: string;
  description: string;
  class_grade?: string;
  classGrade?: string;
  section?: string;
  due_date?: string;
  dueDate?: string;
  total_marks?: number;
  totalMarks?: number;
  submissions_count?: number;
  status?: string;
}

export interface TimetableSlot {
  period: number;
  time: string;
  subject: string;
  teacher: string;
  room: string;
}

export interface TimetableResponse {
  success: boolean;
  academicYear: string;
  status: string;
  periodsCount: number;
  schedule: Record<string, Record<string, TimetableSlot[]>>;
}

export interface NoticeItem {
  id: string;
  title: string;
  category: string;
  priority: 'High' | 'Medium' | 'Low' | string;
  date: string;
  content: string;
}

export interface TeacherClassSummary {
  name: string;
  studentCount: number;
  subject: string;
}

export interface TeacherStudentSummary {
  id: string;
  student_code: string;
  full_name: string;
  class_grade: string;
  section: string;
  roll_number: string;
  attendance_percentage: string;
  fee_status: string;
}

export interface TeacherDashboardResponse {
  success: boolean;
  teacher: TeacherProfile;
  assignedHomeroom?: string;
  classes: TeacherClassSummary[];
  students: TeacherStudentSummary[];
  stats: {
    assignedClassesCount: number;
    totalStudentsCount: number;
    attendanceRate: string;
    pendingEvaluationsCount: number;
  };
}

export interface CreateAssignmentRequest {
  title: string;
  description: string;
  classGrade: string;
  section: string;
  dueDate: string;
  totalMarks: number;
}

export interface SubmitMarksRequest {
  examId: string;
  subject: string;
  classGrade: string;
  section: string;
  marks: Array<{
    studentId: string;
    score: number;
    maxScore: number;
  }>;
}

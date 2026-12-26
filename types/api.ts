export type AppRole = 'STUDENT' | 'TEACHER' | 'DRIVER';

export interface BusStopItem {
  name?: string;
  stop_name?: string;
  label?: string;
  time?: string;
  eta?: string;
  order?: number;
}

export interface BusRouteItem {
  id: string;
  bus_id: string | null;
  route_name: string;
  stops: Array<BusStopItem | string>;
}

export interface BusTripStopLog {
  name: string;
  at?: string;
  by?: string;
}

export interface BusTripItem {
  id: string;
  bus_id: string;
  bus_number: string;
  route_id?: string | null;
  conductor_id?: string | null;
  conductor_name?: string | null;
  trip_type: 'MORNING_PICKUP' | 'AFTERNOON_DROP' | string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'EMERGENCY' | string;
  current_checkpoint?: string | null;
  stops_completed?: BusTripStopLog[] | null;
  started_at?: string | null;
  ended_at?: string | null;
}

export interface DriverBusItem {
  id: string;
  bus_number: string;
  registration_plate?: string | null;
  capacity?: number | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  conductor_staff_id?: string | null;
  conductor_name?: string | null;
  routes: BusRouteItem[];
  activeTrip: BusTripItem | null;
  isAssignedToMe?: boolean;
}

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
  supabaseClaimToken?: string | null;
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
  token?: string;
}

export interface StudentFeeHistoryItem {
  receiptNo?: string;
  receipt_number?: string;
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
  fee_status: 'Paid' | 'Due' | 'Pending' | 'paid' | 'due' | 'partial' | string;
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
  emergency_contact?: string;
  date_of_birth?: string;
  academic_qualifications?: string;
  qualifications?: string;
  blood_group?: string;
  alt_phone?: string;
  bio?: string;
  teaching_philosophy?: string;
  leave_balance?: number;
  salary_net?: number;
  monthly_salary?: number;
  academic_duties?: {
    homeroomClass?: string;
    subjectsTaught?: string[];
  };
  employment_type?: string;
}

export interface UpdateTeacherProfileRequest {
  staff_id: string;
  full_name?: string;
  phone?: string;
  alt_phone?: string;
  emergency_contact?: string;
  address?: string;
  academic_qualifications?: string;
  date_of_birth?: string;
  blood_group?: string;
  bio?: string;
  teaching_philosophy?: string;
}

export interface FacultyTimetableSlot {
  id: string;
  day: string;
  periodNumber: number;
  timeRange: string;
  startTime: string;
  endTime: string;
  subject: string;
  classTitle: string;
  room: string;
  building?: string;
  isBreak?: boolean;
  isFreePeriod?: boolean;
  status?: string;
  classId?: string | null;
  subjectId?: string | null;
}

export interface FacultyTimetableResponse {
  success: boolean;
  teacher: {
    id: string;
    staff_code: string;
    full_name: string;
    designation: string;
    department: string;
  };
  day?: string;
  daySchedule: FacultyTimetableSlot[];
  weeklySchedule: Record<string, FacultyTimetableSlot[]>;
  totalWeeklyClasses: number;
}

export interface TeacherLeaveQuota {
  casual_leave_quota: number;
  casual_leave_taken: number;
  casual_leave_balance: number;
  earned_leave_quota: number;
  earned_leave_taken: number;
  earned_leave_balance: number;
  medical_leave_quota: number;
  medical_leave_taken: number;
  medical_leave_balance: number;
  total_remaining_days: number;
}

export interface TeacherLeaveApplication {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string;
  status: string;
  applied_at: string;
}

export interface TeacherLeaveResponse {
  success: boolean;
  quota: TeacherLeaveQuota;
  leave_balance: number;
  applications: TeacherLeaveApplication[];
}

export interface ApplyLeaveRequest {
  staff_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count?: number;
  reason: string;
}

export interface StudyMaterialItem {
  id: string;
  title: string;
  description?: string;
  subject: string;
  classGrade: string;
  section: string;
  targetClass?: string;
  fileUrl: string;
  fileName: string;
  fileSizeBytes?: number;
  fileType?: string;
  teacherName?: string;
  createdAt?: string;
}

export interface StudyMaterialsResponse {
  success: boolean;
  count: number;
  materials: StudyMaterialItem[];
}

export interface UploadMaterialRequest {
  staff_id: string;
  classGrade: string;
  section: string;
  subject: string;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileSizeBytes?: number;
  fileType?: string;
}

export interface SalarySlipItem {
  id: string;
  billingMonth: string;
  billingYear: number;
  cycle?: string;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  grossSalary: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  paymentStatus: string;
  transactionRef?: string;
  disbursedAt?: string;
}

export interface TeacherPayrollResponse {
  success: boolean;
  teacher: {
    id: string;
    staff_code: string;
    full_name: string;
    monthly_salary: number;
  };
  salary_net: number;
  latestSlip?: SalarySlipItem;
  salarySlips: SalarySlipItem[];
}

export type {
  AssignmentItem,
  AssignmentStatus,
  AssignmentType,
  StudentSubmission,
  SubmissionStatus,
  TestQuestion,
} from '@/features/assignments';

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
  isBreak?: boolean;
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
  createdAt?: string;
  content: string;
  targetAudience?: string;
  isBanner?: boolean;
  bannerTitle?: string | null;
  bannerSubtitle?: string | null;
  bannerTag1?: string | null;
  bannerTag2?: string | null;
  bannerTag3?: string | null;
}

export interface TeacherClassSummary {
  name: string;
  studentCount: number;
  subject: string;
  section?: string;
  class_grade?: string;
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
  dob?: string;
  gender?: string;
  blood_group?: string;
  parent_name?: string;
  parent_phone?: string;
  parent_email?: string;
  emergency_contact?: string;
  address?: string;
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

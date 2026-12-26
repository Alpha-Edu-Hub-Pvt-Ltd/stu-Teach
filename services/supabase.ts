/**
 * Alpha Edu Hub - Supabase Database Client & Services
 * Single source of truth for institutional attendance, notices, fees, receipts, and leave.
 */

import Constants from 'expo-constants';
import { apiClient } from '@/services/api';
import { formatLocalDateYmd } from '@/utils/date';
import {
  canonicalizeClassGrade,
  canonicalizeClassTarget,
} from '@/utils/classGrade';
import { fetchWithLocalFallback } from '@/utils/localCache';

const extraConfig = Constants.expoConfig?.extra as
  | { supabaseUrl?: string; supabaseAnonKey?: string }
  | undefined;
const SUPABASE_URL = (
  process.env.EXPO_PUBLIC_SUPABASE_URL ??
  extraConfig?.supabaseUrl ??
  ''
).trim();
const SUPABASE_ANON_KEY = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  extraConfig?.supabaseAnonKey ??
  ''
).trim();

let supabaseClaimToken: string | null = null;
let supabaseClaimRefresher: (() => Promise<string | null>) | null = null;
let inFlightClaimRefresh: Promise<string | null> | null = null;
const inFlightBundleRequests = new Map<string, Promise<unknown>>();

function decodeBase64UrlUtf8(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  if (typeof globalThis.atob === 'function') {
    return globalThis.atob(padded);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < padded.length; i += 4) {
    const a = chars.indexOf(padded[i]);
    const b = chars.indexOf(padded[i + 1]);
    const c = padded[i + 2] === '=' ? -1 : chars.indexOf(padded[i + 2]);
    const d = padded[i + 3] === '=' ? -1 : chars.indexOf(padded[i + 3]);
    if (a < 0 || b < 0) break;
    output += String.fromCharCode((a << 2) | (b >> 4));
    if (c >= 0) output += String.fromCharCode(((b & 15) << 4) | (c >> 2));
    if (d >= 0) output += String.fromCharCode(((c & 3) << 6) | d);
  }
  return output;
}

function isClaimTokenExpiredOrStale(token: string | null): boolean {
  if (!token) return true;
  const parts = token.split('.');
  if (parts.length < 2) return false;
  const payloadSegment = parts.length >= 3 ? parts[1] : parts[0];
  if (!payloadSegment) return false;
  try {
    const json = decodeBase64UrlUtf8(payloadSegment);
    const parsed = JSON.parse(json) as { exp?: unknown };
    if (typeof parsed.exp === 'number' && Number.isFinite(parsed.exp)) {
      return Date.now() >= (parsed.exp - 60) * 1000;
    }
  } catch {
    return false;
  }
  return false;
}

function formatSupabaseError(status: number, errorText: string): string {
  const trimmed = errorText.trim();
  let code = '';
  let message = '';
  try {
    const parsed = JSON.parse(trimmed) as { code?: unknown; message?: unknown };
    if (typeof parsed.code === 'string') code = parsed.code;
    if (typeof parsed.message === 'string') message = parsed.message;
  } catch {
    // Non-JSON response body
  }

  if (code === '42501' || status === 401 || status === 403 || message.toLowerCase().includes('row-level security')) {
    return 'Your session permissions could not be verified. Please pull to refresh or sign in again.';
  }

  return message || trimmed || `Request failed (${status}).`;
}

/**
 * Sets the signed tenant/user claim header sent to Supabase PostgREST & Storage RLS.
 */
export function setSupabaseClaimToken(token: string | null): void {
  supabaseClaimToken = token || null;
}

/**
 * Registers an async callback used to lazily refresh expired/missing Supabase claims.
 */
export function setSupabaseClaimRefresher(
  refresher: (() => Promise<string | null>) | null
): void {
  supabaseClaimRefresher = refresher;
}

async function refreshClaimOnce(): Promise<string | null> {
  if (!supabaseClaimRefresher) return null;
  if (!inFlightClaimRefresh) {
    inFlightClaimRefresh = supabaseClaimRefresher()
      .then((fresh) => {
        if (fresh) supabaseClaimToken = fresh;
        return fresh;
      })
      .catch(() => null)
      .finally(() => {
        inFlightClaimRefresh = null;
      });
  }
  return inFlightClaimRefresh;
}

export interface AttendanceRecord {
  id: string;
  institution_id?: string;
  student_id?: string;
  student_code: string;
  date: string; // YYYY-MM-DD
  status: 'PRESENT' | 'ABSENT' | 'HOLIDAY' | 'LEAVE';
  session: string;
  remarks?: string;
  created_at?: string;
}

export interface AttendanceSummary {
  totalWorkingDays: number;
  attendedDays: number;
  absentDays: number;
  leaveDays: number;
  attendancePercentage: number;
  records: AttendanceRecord[];
}

export interface NoticeRecord {
  id: string;
  institution_id?: string;
  title: string;
  content: string;
  target_audience?: string;
  priority?: 'high' | 'normal' | 'low';
  category: 'Academic' | 'Activities' | 'Events' | 'Fee';
  author: string;
  is_pinned?: boolean;
  is_banner?: boolean;
  banner_title?: string | null;
  banner_subtitle?: string | null;
  banner_tag_1?: string | null;
  banner_tag_2?: string | null;
  banner_tag_3?: string | null;
  status?: string | null;
  attachment_url?: string | null;
  created_at: string;
}

export interface FeeReceiptRecord {
  id: string;
  institution_id?: string;
  student_id?: string;
  student_code: string;
  receipt_number: string;
  title: string;
  term: string;
  payment_date: string; // YYYY-MM-DD
  payment_mode: string;
  transaction_id?: string;
  amount_paid: number;
  payment_status: 'PAID' | 'PENDING' | 'FAILED';
  breakdown: Record<string, number>;
  created_at?: string;
}

export interface FeeStructureRecord {
  id: string;
  class_grade: string;
  academic_year: string;
  tuition_fee: number;
  development_fee: number;
  laboratory_fee: number;
  library_fee: number;
  sports_activity_fee: number;
  total_annual_fee: number;
}

export interface StudentFeeOverview {
  student_id?: string;
  institution_id?: string;
  student_code: string;
  student_name: string;
  student_email?: string;
  student_phone?: string;
  class_grade: string;
  section?: string;
  fee_status: 'paid' | 'due' | 'partial' | 'unpaid';
  total_annual_fee: number;
  amount_paid: number;
  amount_due: number;
  structure: FeeStructureRecord | null;
  receipts: FeeReceiptRecord[];
}

export interface LeaveApplicationRecord {
  id: string;
  institution_id?: string;
  applicant_id?: string | null;
  applicant_type: 'STUDENT' | 'TEACHER';
  applicant_code: string;
  applicant_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  applied_at: string;
  reviewed_by?: string;
  remarks?: string;
}

export interface ExamSubjectDefinition {
  code?: string;
  name: string;
  max_marks?: number;
  weightage?: number;
  passing_marks?: number;
}

export interface ExamRecord {
  id: string;
  institution_id: string;
  title: string;
  academic_year?: string;
  term?: string;
  phase?: string;
  target_grades?: string[];
  sections?: string[];
  subjects?: ExamSubjectDefinition[];
  grading_scale_name?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  published_at?: string;
  is_locked?: boolean;
  instructions?: string;
  weightage?: number;
}

export interface GradingScaleBand {
  grade?: string;
  label?: string;
  min?: number;
  max?: number;
  min_percentage?: number;
  max_percentage?: number;
  gradePoint?: number;
  grade_point?: number;
}

export interface GradingScaleRecord {
  id: string;
  institution_id: string;
  scale_name: string;
  is_default?: boolean;
  pass_percentage?: number;
  grades: GradingScaleBand[];
}

export interface ExamPaperRecord {
  id: string;
  institution_id: string;
  exam_id: string;
  class_grade: string;
  section: string;
  subject: string;
  paper_code?: string | null;
  exam_date?: string;
  start_time?: string;
  end_time?: string;
  duration_minutes?: number;
  max_marks: number;
  passing_marks: number;
  exam_mode?: string;
  room_number?: string | null;
  status?: string;
}

export interface ExamMarkRecord {
  id?: string;
  institution_id: string;
  exam_id: string;
  student_id: string;
  student_code: string;
  student_name: string;
  class_grade: string;
  section: string;
  roll_number?: string | null;
  subject: string;
  marks_obtained: number | null;
  max_marks: number;
  passing_marks: number;
  is_absent: boolean;
  is_exempt?: boolean;
  percentage: number | null;
  grade: string | null;
  grade_point?: number;
  is_pass: boolean;
  evaluator_name?: string | null;
  remarks?: string | null;
  status: 'draft' | 'published';
  updated_at?: string;
}

export interface ClassSubjectInfo {
  subject: string;
  paperCode?: string | null;
  maxMarks: number;
  passingMarks: number;
  examDate?: string;
  source: 'paper' | 'exam' | 'timetable';
}

export interface HomeroomStudentRecord {
  id: string;
  institution_id: string;
  student_code: string;
  full_name: string;
  class_grade: string;
  section: string;
  roll_number?: string | null;
}

export interface StudentSubjectExamBreakdown {
  subject: string;
  paperCode?: string | null;
  marksObtained: number;
  maxMarks: number;
  passingMarks: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  isAbsent: boolean;
  isPass: boolean;
  remarks?: string | null;
  evaluatorName?: string | null;
}

export interface StudentExamReportCard {
  examId: string;
  termTitle: string;
  academicYear: string;
  termLabel: string;
  examType: string;
  publishedDate: string;
  totalMarksObtained: number;
  maxTotalMarks: number;
  overallPercentage: number;
  overallGrade: string;
  classRank: number | null;
  totalClassStudents: number;
  attendancePercent: number | null;
  subjectsCount: number;
  allPassed: boolean;
  remarks: string;
  subjects: StudentSubjectExamBreakdown[];
}

export type StudentExamLifecycleStage =
  | 'UPCOMING'
  | 'ONGOING'
  | 'RESULT_IN_PROGRESS'
  | 'RESULT_PUBLISHED';

export interface StudentExamLifecycleItem {
  exam: ExamRecord;
  stage: StudentExamLifecycleStage;
  papers: ExamPaperRecord[];
  subjects: ExamSubjectDefinition[];
  report: StudentExamReportCard | null;
  attendancePercent: number | null;
}

export interface StudentExaminationBundle {
  reports: StudentExamReportCard[];
  upcomingPapers: ExamPaperRecord[];
  exams: StudentExamLifecycleItem[];
  attendancePercent: number | null;
}

export interface CanonicalClassRecord {
  id: string;
  institution_id: string;
  class_grade: string;
  section: string;
  class_label?: string | null;
  homeroom_teacher_id?: string | null;
  homeroom_teacher_name?: string | null;
  room_number?: string | null;
  academic_year?: string | null;
}

export interface TimetableMasterRow {
  id: string;
  institution_id: string;
  class_id?: string | null;
  academic_year?: string;
  status?: string;
  class_name: string;
  grade: string;
  section: string;
  room_number: string;
  day_of_week: string;
  period_number: number;
  time_slot: string;
  start_time: string;
  end_time: string;
  subject: string;
  teacher_id?: string | null;
  teacher_name: string;
  is_break?: boolean;
}

export interface PeriodSlotRecord {
  id: string;
  institution_id: string;
  slot_order: number;
  label: string;
  start_time: string;
  end_time: string;
  is_break?: boolean;
  break_name?: string | null;
}

export interface SalarySlipDbRecord {
  id: string;
  institution_id: string;
  staff_id: string;
  billing_month: string;
  billing_year: number | string;
  basic_pay: number;
  hra: number;
  special_allowance: number;
  pf_deduction: number;
  tax_deduction: number;
  other_deductions: number;
  net_salary: number;
  payment_status?: string;
  transaction_ref?: string | null;
  disbursed_at?: string | null;
}

export interface ExamDutyRecord {
  id: string;
  institution_id: string;
  exam_id: string;
  paper_id?: string | null;
  staff_id: string;
  staff_name: string;
  role?: string;
  room_number?: string | null;
  exam_date: string;
  start_time: string;
  end_time: string;
  status?: string;
}

export interface ClassEnrollmentRecord {
  id: string;
  institution_id: string;
  class_id: string;
  student_id: string;
  academic_year?: string;
  roll_number?: string | null;
  status: 'INVITED' | 'ACTIVE' | 'ARCHIVED' | 'DECLINED';
  invited_at?: string;
  accepted_at?: string | null;
  fee_amount_paid?: number;
  fee_amount_due?: number;
  fee_status?: string;
  attendance_percentage?: number;
  class_grade?: string;
  section?: string;
  class_label?: string;
}

export interface ClassInvitationRecord {
  id: string;
  institution_id: string;
  class_id: string;
  invitee_type: 'STUDENT' | 'TEACHER';
  invitee_id: string;
  invitee_name?: string | null;
  invitee_email?: string | null;
  role: 'STUDENT' | 'HOMEROOM' | 'SUBJECT_TEACHER';
  subjects?: string[];
  roll_number?: string | null;
  invite_code?: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  message?: string | null;
  created_at?: string;
  class_grade?: string;
  section?: string;
  class_label?: string;
  academic_year?: string;
}

export interface ExamSeatingRecord {
  id: string;
  institution_id: string;
  exam_id: string;
  paper_id?: string | null;
  room_id?: string | null;
  room_number: string;
  student_id: string;
  student_name: string;
  roll_number?: string | null;
  class_grade: string;
  section: string;
  desk_number: number;
  seat_label?: string | null;
  row_number?: number | null;
  col_number?: number | null;
  exam_date?: string | null;
}

export interface PendingEvaluationItem {
  submission_id: string;
  assignment_id: string;
  assignment_title: string;
  subject: string;
  class_target: string;
  student_name: string;
  student_code: string;
  submitted_at: string;
  max_marks: number;
}

export interface CanonicalSubjectRecord {
  id: string;
  institution_id: string;
  name: string;
  code: string;
  category?: string;
  default_max_marks?: number;
  default_passing_marks?: number;
  is_elective?: boolean;
}

export interface StaffSubjectMappingRecord {
  id: string;
  institution_id: string;
  staff_id: string;
  subject_id: string;
  subject_name?: string;
  subject_code?: string;
  category?: string;
  is_primary?: boolean;
  max_periods_per_week?: number;
}

export interface ClassSubjectMappingRecord {
  id: string;
  institution_id: string;
  class_id: string;
  subject_id: string;
  subject_name: string;
  subject_code?: string;
  category?: string;
  class_grade?: string;
  section?: string;
  class_label?: string;
  teacher_id?: string | null;
  teacher_name?: string | null;
  max_marks?: number;
  passing_marks?: number;
  periods_per_week?: number;
  is_elective?: boolean;
}

export interface StudentElectiveRecord {
  id: string;
  institution_id: string;
  class_id: string;
  student_id: string;
  subject_id: string;
  academic_year?: string;
  status?: string;
}

export interface LessonLogRecord {
  id: string;
  institution_id: string;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  teacher_name?: string | null;
  subject_name?: string | null;
  resolved_subject_name?: string | null;
  lesson_date: string;
  period_number?: number | null;
  chapter_title: string;
  topic_covered?: string | null;
  completion_pct: number;
  academic_year?: string;
  created_at?: string;
}

export interface MobileCalendarEvent {
  id: string;
  event_date: string; // YYYY-MM-DD
  title: string;
  description?: string | null;
  event_type: 'school' | 'exam' | 'holiday' | 'meeting' | 'class' | string;
  target_audience: 'all' | 'students' | 'teachers' | string;
  class_id?: string | null;
}

export interface StudentCompleteBundle {
  student: Record<string, any> | null;
  institution: Record<string, any> | null;
  homeroom: CanonicalClassRecord | null;
  enrollments?: ClassEnrollmentRecord[];
  pending_invitations?: ClassInvitationRecord[];
  period_slots: PeriodSlotRecord[];
  timetable: TimetableMasterRow[];
  attendance: AttendanceSummary;
  fees: {
    structure: FeeStructureRecord | null;
    amount_paid: number;
    amount_due: number;
    fee_status: 'paid' | 'partial' | 'due' | 'unpaid';
    receipts: FeeReceiptRecord[];
  };
  assignments: any[];
  submissions: any[];
  study_materials?: any[];
  examinations: {
    exams: ExamRecord[];
    papers: ExamPaperRecord[];
    seating: ExamSeatingRecord[];
    published_marks: ExamMarkRecord[];
  };
  grading_scales?: GradingScaleRecord[];
  class_subjects?: ClassSubjectMappingRecord[];
  student_electives?: StudentElectiveRecord[];
  lesson_logs?: LessonLogRecord[];
  leaves: LeaveApplicationRecord[];
  notices: NoticeRecord[];
  calendar_events?: MobileCalendarEvent[];
}

export interface FacultyAssignedClassSummary {
  class_id?: string | null;
  class_grade: string;
  section: string;
  class_label: string;
  room_number?: string | null;
  is_homeroom: boolean;
  subjects: string[];
}

export interface FacultyCompleteBundle {
  teacher: Record<string, any> | null;
  institution: Record<string, any> | null;
  homeroom: (CanonicalClassRecord & { students: HomeroomStudentRecord[] }) | null;
  pending_invitations?: ClassInvitationRecord[];
  assigned_classes: FacultyAssignedClassSummary[];
  roster_students: HomeroomStudentRecord[];
  period_slots: PeriodSlotRecord[];
  timetable: TimetableMasterRow[];
  payslips: SalarySlipDbRecord[];
  exam_duties: ExamDutyRecord[];
  assignments: any[];
  grading_scales?: GradingScaleRecord[];
  subjects_catalog?: CanonicalSubjectRecord[];
  staff_subjects?: StaffSubjectMappingRecord[];
  class_subjects?: ClassSubjectMappingRecord[];
  lesson_logs?: LessonLogRecord[];
  leaves: LeaveApplicationRecord[];
  homeroom_pending_leaves: LeaveApplicationRecord[];
  notices: NoticeRecord[];
  calendar_events?: MobileCalendarEvent[];
}

/**
 * Parse a homeroom or class string such as "Class 10-A", "Class 10 - Section A", "10 A", "Class 10"
 * into normalized { classGrade, section } matching `institutional_students` & `institutional_exam_papers`.
 */
export function parseClassGradeSection(raw?: string | null): {
  classGrade: string;
  section: string;
} {
  const cleaned = (raw || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'not assigned') {
    return { classGrade: '', section: '' };
  }

  // e.g. "Class 10 - Section A" or "Class 10-A" or "Class 10 - A"
  const hyphenMatch = cleaned.match(/^(.+?)\s*-\s*(?:section\s*)?([A-Za-z0-9]+)$/i);
  if (hyphenMatch) {
    return {
      classGrade: hyphenMatch[1].trim(),
      section: hyphenMatch[2].trim().toUpperCase(),
    };
  }

  // e.g. "Class 10 Section A" or "Class 10 A"
  const spaceMatch = cleaned.match(/^(.+?)\s+(?:section\s+)?([A-Za-z])$/i);
  if (spaceMatch) {
    return {
      classGrade: spaceMatch[1].trim(),
      section: spaceMatch[2].trim().toUpperCase(),
    };
  }

  return { classGrade: cleaned, section: '' };
}

export function resolveExamGradingScale(
  scales?: GradingScaleRecord[] | null,
  scaleName?: string | null
): GradingScaleRecord | null {
  if (!scales || scales.length === 0) return null;
  const target = (scaleName || '').trim().toLowerCase();
  if (target) {
    const exact = scales.find((s) => (s.scale_name || '').trim().toLowerCase() === target);
    if (exact) return exact;
  }
  return scales.find((s) => Boolean(s.is_default)) ?? scales[0] ?? null;
}

export function computeGradeFromPercentage(
  pct: number,
  scale?: GradingScaleRecord | null
): {
  grade: string;
  gradePoint: number;
} {
  const bands = Array.isArray(scale?.grades) ? scale.grades : [];
  if (bands.length > 0) {
    const sorted = [...bands]
      .map((b) => ({
        grade: (b.grade || b.label || '').trim(),
        min: Number(b.min_percentage ?? b.min ?? 0),
        max: b.max_percentage ?? b.max,
        gp: Number(b.grade_point ?? b.gradePoint ?? 0),
      }))
      .filter((b) => Boolean(b.grade))
      .sort((a, b) => b.min - a.min);

    for (const band of sorted) {
      const withinUpper =
        band.max === undefined || band.max === null || pct <= Number(band.max);
      if (pct >= band.min && withinUpper) {
        return { grade: band.grade, gradePoint: band.gp };
      }
    }
    const lowest = sorted[sorted.length - 1];
    if (lowest && pct < lowest.min) {
      return { grade: 'F', gradePoint: 0 };
    }
  }

  if (pct >= 91) return { grade: 'A+', gradePoint: 10 };
  if (pct >= 81) return { grade: 'A', gradePoint: 9 };
  if (pct >= 71) return { grade: 'B+', gradePoint: 8 };
  if (pct >= 61) return { grade: 'B', gradePoint: 7 };
  if (pct >= 51) return { grade: 'C+', gradePoint: 6 };
  if (pct >= 41) return { grade: 'C', gradePoint: 5 };
  if (pct >= 33) return { grade: 'D', gradePoint: 4 };
  return { grade: 'F', gradePoint: 0 };
}

/**
 * Generic PostgREST fetch helper against Supabase database.
 */
async function supabaseFetch<T>(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  if ((!SUPABASE_URL || !SUPABASE_ANON_KEY) && !process.env.JEST_WORKER_ID) {
    throw new Error('Supabase configuration is missing in this build.');
  }

  let proactivelyRefreshed = false;
  if ((!supabaseClaimToken || isClaimTokenExpiredOrStale(supabaseClaimToken)) && supabaseClaimRefresher) {
    proactivelyRefreshed = Boolean(await refreshClaimOnce());
  }

  const execute = async (): Promise<Response> => {
    const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
    const headers: Record<string, string> = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(supabaseClaimToken ? { 'x-alpha-claim': supabaseClaimToken } : {}),
      ...options.headers,
    };

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      return await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Request timed out. Please check your internet connection.');
      }
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };

  let res = await execute();
  if ((res.status === 401 || res.status === 403) && supabaseClaimRefresher && !proactivelyRefreshed) {
    const fresh = await refreshClaimOnce();
    if (fresh) {
      res = await execute();
    }
  }

  if (!res.ok) {
    const errorText = await res.text().catch(() => 'Network response was not ok');
    console.warn(`Supabase query failed [${res.status}]:`, errorText);
    throw new Error(formatSupabaseError(res.status, errorText));
  }

  const rawText = await res.text();
  if (!rawText) {
    return undefined as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error('Received an unexpected response from the server. Please try again.');
  }
}

export const supabaseDataService = {
  /**
   * Fetch student fee breakdown, current balance, and past receipts scoped to institution & student.
   */
  async getStudentFeeOverview(
    studentCode: string,
    classGrade = '',
    institutionId?: string,
    studentId?: string
  ): Promise<StudentFeeOverview> {
    if (!studentCode && !studentId) {
      return {
        student_code: '',
        student_name: 'Student',
        class_grade: classGrade,
        fee_status: 'due',
        total_annual_fee: 0,
        amount_paid: 0,
        amount_due: 0,
        structure: null,
        receipts: [],
      };
    }

    // 1. Fetch student record scoped by studentId or (institutionId, studentCode)
    const studentFilters: string[] = ['deleted_at=is.null'];
    if (studentId) {
      studentFilters.push(`id=eq.${encodeURIComponent(studentId)}`);
    } else {
      studentFilters.push(`student_code=eq.${encodeURIComponent(studentCode)}`);
    }
    if (institutionId) {
      studentFilters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }

    const studentUrl = `institutional_students?${studentFilters.join('&')}&select=id,institution_id,class_id,student_code,full_name,student_email,parent_phone,emergency_contact,class_grade,section,fee_status,fee_amount_paid,fee_amount_due,fee_history&limit=1`;

    let students: {
      id: string;
      institution_id?: string;
      class_id?: string | null;
      student_code: string;
      full_name: string;
      student_email?: string;
      parent_phone?: string;
      emergency_contact?: string;
      class_grade: string;
      section?: string;
      fee_status: 'paid' | 'due' | 'partial' | 'unpaid';
      fee_amount_paid: number;
      fee_amount_due: number;
      fee_history?: Array<Record<string, any>>;
    }[];
    let structures: (FeeStructureRecord & { class_id?: string | null })[];
    let receipts: FeeReceiptRecord[];

    if (institutionId) {
      // Institution ID is known upfront — run student, fee structure, and receipts in parallel
      const structureFilters = [
        'order=total_annual_fee.desc',
        'limit=50',
        `institution_id=eq.${encodeURIComponent(institutionId)}`,
      ];
      const receiptFilters: string[] = [
        'order=payment_date.desc',
        `institution_id=eq.${encodeURIComponent(institutionId)}`,
        studentId && studentCode
          ? `or=(student_id.eq.${encodeURIComponent(studentId)},student_code.eq.${encodeURIComponent(studentCode)})`
          : studentId
            ? `student_id=eq.${encodeURIComponent(studentId)}`
            : `student_code=eq.${encodeURIComponent(studentCode)}`,
      ];
      [students, structures, receipts] = await Promise.all([
        supabaseFetch<typeof students>(studentUrl),
        supabaseFetch<FeeStructureRecord[]>(
          `institutional_fee_structures?${structureFilters.join('&')}`
        ),
        supabaseFetch<FeeReceiptRecord[]>(
          `institutional_fee_receipts?${receiptFilters.join('&')}`
        ),
      ]);
    } else {
      students = await supabaseFetch<typeof students>(studentUrl);
      const effInstId = students[0]?.institution_id;
      const structureFilters = ['order=total_annual_fee.desc', 'limit=50'];
      if (effInstId) {
        structureFilters.push(`institution_id=eq.${encodeURIComponent(effInstId)}`);
      }
      const receiptFilters: string[] = ['order=payment_date.desc'];
      if (effInstId) {
        receiptFilters.push(`institution_id=eq.${encodeURIComponent(effInstId)}`);
      }
      if (students[0]?.id && (students[0]?.student_code || studentCode)) {
        const sc = students[0]?.student_code || studentCode;
        receiptFilters.push(
          `or=(student_id.eq.${encodeURIComponent(students[0].id)},student_code.eq.${encodeURIComponent(sc)})`
        );
      } else if (students[0]?.id) {
        receiptFilters.push(`student_id=eq.${encodeURIComponent(students[0].id)}`);
      } else {
        receiptFilters.push(`student_code=eq.${encodeURIComponent(studentCode)}`);
      }
      [structures, receipts] = await Promise.all([
        supabaseFetch<FeeStructureRecord[]>(
          `institutional_fee_structures?${structureFilters.join('&')}`
        ),
        supabaseFetch<FeeReceiptRecord[]>(
          `institutional_fee_receipts?${receiptFilters.join('&')}`
        ),
      ]);
    }

    const student = students[0];
    const grade = student?.class_grade || classGrade;
    const effectiveInstitutionId = institutionId || student?.institution_id;
    const normalizedGrade = canonicalizeClassGrade(grade).toLowerCase();
    const structure =
      (student?.class_id
        ? structures.find((s) => s.class_id && s.class_id === student.class_id)
        : null) ||
      structures.find(
        (s) =>
          normalizedGrade &&
          canonicalizeClassGrade(s.class_grade).toLowerCase() === normalizedGrade
      ) ||
      null;

    const seenKeys = new Set<string>();
    const mergedReceipts: FeeReceiptRecord[] = [];
    for (const r of receipts || []) {
      const k = r.receipt_number || r.transaction_id || r.id;
      if (k) seenKeys.add(String(k));
      mergedReceipts.push(r);
    }
    if (Array.isArray(student?.fee_history)) {
      for (const h of student.fee_history) {
        if (!h || typeof h !== 'object') continue;
        const rNum = String(h.receipt_number || h.id || '').trim();
        const txId = String(h.transaction_id || '').trim();
        if ((rNum && seenKeys.has(rNum)) || (txId && seenKeys.has(txId))) continue;
        const amt = Number(h.amount_paid ?? h.amount ?? 0);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        if (rNum) seenKeys.add(rNum);
        mergedReceipts.push({
          id: String(h.id || rNum || `hist-${mergedReceipts.length}`),
          institution_id: effectiveInstitutionId || '',
          student_id: student?.id || studentId || '',
          student_code: student?.student_code || studentCode,
          receipt_number: rNum || `RCP-${mergedReceipts.length + 1}`,
          title: String(h.title || 'Institutional Fee Payment'),
          term: h.term ? String(h.term) : '',
          payment_date: String(h.date || h.created_at || '').split('T')[0] || '',
          payment_mode: String(h.payment_mode || 'Institutional Counter'),
          transaction_id: txId || undefined,
          amount_paid: amt,
          payment_status: (String(h.status || 'PAID').toUpperCase() === 'PENDING'
            ? 'PENDING'
            : String(h.status || 'PAID').toUpperCase() === 'FAILED'
              ? 'FAILED'
              : 'PAID') as 'PAID' | 'PENDING' | 'FAILED',
          breakdown:
            h.breakdown && typeof h.breakdown === 'object'
              ? (h.breakdown as Record<string, number>)
              : {},
        });
      }
    }

    const receiptsPaidTotal = mergedReceipts
      .filter((r) => String(r.payment_status || 'PAID').toUpperCase() === 'PAID')
      .reduce((acc, r) => acc + Number(r.amount_paid || 0), 0);
    const dbAmountPaid = Number(student?.fee_amount_paid ?? 0);
    const dbAmountDue =
      student?.fee_amount_due !== undefined && student?.fee_amount_due !== null
        ? Number(student.fee_amount_due)
        : null;
    const amountPaid = Math.max(dbAmountPaid, receiptsPaidTotal);
    const baseTotalAnnual = Math.max(
      structure?.total_annual_fee ?? 0,
      dbAmountDue !== null ? dbAmountPaid + dbAmountDue : 0,
      amountPaid
    );
    const amountDue =
      receiptsPaidTotal > dbAmountPaid
        ? Math.max(0, baseTotalAnnual - amountPaid)
        : dbAmountDue !== null
          ? dbAmountDue
          : Math.max(0, baseTotalAnnual - amountPaid);
    const totalAnnual = Math.max(baseTotalAnnual, amountPaid + amountDue);

    const rawStatus = String(student?.fee_status || '').toLowerCase();
    const hasRecordedPayment = amountPaid > 0 || mergedReceipts.length > 0;
    const resolvedFeeStatus: 'paid' | 'due' | 'partial' | 'unpaid' =
      amountDue <= 0 && amountPaid > 0
        ? 'paid'
        : amountPaid > 0 && amountDue > 0
          ? 'partial'
          : amountDue > 0
            ? rawStatus === 'partial' || hasRecordedPayment
              ? 'partial'
              : 'due'
            : 'unpaid';

    return {
      student_id: student?.id,
      institution_id: effectiveInstitutionId,
      student_code: student?.student_code || studentCode,
      student_name: student?.full_name || 'Student',
      student_email: student?.student_email,
      student_phone: student?.parent_phone || student?.emergency_contact,
      class_grade: grade,
      section: student?.section,
      fee_status: resolvedFeeStatus,
      total_annual_fee: totalAnnual,
      amount_paid: amountPaid,
      amount_due: amountDue,
      structure,
      receipts: mergedReceipts,
    };
  },

  /**
   * Fetch leave applications strictly for an authenticated student within an institution.
   */
  async getStudentLeaves(
    studentCode: string,
    institutionId?: string,
    studentId?: string
  ): Promise<LeaveApplicationRecord[]> {
    const filters: string[] = [
      'applicant_type=eq.STUDENT',
      'select=id,institution_id,applicant_id,applicant_type,applicant_code,applicant_name,leave_type,start_date,end_date,days_count,reason,status,reviewed_by,remarks,applied_at',
      'order=start_date.desc',
      'limit=100',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    if (studentId) {
      filters.push(`applicant_id=eq.${encodeURIComponent(studentId)}`);
    } else {
      filters.push(`applicant_code=eq.${encodeURIComponent(studentCode)}`);
    }
    return await supabaseFetch<LeaveApplicationRecord[]>(
      `institutional_leave_applications?${filters.join('&')}`
    );
  },

  /**
   * Submit a new leave application to Supabase with institution_id & applicant_id.
   */
  async applyStudentLeave(payload: {
    institution_id?: string;
    applicant_id?: string;
    applicant_code: string;
    applicant_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    days_count: number;
    reason: string;
  }): Promise<LeaveApplicationRecord> {
    const records = await supabaseFetch<LeaveApplicationRecord[]>(
      'institutional_leave_applications',
      {
        method: 'POST',
        body: {
          institution_id: payload.institution_id ?? null,
          applicant_id: payload.applicant_id ?? null,
          applicant_type: 'STUDENT',
          applicant_code: payload.applicant_code,
          applicant_name: payload.applicant_name,
          leave_type: payload.leave_type,
          start_date: payload.start_date,
          end_date: payload.end_date,
          days_count: payload.days_count,
          reason: payload.reason,
          status: 'PENDING',
        },
      }
    );
    return records[0];
  },

  /**
   * Fetch leave applications for a staff member from institutional_leave_applications.
   */
  async getTeacherLeaves(
    staffCode: string,
    institutionId?: string,
    staffId?: string
  ): Promise<LeaveApplicationRecord[]> {
    const filters: string[] = [
      'applicant_type=eq.TEACHER',
      'select=id,institution_id,applicant_id,applicant_type,applicant_code,applicant_name,leave_type,start_date,end_date,days_count,reason,status,reviewed_by,remarks,applied_at',
      'order=start_date.desc',
      'limit=100',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    if (staffId) {
      filters.push(`applicant_id=eq.${encodeURIComponent(staffId)}`);
    } else {
      filters.push(`applicant_code=eq.${encodeURIComponent(staffCode)}`);
    }
    return await supabaseFetch<LeaveApplicationRecord[]>(
      `institutional_leave_applications?${filters.join('&')}`
    );
  },

  /**
   * Submit a new teacher leave application directly to Supabase.
   */
  async applyTeacherLeave(payload: {
    institution_id?: string;
    applicant_id?: string;
    applicant_code: string;
    applicant_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    days_count: number;
    reason: string;
  }): Promise<LeaveApplicationRecord> {
    const records = await supabaseFetch<LeaveApplicationRecord[]>(
      'institutional_leave_applications',
      {
        method: 'POST',
        body: {
          institution_id: payload.institution_id ?? null,
          applicant_id: payload.applicant_id ?? null,
          applicant_type: 'TEACHER',
          applicant_code: payload.applicant_code,
          applicant_name: payload.applicant_name,
          leave_type: payload.leave_type,
          start_date: payload.start_date,
          end_date: payload.end_date,
          days_count: payload.days_count,
          reason: payload.reason,
          status: 'PENDING',
        },
      }
    );
    return records[0];
  },

  /**
   * Fetch all student leave applications (pending + approved + rejected history)
   * for a homeroom's student IDs.
   */
  async getHomeroomStudentLeaves(
    institutionId: string,
    studentIds: string[]
  ): Promise<LeaveApplicationRecord[]> {
    const uniqueIds = Array.from(new Set(studentIds.filter(Boolean)));
    if (!institutionId || uniqueIds.length === 0) return [];
    const idList = uniqueIds.map((id) => encodeURIComponent(id)).join(',');
    const rows = await supabaseFetch<LeaveApplicationRecord[]>(
      `institutional_leave_applications?applicant_type=eq.STUDENT&institution_id=eq.${encodeURIComponent(institutionId)}&applicant_id=in.(${idList})&select=id,institution_id,applicant_id,applicant_type,applicant_code,applicant_name,leave_type,start_date,end_date,days_count,reason,status,reviewed_by,remarks,applied_at&order=start_date.desc&limit=200`
    );
    return rows ?? [];
  },

  /**
   * Approve or reject a student leave application by its homeroom teacher.
   */
  async reviewLeaveApplication(params: {
    leaveId: string;
    institutionId?: string;
    status: 'APPROVED' | 'REJECTED';
    reviewedBy: string;
    remarks?: string;
  }): Promise<LeaveApplicationRecord | null> {
    const filters = [`id=eq.${encodeURIComponent(params.leaveId)}`];
    if (params.institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(params.institutionId)}`);
    }
    const rows = await supabaseFetch<LeaveApplicationRecord[]>(
      `institutional_leave_applications?${filters.join('&')}`,
      {
        method: 'PATCH',
        body: {
          status: params.status,
          reviewed_by: params.reviewedBy,
          remarks: params.remarks?.trim() || null,
        },
      }
    );
    return rows?.[0] ?? null;
  },

  /**
   * Revoke (delete) a caller's own PENDING leave application.
   * Enforced both client-side and by Postgres RLS (`tenant_delete_own_pending_leaves`).
   */
  async revokeLeaveApplication(params: {
    leaveId: string;
    institutionId?: string;
    applicantId?: string;
  }): Promise<boolean> {
    if (!params.leaveId) return false;
    const filters = [
      `id=eq.${encodeURIComponent(params.leaveId)}`,
      'status=eq.PENDING',
    ];
    if (params.institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(params.institutionId)}`);
    }
    if (params.applicantId) {
      filters.push(`applicant_id=eq.${encodeURIComponent(params.applicantId)}`);
    }
    const deleted = await supabaseFetch<LeaveApplicationRecord[]>(
      `institutional_leave_applications?${filters.join('&')}`,
      { method: 'DELETE' }
    );
    return Array.isArray(deleted) && deleted.length > 0;
  },

  /**
   * Save homeroom daily attendance marked by faculty into Supabase.
   * DB triggers atomically resolve student_id and recalculate institutional_students.attendance_percentage.
   */
  async saveHomeroomAttendance(
    entries: {
      institution_id: string;
      student_id?: string;
      student_code: string;
      date: string;
      status: 'PRESENT' | 'ABSENT' | 'LEAVE';
      remarks?: string;
    }[]
  ): Promise<void> {
    const valid = entries.filter((e) => Boolean(e.institution_id && e.student_code));
    if (valid.length === 0) {
      throw new Error('Missing institution_id or student_code for attendance entries.');
    }

    await supabaseFetch(
      'institutional_attendance_records?on_conflict=institution_id,student_code,date',
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: valid.map((entry) => ({
          institution_id: entry.institution_id,
          student_id: entry.student_id ?? null,
          student_code: entry.student_code,
          date: entry.date,
          status: entry.status,
          session: 'FULL_DAY',
          remarks: entry.remarks || '',
        })),
      }
    );
  },

  /**
   * Fetch all attendance records for a homeroom roster within a single calendar month (YYYY-MM-01..YYYY-MM-31).
   */
  async getHomeroomMonthlyAttendance(params: {
    institutionId: string;
    studentCodes: string[];
    monthStart: string;
    monthEnd: string;
  }): Promise<
    Array<{
      student_code: string;
      student_id?: string | null;
      date: string;
      status: string;
    }>
  > {
    const uniqueCodes = Array.from(new Set(params.studentCodes.filter(Boolean)));
    if (!params.institutionId || uniqueCodes.length === 0) return [];
    const encodedCodes = uniqueCodes
      .map((code) => `"${encodeURIComponent(code)}"`)
      .join(',');
    const rows = await supabaseFetch<
      Array<{
        student_code: string;
        student_id?: string | null;
        date: string;
        status: string;
      }>
    >(
      `institutional_attendance_records?institution_id=eq.${encodeURIComponent(
        params.institutionId
      )}&student_code=in.(${encodedCodes})&date=gte.${encodeURIComponent(
        params.monthStart
      )}&date=lte.${encodeURIComponent(
        params.monthEnd
      )}&select=student_code,student_id,date,status&limit=5000`
    );
    return rows ?? [];
  },

  /**
   * Fetch active institutional assignments scoped by institution & class target.
   */
  async getAssignments(classTarget?: string, institutionId?: string): Promise<any[]> {
    const filters: string[] = [
      'select=id,institution_id,teacher_id,title,description,class_target,class_grade,section,subject,subject_id,assignment_type,due_date,max_marks,time_limit_minutes,total_students,total_submissions,evaluated_count,status,teacher_name,questions,created_at,updated_at',
      'order=created_at.desc',
      'limit=100',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    if (classTarget && classTarget !== 'All Classes') {
      filters.push(`class_target=eq.${encodeURIComponent(classTarget)}`);
    }
    return await supabaseFetch<any[]>(`institutional_assignments?${filters.join('&')}`);
  },

  /**
   * Publish new assignment or Groq AI quiz to Supabase with institution_id & teacher_id.
   */
  async createAssignment(assignment: {
    id?: string;
    institution_id?: string;
    teacher_id?: string;
    title: string;
    description: string;
    class_target: string;
    class_grade?: string;
    section?: string;
    subject: string;
    subject_id?: string | null;
    assignment_type: string;
    due_date: string;
    max_marks: number;
    time_limit_minutes?: number;
    total_students?: number;
    questions?: any[];
    teacher_name?: string;
  }): Promise<any> {
    try {
      const resolvedGrade = canonicalizeClassGrade(
        assignment.class_grade || assignment.class_target.split('-')[0] || ''
      );
      const resolvedSection = String(
        assignment.section || assignment.class_target.split('-')[1] || ''
      )
        .trim()
        .toUpperCase();
      const bodyPayload: Record<string, any> = {
        institution_id: assignment.institution_id ?? null,
        teacher_id: assignment.teacher_id || null,
        title: assignment.title,
        description: assignment.description,
        class_target: canonicalizeClassTarget(resolvedGrade, resolvedSection, assignment.class_target),
        class_grade: resolvedGrade,
        section: resolvedSection,
        subject: assignment.subject,
        subject_id: assignment.subject_id ?? null,
        assignment_type: assignment.assignment_type,
        due_date: assignment.due_date,
        max_marks: assignment.max_marks,
        time_limit_minutes: assignment.time_limit_minutes || null,
        total_students: assignment.total_students ?? 0,
        total_submissions: 0,
        evaluated_count: 0,
        status: 'active',
        teacher_name: assignment.teacher_name || 'Faculty',
        questions: assignment.questions || [],
        submissions: [],
      };
      if (assignment.id) {
        bodyPayload.id = assignment.id;
      }
      const records = await supabaseFetch<any[]>('institutional_assignments', {
        method: 'POST',
        body: bodyPayload,
      });
      return records[0];
    } catch (err) {
      console.warn('Error publishing assignment to Supabase:', err);
      return null;
    }
  },

  /**
   * Extend assignment due date in Supabase.
   */
  async extendAssignmentDueDate(
    assignmentId: string,
    newDueDate: string,
    institutionId?: string
  ): Promise<boolean> {
    try {
      const filters = [`id=eq.${encodeURIComponent(assignmentId)}`];
      if (institutionId) {
        filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
      }
      await supabaseFetch(
        `institutional_assignments?${filters.join('&')}`,
        {
          method: 'PATCH',
          body: { due_date: newDueDate, updated_at: new Date().toISOString() },
        }
      );
      return true;
    } catch (err) {
      console.warn('Error extending assignment due date:', err);
      return false;
    }
  },

  async getAssignmentSubmissionCounts(
    assignmentId: string,
    institutionId?: string
  ): Promise<{ totalSubmissions: number; evaluatedCount: number }> {
    const filters = [
      'select=status',
      `assignment_id=eq.${encodeURIComponent(assignmentId)}`,
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    const rows = await supabaseFetch<Array<{ status: string }>>(
      `institutional_assignment_submissions?${filters.join('&')}`
    );
    const evaluatedCount = rows.filter(
      (s) => String(s.status || '').toUpperCase() === 'EVALUATED'
    ).length;
    return { totalSubmissions: rows.length, evaluatedCount };
  },

  /**
   * Finalizes evaluated count and marks assignment gradebook status as GRADED in Supabase.
   */
  async syncAssignmentGradebook(
    assignmentId: string,
    institutionId?: string
  ): Promise<{ evaluatedCount: number }> {
    const { totalSubmissions, evaluatedCount } = await this.getAssignmentSubmissionCounts(
      assignmentId,
      institutionId
    );
    const filters = [`id=eq.${encodeURIComponent(assignmentId)}`];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    await supabaseFetch(
      `institutional_assignments?${filters.join('&')}`,
      {
        method: 'PATCH',
        body: {
          evaluated_count: evaluatedCount,
          total_submissions: totalSubmissions,
          status: evaluatedCount > 0 ? 'graded' : 'active',
          updated_at: new Date().toISOString(),
        },
      }
    );
    return { evaluatedCount };
  },

  /**
   * Fetch student submissions from Supabase.
   */
  async getAssignmentSubmissions(
    assignmentId?: string,
    institutionId?: string
  ): Promise<any[]> {
    const filters = [
      'select=id,assignment_id,institution_id,student_id,student_name,student_code,roll_number,class_grade,section,submitted_at,status,submission_type,written_answer,attached_file_name,attached_file_size,attached_file_url,selected_answers,obtained_marks,max_marks,feedback,graded_by,graded_at',
      'order=submitted_at.desc',
      'limit=200',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    if (assignmentId) {
      filters.push(`assignment_id=eq.${encodeURIComponent(assignmentId)}`);
    }
    return await supabaseFetch<any[]>(`institutional_assignment_submissions?${filters.join('&')}`);
  },

  /**
   * Persist or update a student's assignment/test submission in Supabase.
   */
  async upsertAssignmentSubmission(payload: {
    institution_id?: string;
    assignment_id: string;
    student_id: string;
    student_name: string;
    student_code: string;
    roll_number?: string;
    class_grade?: string;
    section?: string;
    status: string;
    submission_type: string;
    written_answer?: string;
    attached_file_name?: string;
    attached_file_size?: string;
    attached_file_url?: string;
    selected_answers?: Record<string, number>;
    obtained_marks?: number;
    max_marks: number;
    feedback?: string;
    graded_by?: string;
    graded_at?: string;
  }): Promise<any> {
    try {
      const bodyPayload: Record<string, any> = {
        assignment_id: payload.assignment_id,
        student_id: payload.student_id,
        student_name: payload.student_name,
        student_code: payload.student_code,
        roll_number: payload.roll_number || '',
        class_grade: payload.class_grade || '',
        section: payload.section || '',
        status: payload.status,
        submission_type: payload.submission_type,
        written_answer: payload.written_answer || null,
        attached_file_name: payload.attached_file_name || null,
        attached_file_size: payload.attached_file_size || null,
        attached_file_url: payload.attached_file_url || null,
        selected_answers: payload.selected_answers || {},
        obtained_marks: payload.obtained_marks ?? null,
        max_marks: payload.max_marks,
        feedback: payload.feedback || null,
        graded_by: payload.graded_by || null,
        graded_at: payload.graded_at || null,
      };
      if (payload.institution_id) {
        bodyPayload.institution_id = payload.institution_id;
      }

      const rows = await supabaseFetch<any[]>(
        'institutional_assignment_submissions?on_conflict=assignment_id,student_id',
        {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: bodyPayload,
        }
      );

      // Refresh aggregate counts on institutional_assignments
      const { totalSubmissions, evaluatedCount } = await this.getAssignmentSubmissionCounts(
        payload.assignment_id,
        payload.institution_id
      );
      if (totalSubmissions > 0) {
        const asgFilters = [`id=eq.${encodeURIComponent(payload.assignment_id)}`];
        if (payload.institution_id) {
          asgFilters.push(`institution_id=eq.${encodeURIComponent(payload.institution_id)}`);
        }
        await supabaseFetch(
          `institutional_assignments?${asgFilters.join('&')}`,
          {
            method: 'PATCH',
            body: {
              total_submissions: totalSubmissions,
              evaluated_count: evaluatedCount,
            },
          }
        ).catch(() => { });
      }

      return rows[0];
    } catch (err) {
      console.warn('Error saving submission to Supabase:', err);
      return null;
    }
  },

  /**
   * Grade or update marks/feedback for a submission in Supabase.
   */
  async gradeSubmissionInDb(payload: {
    submissionId: string;
    assignmentId?: string;
    institutionId?: string;
    obtainedMarks: number;
    feedback: string;
    gradedBy: string;
  }): Promise<any> {
    try {
      const subFilters = [`id=eq.${encodeURIComponent(payload.submissionId)}`];
      if (payload.institutionId) {
        subFilters.push(`institution_id=eq.${encodeURIComponent(payload.institutionId)}`);
      }
      const rows = await supabaseFetch<any[]>(
        `institutional_assignment_submissions?${subFilters.join('&')}`,
        {
          method: 'PATCH',
          body: {
            obtained_marks: payload.obtainedMarks,
            feedback: payload.feedback,
            graded_by: payload.gradedBy,
            status: 'EVALUATED',
            graded_at: new Date().toISOString(),
          },
        }
      );
      if (payload.assignmentId) {
        const { totalSubmissions, evaluatedCount } = await this.getAssignmentSubmissionCounts(
          payload.assignmentId,
          payload.institutionId
        );
        const asgFilters = [`id=eq.${encodeURIComponent(payload.assignmentId)}`];
        if (payload.institutionId) {
          asgFilters.push(`institution_id=eq.${encodeURIComponent(payload.institutionId)}`);
        }
        await supabaseFetch(
          `institutional_assignments?${asgFilters.join('&')}`,
          {
            method: 'PATCH',
            body: {
              total_submissions: totalSubmissions,
              evaluated_count: evaluatedCount,
            },
          }
        ).catch(() => { });
      }
      return rows[0];
    } catch (err) {
      console.warn('Error grading submission in Supabase:', err);
      throw err;
    }
  },

  /**
   * Fetch teacher staff record from Supabase for homeroom / duty resolution.
   */
  async getTeacherStaffRecord(params: {
    staffId?: string;
    institutionId?: string;
    staffCode?: string;
  }): Promise<{
    id: string;
    institution_id: string;
    staff_code: string;
    full_name: string;
    academic_duties?: {
      homeroomClass?: string;
      subjectsTaught?: string[];
      classes_taught?: string[];
    };
  } | null> {
    const filters: string[] = [];
    if (params.staffId) {
      filters.push(`id=eq.${encodeURIComponent(params.staffId)}`);
    } else if (params.staffCode) {
      filters.push(`staff_code=eq.${encodeURIComponent(params.staffCode)}`);
    }
    if (params.institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(params.institutionId)}`);
    }
    if (filters.length === 0) return null;

    const rows = await supabaseFetch<
      Array<{
        id: string;
        institution_id: string;
        staff_code: string;
        full_name: string;
        academic_duties?: {
          homeroomClass?: string;
          subjectsTaught?: string[];
          classes_taught?: string[];
        };
      }>
    >(
      `institutional_staff?${filters.join('&')}&select=id,institution_id,staff_code,full_name,academic_duties&limit=1`
    );
    return rows?.[0] ?? null;
  },

  /**
   * Fetch all grading scales configured for the institution.
   */
  async getGradingScales(institutionId?: string): Promise<GradingScaleRecord[]> {
    if (!institutionId) return [];
    try {
      return await supabaseFetch<GradingScaleRecord[]>(
        `institutional_grading_scales?institution_id=eq.${encodeURIComponent(institutionId)}&order=is_default.desc,scale_name.asc`
      );
    } catch (err) {
      console.warn('Error fetching grading scales:', err);
      return [];
    }
  },

  /**
   * Fetch all examinations configured for the institution.
   */
  async getExaminations(institutionId?: string): Promise<ExamRecord[]> {
    const filter = institutionId
      ? `institution_id=eq.${encodeURIComponent(institutionId)}&`
      : '';
    return supabaseFetch<ExamRecord[]>(
      `institutional_examinations?${filter}order=start_date.desc.nullslast,created_at.desc&limit=50`
    );
  },

  /**
   * Resolve all available subjects for a particular homeroom class & section
   * by combining institutional_exam_papers, exam-level subject definitions, and timetable subjects.
   */
  async getHomeroomClassSubjects(params: {
    institutionId: string;
    examId?: string;
    classGrade: string;
    section: string;
  }): Promise<ClassSubjectInfo[]> {
    const subjectMap = new Map<string, ClassSubjectInfo>();
    const addSubject = (info: ClassSubjectInfo) => {
      const key = info.subject.trim().toLowerCase();
      if (!key) return;
      if (!subjectMap.has(key)) {
        subjectMap.set(key, { ...info, subject: info.subject.trim() });
      }
    };

    const timetablePromise = supabaseFetch<
      Array<{ subject?: string | null; is_break?: boolean }>
    >(
      `institutional_timetable_master?institution_id=eq.${encodeURIComponent(params.institutionId)}&grade=eq.${encodeURIComponent(params.classGrade)}&section=eq.${encodeURIComponent(params.section)}&is_break=eq.false&select=subject`
    );

    const [papers, exams, timetableRows] = await Promise.all([
      params.examId
        ? supabaseFetch<ExamPaperRecord[]>(
          `institutional_exam_papers?institution_id=eq.${encodeURIComponent(params.institutionId)}&exam_id=eq.${encodeURIComponent(params.examId)}&class_grade=eq.${encodeURIComponent(params.classGrade)}&section=eq.${encodeURIComponent(params.section)}&order=exam_date.asc.nullslast,subject.asc`
        )
        : Promise.resolve([] as ExamPaperRecord[]),
      params.examId
        ? supabaseFetch<ExamRecord[]>(
          `institutional_examinations?id=eq.${encodeURIComponent(params.examId)}&institution_id=eq.${encodeURIComponent(params.institutionId)}&limit=1`
        )
        : Promise.resolve([] as ExamRecord[]),
      timetablePromise,
    ]);

    for (const p of papers ?? []) {
      addSubject({
        subject: p.subject,
        paperCode: p.paper_code ?? null,
        maxMarks: Number(p.max_marks) || 100,
        passingMarks: Number(p.passing_marks) || 33,
        examDate: p.exam_date,
        source: 'paper',
      });
    }

    const exam = exams?.[0];
    if (exam?.subjects?.length) {
      const targets = exam.target_grades ?? [];
      const matchesGrade =
        targets.length === 0 ||
        targets.some((g) => g.toLowerCase() === params.classGrade.toLowerCase());
      if (matchesGrade) {
        for (const s of exam.subjects) {
          if (!s?.name) continue;
          addSubject({
            subject: s.name,
            paperCode: s.code ?? null,
            maxMarks: Number(s.max_marks) || 100,
            passingMarks: Number(s.passing_marks) || 33,
            source: 'exam',
          });
        }
      }
    }

    for (const row of timetableRows ?? []) {
      if (row.subject && row.subject.trim()) {
        addSubject({
          subject: row.subject.trim(),
          maxMarks: 100,
          passingMarks: 33,
          source: 'timetable',
        });
      }
    }

    return Array.from(subjectMap.values());
  },

  /**
   * Fetch enrolled students strictly isolated to (institutionId, classGrade, section).
   */
  async getHomeroomStudents(params: {
    institutionId: string;
    classGrade: string;
    section: string;
  }): Promise<HomeroomStudentRecord[]> {
    const rawGrade = params.classGrade.trim();
    const canonGrade = canonicalizeClassGrade(rawGrade);
    const gradeFilter =
      canonGrade && canonGrade !== rawGrade
        ? `or=(class_grade.eq.${encodeURIComponent(canonGrade)},class_grade.eq.${encodeURIComponent(rawGrade)})`
        : `class_grade=eq.${encodeURIComponent(canonGrade || rawGrade)}`;
    const filters = [
      `institution_id=eq.${encodeURIComponent(params.institutionId)}`,
      gradeFilter,
      'deleted_at=is.null',
      'status=eq.active',
    ];
    if (params.section) {
      filters.push(`section=eq.${encodeURIComponent(params.section)}`);
    }
    return supabaseFetch<HomeroomStudentRecord[]>(
      `institutional_students?${filters.join('&')}&select=id,institution_id,student_code,full_name,class_grade,section,roll_number&order=roll_number.asc.nullslast,full_name.asc`
    );
  },

  /**
   * Fetch all exam marks for an examination strictly isolated to (institutionId, examId, classGrade, section).
   */
  async getClassExamMarks(params: {
    institutionId: string;
    examId: string;
    classGrade: string;
    section: string;
    subject?: string;
  }): Promise<ExamMarkRecord[]> {
    const filters = [
      `institution_id=eq.${encodeURIComponent(params.institutionId)}`,
      `exam_id=eq.${encodeURIComponent(params.examId)}`,
      `class_grade=eq.${encodeURIComponent(params.classGrade)}`,
    ];
    if (params.section) {
      filters.push(`section=eq.${encodeURIComponent(params.section)}`);
    }
    if (params.subject) {
      filters.push(`subject=eq.${encodeURIComponent(params.subject)}`);
    }
    return supabaseFetch<ExamMarkRecord[]>(
      `institutional_exam_marks?${filters.join('&')}&select=id,institution_id,exam_id,student_id,student_code,student_name,class_grade,section,subject,marks_obtained,max_marks,is_absent,grade,grade_point,evaluator_name,remarks,status,updated_at&order=subject.asc,student_name.asc&limit=500`
    );
  },

  /**
   * Upsert marks for students using unique constraint (institution_id, exam_id, student_id, subject).
   */
  async upsertExamMarks(entries: ExamMarkRecord[]): Promise<ExamMarkRecord[]> {
    if (!entries.length) return [];

    // Guard against editing locked examinations
    const examId = entries[0].exam_id;
    const institutionId = entries[0].institution_id;
    const examFilters = [`id=eq.${encodeURIComponent(examId)}`];
    if (institutionId) {
      examFilters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    const examRows = await supabaseFetch<Array<{ id: string; is_locked?: boolean }>>(
      `institutional_examinations?${examFilters.join('&')}&select=id,is_locked`
    ).catch(() => []);
    if (examRows[0]?.is_locked) {
      throw new Error('Results are locked by administration for this examination.');
    }

    const now = new Date().toISOString();
    const payload = entries.map((e) => ({
      institution_id: e.institution_id,
      exam_id: e.exam_id,
      student_id: e.student_id,
      student_code: e.student_code,
      student_name: e.student_name,
      class_grade: e.class_grade,
      section: e.section,
      roll_number: e.roll_number ?? null,
      subject: e.subject,
      marks_obtained: e.is_absent ? null : e.marks_obtained,
      max_marks: e.max_marks,
      passing_marks: e.passing_marks,
      is_absent: Boolean(e.is_absent),
      is_exempt: Boolean(e.is_exempt),
      percentage: e.percentage,
      grade: e.grade,
      grade_point: e.grade_point ?? 0,
      is_pass: Boolean(e.is_pass),
      evaluator_name: e.evaluator_name ?? null,
      remarks: e.remarks ?? null,
      status: e.status,
      updated_at: now,
    }));

    const saved = await supabaseFetch<ExamMarkRecord[]>(
      `institutional_exam_marks?on_conflict=institution_id,exam_id,student_id,subject`,
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: payload,
      }
    );

    const hasPublished = entries.some((e) => e.status === 'published');
    await supabaseFetch('institutional_result_audits', {
      method: 'POST',
      body: {
        institution_id: entries[0].institution_id,
        exam_id: examId,
        action: hasPublished ? 'MARKS_PUBLISHED' : 'MARKS_DRAFT_SAVED',
        actor_name: entries[0].evaluator_name || 'Faculty Member',
        actor_role: 'Homeroom Faculty',
        details: `${entries.length} marks (${entries[0].subject} · ${entries[0].class_grade}-${entries[0].section})`,
      },
    }).catch((err) => console.warn('Failed to log result audit:', err));

    return saved;
  },

  /**
   * Fetch all published examination report cards & scheduled exam papers strictly for a single student.
   */
  async getStudentExamReports(params: {
    institutionId: string;
    studentId: string;
    studentCode: string;
    classGrade: string;
    section: string;
  }): Promise<StudentExaminationBundle> {
    const [studentMarks, draftMarks, exams, classPapers, attendanceRows, gradingScales] =
      await Promise.all([
        supabaseFetch<ExamMarkRecord[]>(
          `institutional_exam_marks?institution_id=eq.${encodeURIComponent(params.institutionId)}&student_id=eq.${encodeURIComponent(params.studentId)}&status=eq.published&order=updated_at.desc`
        ),
        supabaseFetch<Array<{ exam_id: string }>>(
          `institutional_exam_marks?institution_id=eq.${encodeURIComponent(params.institutionId)}&student_id=eq.${encodeURIComponent(params.studentId)}&status=eq.draft&select=exam_id`
        ).catch(() => [] as Array<{ exam_id: string }>),
        supabaseFetch<ExamRecord[]>(
          `institutional_examinations?institution_id=eq.${encodeURIComponent(params.institutionId)}&order=start_date.desc.nullslast,created_at.desc`
        ),
        supabaseFetch<ExamPaperRecord[]>(
          `institutional_exam_papers?institution_id=eq.${encodeURIComponent(params.institutionId)}&class_grade=eq.${encodeURIComponent(params.classGrade)}&section=eq.${encodeURIComponent(params.section)}&order=exam_date.asc.nullslast`
        ),
        supabaseFetch<AttendanceRecord[]>(
          `institutional_attendance_records?institution_id=eq.${encodeURIComponent(params.institutionId)}&student_code=eq.${encodeURIComponent(params.studentCode)}&select=status`
        ).catch(() => [] as AttendanceRecord[]),
        this.getGradingScales(params.institutionId),
      ]);

    const examMap = new Map<string, ExamRecord>();
    for (const ex of exams ?? []) {
      examMap.set(ex.id, ex);
    }

    const paperByExamAndSubject = new Map<string, ExamPaperRecord>();
    for (const p of classPapers ?? []) {
      paperByExamAndSubject.set(`${p.exam_id}::${p.subject.toLowerCase()}`, p);
    }

    const workingAttendanceRows =
      attendanceRows?.filter((a) => {
        const s = a.status?.toUpperCase();
        return s === 'PRESENT' || s === 'ABSENT' || s === 'LEAVE';
      }) ?? [];
    const totalAttendanceDays = workingAttendanceRows.length;
    const presentDays = workingAttendanceRows.filter(
      (a) => a.status?.toUpperCase() === 'PRESENT'
    ).length;
    const attendancePercent =
      totalAttendanceDays > 0
        ? Math.round((presentDays / totalAttendanceDays) * 1000) / 10
        : null;

    // Group student marks by exam_id
    const marksByExam = new Map<string, ExamMarkRecord[]>();
    for (const m of studentMarks ?? []) {
      const list = marksByExam.get(m.exam_id) ?? [];
      list.push(m);
      marksByExam.set(m.exam_id, list);
    }

    const examIdsWithMarks = Array.from(marksByExam.keys());

    // Fetch class marks across those exams to compute authentic in-class rank
    const classRanksByExam = new Map<
      string,
      { rank: number | null; totalStudents: number }
    >();

    await Promise.all(
      examIdsWithMarks.map(async (examId) => {
        const classMarks = await supabaseFetch<
          Array<{
            student_id: string;
            marks_obtained: number | null;
            max_marks: number;
            is_absent: boolean;
          }>
        >(
          `institutional_exam_marks?institution_id=eq.${encodeURIComponent(params.institutionId)}&exam_id=eq.${encodeURIComponent(examId)}&class_grade=eq.${encodeURIComponent(params.classGrade)}&section=eq.${encodeURIComponent(params.section)}&status=eq.published&select=student_id,marks_obtained,max_marks,is_absent`
        );

        const totalsByStudent = new Map<string, { obtained: number; max: number }>();
        for (const cm of classMarks ?? []) {
          const acc = totalsByStudent.get(cm.student_id) ?? { obtained: 0, max: 0 };
          acc.obtained += cm.is_absent ? 0 : Number(cm.marks_obtained ?? 0);
          acc.max += Number(cm.max_marks ?? 0);
          totalsByStudent.set(cm.student_id, acc);
        }

        const leaderboard = Array.from(totalsByStudent.entries())
          .map(([sid, vals]) => ({
            sid,
            pct: vals.max > 0 ? (vals.obtained / vals.max) * 100 : 0,
          }))
          .sort((a, b) => b.pct - a.pct);

        const idx = leaderboard.findIndex((entry) => entry.sid === params.studentId);
        classRanksByExam.set(examId, {
          rank: idx >= 0 ? idx + 1 : null,
          totalStudents: leaderboard.length,
        });
      })
    );

    const reports: StudentExamReportCard[] = examIdsWithMarks.map((examId) => {
      const rows = marksByExam.get(examId) ?? [];
      const exam = examMap.get(examId);
      const gradingScale = resolveExamGradingScale(gradingScales, exam?.grading_scale_name);

      let totalObtained = 0;
      let totalMax = 0;
      let allPassed = true;

      const subjects: StudentSubjectExamBreakdown[] = rows
        .map((r) => {
          const obtained = r.is_absent ? 0 : Number(r.marks_obtained ?? 0);
          const max = Number(r.max_marks) || 100;
          const passing = Number(r.passing_marks) || 33;
          const pct =
            r.percentage !== null && r.percentage !== undefined
              ? Number(r.percentage)
              : max > 0
                ? Math.round((obtained / max) * 1000) / 10
                : 0;
          const computed = computeGradeFromPercentage(pct, gradingScale);
          const isPass = r.is_absent ? false : obtained >= passing && Boolean(r.is_pass);

          totalObtained += obtained;
          totalMax += max;
          if (!isPass) allPassed = false;

          const paper = paperByExamAndSubject.get(`${examId}::${r.subject.toLowerCase()}`);

          return {
            subject: r.subject,
            paperCode: paper?.paper_code ?? null,
            marksObtained: obtained,
            maxMarks: max,
            passingMarks: passing,
            percentage: pct,
            grade: r.is_absent ? 'AB' : r.grade || computed.grade,
            gradePoint: r.is_absent ? 0 : Number(r.grade_point ?? computed.gradePoint),
            isAbsent: Boolean(r.is_absent),
            isPass,
            remarks: r.remarks ?? null,
            evaluatorName: r.evaluator_name ?? null,
          };
        })
        .sort((a, b) => a.subject.localeCompare(b.subject));

      const overallPercentage =
        totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
      const overallGradeInfo = computeGradeFromPercentage(overallPercentage, gradingScale);
      const rankInfo = classRanksByExam.get(examId) ?? {
        rank: null,
        totalStudents: 1,
      };

      const rawDate =
        exam?.published_at || rows[0]?.updated_at || exam?.end_date || exam?.start_date || '';
      const publishedDate = rawDate
        ? new Date(rawDate).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
        : 'Published';

      return {
        examId,
        termTitle: exam?.title || 'Institutional Examination',
        academicYear: exam?.academic_year || 'Current Session',
        termLabel: exam?.term || exam?.phase || 'Examination',
        examType: exam?.phase || exam?.term || 'Evaluation',
        publishedDate,
        totalMarksObtained: Math.round(totalObtained * 10) / 10,
        maxTotalMarks: Math.round(totalMax * 10) / 10,
        overallPercentage,
        overallGrade: overallGradeInfo.grade,
        classRank: rankInfo.rank,
        totalClassStudents: rankInfo.totalStudents,
        attendancePercent,
        subjectsCount: subjects.length,
        allPassed,
        remarks: allPassed
          ? `Successfully cleared all ${subjects.length} evaluated subjects in ${params.classGrade}-${params.section}.`
          : `Remedial review recommended in ${subjects.filter((s) => !s.isPass).length} subject(s).`,
        subjects,
      };
    });

    // Sort reports by exam start_date/published date descending
    reports.sort((a, b) => {
      const exA = examMap.get(a.examId)?.published_at || examMap.get(a.examId)?.start_date || '';
      const exB = examMap.get(b.examId)?.published_at || examMap.get(b.examId)?.start_date || '';
      return exB.localeCompare(exA);
    });

    // Upcoming or scheduled papers for this student's class
    const todayStr = formatLocalDateYmd();
    const upcomingPapers = (classPapers ?? []).filter(
      (p) => !p.exam_date || p.exam_date >= todayStr
    );

    const normalizeGradeToken = (raw: string) =>
      raw
        .trim()
        .toLowerCase()
        .replace(/^class\s+/i, '');
    const studentGradeNorm = normalizeGradeToken(params.classGrade);
    const studentSectionNorm = params.section.trim().toUpperCase();

    const papersByExam = new Map<string, ExamPaperRecord[]>();
    for (const p of classPapers ?? []) {
      const list = papersByExam.get(p.exam_id) ?? [];
      list.push(p);
      papersByExam.set(p.exam_id, list);
    }

    const reportByExam = new Map<string, StudentExamReportCard>();
    for (const r of reports) {
      reportByExam.set(r.examId, r);
    }

    const draftExamIds = new Set((draftMarks ?? []).map((d) => d.exam_id));

    const lifecycleExams: StudentExamLifecycleItem[] = [];
    for (const ex of exams ?? []) {
      const papers = [...(papersByExam.get(ex.id) ?? [])].sort((a, b) => {
        const dA = a.exam_date || '9999-99-99';
        const dB = b.exam_date || '9999-99-99';
        if (dA !== dB) return dA.localeCompare(dB);
        return (a.start_time || '').localeCompare(b.start_time || '');
      });
      const report = reportByExam.get(ex.id) ?? null;
      const hasDraft = draftExamIds.has(ex.id);
      const statusNorm = (ex.status || '').trim().toLowerCase();

      const targetGrades = Array.isArray(ex.target_grades) ? ex.target_grades : [];
      const targetSections = Array.isArray(ex.sections) ? ex.sections : [];
      const matchesGrade =
        targetGrades.length === 0 ||
        targetGrades.some((g) => normalizeGradeToken(String(g)) === studentGradeNorm);
      const matchesSection =
        targetSections.length === 0 ||
        targetSections.some((s) => String(s).trim().toUpperCase() === studentSectionNorm);

      const isHiddenAdminDraft =
        statusNorm === 'draft' && papers.length === 0 && !report && !hasDraft;
      const isCancelledOrArchived = ['cancelled', 'archived'].includes(statusNorm);

      if (
        isHiddenAdminDraft ||
        isCancelledOrArchived ||
        (!report && !hasDraft && papers.length === 0 && !(matchesGrade && matchesSection))
      ) {
        continue;
      }

      // Build unified subject list from scheduled papers and configured exam.subjects
      const subjectMap = new Map<string, ExamSubjectDefinition>();
      for (const p of papers) {
        const key = p.subject.trim().toLowerCase();
        if (key && !subjectMap.has(key)) {
          subjectMap.set(key, {
            code: p.paper_code ?? undefined,
            name: p.subject.trim(),
            max_marks: Number(p.max_marks) || 100,
            passing_marks: Number(p.passing_marks) || 33,
          });
        }
      }
      for (const s of Array.isArray(ex.subjects) ? ex.subjects : []) {
        const name = (s?.name || '').trim();
        const key = name.toLowerCase();
        if (key && !subjectMap.has(key)) {
          subjectMap.set(key, {
            code: s.code,
            name,
            max_marks: s.max_marks ?? 100,
            passing_marks: s.passing_marks ?? 33,
            weightage: s.weightage,
          });
        }
      }

      const paperDates = papers.map((p) => p.exam_date).filter((d): d is string => Boolean(d));
      const startDate = ex.start_date || paperDates[0] || '';
      const endDate =
        ex.end_date || (paperDates.length > 0 ? paperDates[paperDates.length - 1] : startDate);

      let stage: StudentExamLifecycleStage = 'UPCOMING';
      if (report) {
        stage = 'RESULT_PUBLISHED';
      } else if (
        hasDraft ||
        ex.is_locked ||
        ['completed', 'evaluating', 'evaluation', 'grading', 'marking', 'published', 'declared', 'released'].includes(
          statusNorm
        ) ||
        (endDate && endDate < todayStr) ||
        (paperDates.length > 0 && paperDates.every((d) => d < todayStr))
      ) {
        stage = 'RESULT_IN_PROGRESS';
      } else if (
        statusNorm === 'ongoing' ||
        (startDate && startDate <= todayStr && (!endDate || endDate >= todayStr))
      ) {
        stage = 'ONGOING';
      }

      lifecycleExams.push({
        exam: ex,
        stage,
        papers,
        subjects: Array.from(subjectMap.values()),
        report,
        attendancePercent,
      });
    }

    return {
      reports,
      upcomingPapers,
      exams: lifecycleExams,
      attendancePercent,
    };
  },

  /**
   * Resolve canonical homeroom class directly from institutional_classes by teacher UUID.
   */
  async getHomeroomByTeacher(
    staffId: string,
    institutionId?: string
  ): Promise<CanonicalClassRecord | null> {
    if (!staffId) return null;
    const filters = [`homeroom_teacher_id=eq.${encodeURIComponent(staffId)}`, 'is_active=eq.true'];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    try {
      const rows = await supabaseFetch<CanonicalClassRecord[]>(
        `institutional_classes?${filters.join('&')}&limit=1`
      );
      return rows?.[0] ?? null;
    } catch {
      return null;
    }
  },

  async getHomeroomByClass(params: {
    institutionId: string;
    classGrade: string;
    section: string;
  }): Promise<CanonicalClassRecord | null> {
    if (!params.institutionId || !params.classGrade || !params.section) return null;
    const rawGrade = params.classGrade.trim();
    const canonGrade = canonicalizeClassGrade(rawGrade);
    const gradeFilter =
      canonGrade && canonGrade !== rawGrade
        ? `or=(class_grade.eq.${encodeURIComponent(canonGrade)},class_grade.eq.${encodeURIComponent(rawGrade)})`
        : `class_grade=eq.${encodeURIComponent(canonGrade || rawGrade)}`;
    try {
      const rows = await supabaseFetch<CanonicalClassRecord[]>(
        `institutional_classes?institution_id=eq.${encodeURIComponent(params.institutionId)}&${gradeFilter}&section=eq.${encodeURIComponent(params.section)}&is_active=eq.true&limit=1`
      );
      return rows?.[0] ?? null;
    } catch {
      return null;
    }
  },

  /**
   * Fetch all data linked to a single Student UUID in one atomic PostgreSQL RPC call:
   * profile, institution, homeroom class, period slots, timetable, attendance, fees,
   * assignments, submissions, exams/papers/seating/marks, leaves, and notices.
   */
  async getStudentBundle(
    studentId: string,
    institutionId?: string,
    options?: { forceRefresh?: boolean }
  ): Promise<StudentCompleteBundle | null> {
    if (!studentId) return null;
    const cacheKey = `student_bundle_${institutionId || 'default'}_${studentId}`;
    if (!options?.forceRefresh) {
      const existing = inFlightBundleRequests.get(cacheKey);
      if (existing) return existing as Promise<StudentCompleteBundle | null>;
    }
    const req = fetchWithLocalFallback<StudentCompleteBundle | null>(
      cacheKey,
      async () => {
        try {
          const res = await apiClient.get<{
            success?: boolean;
            bundle?: StudentCompleteBundle | null;
          }>('/api/mobile/bundle', options?.forceRefresh ? { params: { refresh: '1' } } : undefined);
          if (res.data?.success && res.data.bundle !== undefined) {
            return res.data.bundle;
          }
        } catch (err) {
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 401 || status === 403) {
            throw err;
          }
          // Fallback to direct Supabase RPC if API bundle route is unavailable
        }
        return await supabaseFetch<StudentCompleteBundle | null>(
          'rpc/get_student_complete_bundle',
          {
            method: 'POST',
            body: {
              p_student_id: studentId,
              p_institution_id: institutionId || null,
            },
          }
        );
      }
    ).finally(() => {
      if (inFlightBundleRequests.get(cacheKey) === req) {
        inFlightBundleRequests.delete(cacheKey);
      }
    });
    inFlightBundleRequests.set(cacheKey, req);
    return req;
  },

  /**
   * Fetch all data linked to a single Faculty UUID in one atomic PostgreSQL RPC call:
   * profile, institution, homeroom + homeroom students, assigned classes, scoped roster,
   * personal timetable, payslips, exam duties, assignments, leaves, and notices.
   */
  async getFacultyBundle(
    staffId: string,
    institutionId?: string,
    options?: { forceRefresh?: boolean }
  ): Promise<FacultyCompleteBundle | null> {
    if (!staffId) return null;
    const cacheKey = `faculty_bundle_${institutionId || 'default'}_${staffId}`;
    if (!options?.forceRefresh) {
      const existing = inFlightBundleRequests.get(cacheKey);
      if (existing) return existing as Promise<FacultyCompleteBundle | null>;
    }
    const req = fetchWithLocalFallback<FacultyCompleteBundle | null>(
      cacheKey,
      async () => {
        try {
          const res = await apiClient.get<{
            success?: boolean;
            bundle?: FacultyCompleteBundle | null;
          }>('/api/mobile/bundle', options?.forceRefresh ? { params: { refresh: '1' } } : undefined);
          if (res.data?.success && res.data.bundle !== undefined) {
            return res.data.bundle;
          }
        } catch (err) {
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 401 || status === 403) {
            throw err;
          }
          // Fallback to direct Supabase RPC if API bundle route is unavailable
        }
        return await supabaseFetch<FacultyCompleteBundle | null>(
          'rpc/get_faculty_complete_bundle',
          {
            method: 'POST',
            body: {
              p_staff_id: staffId,
              p_institution_id: institutionId || null,
            },
          }
        );
      }
    ).finally(() => {
      if (inFlightBundleRequests.get(cacheKey) === req) {
        inFlightBundleRequests.delete(cacheKey);
      }
    });
    inFlightBundleRequests.set(cacheKey, req);
    return req;
  },

  /**
   * Fetch pending class invitations for a Student or Teacher UUID, enriched with canonical class metadata.
   */
  async getPendingInvitationsForUser(
    userId: string,
    inviteeType?: 'STUDENT' | 'TEACHER',
    institutionId?: string
  ): Promise<ClassInvitationRecord[]> {
    if (!userId) return [];
    try {
      const filters = [
        `invitee_id=eq.${encodeURIComponent(userId)}`,
        'status=eq.PENDING',
        'order=created_at.desc',
      ];
      if (institutionId) {
        filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
      }
      if (inviteeType) {
        filters.push(`invitee_type=eq.${encodeURIComponent(inviteeType)}`);
      }
      const invites = await supabaseFetch<ClassInvitationRecord[]>(
        `institutional_class_invitations?${filters.join('&')}`
      );
      if (!invites.length) return [];

      const classIds = Array.from(new Set(invites.map((i) => i.class_id).filter(Boolean)));
      const classes = classIds.length
        ? await supabaseFetch<CanonicalClassRecord[]>(
          `institutional_classes?id=in.(${classIds.map((id) => encodeURIComponent(id)).join(',')})&is_active=eq.true`
        ).catch(() => [] as CanonicalClassRecord[])
        : [];
      const classMap = new Map(classes.map((c) => [c.id, c]));

      return invites.map((inv) => {
        const cls = classMap.get(inv.class_id);
        return {
          ...inv,
          class_grade: cls?.class_grade || inv.class_grade,
          section: cls?.section || inv.section,
          class_label:
            cls?.class_label ||
            (cls ? `${cls.class_grade}-${cls.section}` : inv.class_label),
          academic_year: cls?.academic_year || inv.academic_year,
        };
      });
    } catch (err) {
      console.warn('Error fetching class invitations:', err);
      return [];
    }
  },

  /**
   * Fetch enrollment history & active class binding for a student UUID.
   */
  async getStudentEnrollments(
    studentId: string,
    institutionId?: string
  ): Promise<ClassEnrollmentRecord[]> {
    if (!studentId) return [];
    try {
      const filters = [
        `student_id=eq.${encodeURIComponent(studentId)}`,
        'order=created_at.desc',
      ];
      if (institutionId) {
        filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
      }
      return await supabaseFetch<ClassEnrollmentRecord[]>(
        `institutional_class_enrollments?${filters.join('&')}`
      );
    } catch {
      return [];
    }
  },

  /**
   * Atomically accept or decline a pending class invitation (binds student/faculty to canonical class_id).
   */
  async respondToClassInvitation(params: {
    invitationId: string;
    userId: string;
    action: 'ACCEPTED' | 'DECLINED';
  }): Promise<{
    status: string;
    invitation_id: string;
    class_id?: string;
    class_label?: string;
    role?: string;
  }> {
    return supabaseFetch('rpc/respond_to_class_invitation', {
      method: 'POST',
      body: {
        p_invitation_id: params.invitationId,
        p_user_id: params.userId,
        p_action: params.action,
      },
    });
  },

  /**
   * Join an invited class by 8-character invite code (calls atomic PostgreSQL RPC).
   */
  async joinClassByInviteCode(params: {
    inviteCode: string;
    userId: string;
  }): Promise<{
    status: string;
    invitation_id: string;
    class_id?: string;
    class_label?: string;
    role?: string;
  }> {
    return supabaseFetch('rpc/join_class_by_invite_code', {
      method: 'POST',
      body: {
        p_invite_code: params.inviteCode.trim().toUpperCase(),
        p_user_id: params.userId,
      },
    });
  },

  /**
   * Fetch pending ungraded assignment submissions for a teacher within an institution.
   */
  async getPendingEvaluationQueue(
    staffId: string,
    institutionId?: string
  ): Promise<PendingEvaluationItem[]> {
    if (!staffId) return [];
    const asgFilters = ['select=id,title,subject,class_target,max_marks,teacher_id,institution_id'];
    if (institutionId) {
      asgFilters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    asgFilters.push(`teacher_id=eq.${encodeURIComponent(staffId)}`);

    const teacherAssignments = await supabaseFetch<
      Array<{
        id: string;
        title: string;
        subject: string;
        class_target: string;
        max_marks?: number;
      }>
    >(`institutional_assignments?${asgFilters.join('&')}`);

    if (!teacherAssignments.length) return [];

    const asgMap = new Map(teacherAssignments.map((a) => [a.id, a]));
    const idsFilter = teacherAssignments.map((a) => encodeURIComponent(a.id)).join(',');
    const subFilters = [
      'select=id,assignment_id,student_name,student_code,submitted_at,status,max_marks',
      `assignment_id=in.(${idsFilter})`,
      'status=eq.SUBMITTED',
      'order=submitted_at.asc',
      'limit=200',
    ];
    if (institutionId) {
      subFilters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    const submissions = await supabaseFetch<
      Array<{
        id: string;
        assignment_id: string;
        student_name: string;
        student_code: string;
        submitted_at?: string;
        status: string;
        max_marks?: number;
      }>
    >(`institutional_assignment_submissions?${subFilters.join('&')}`);

    return submissions.map((s) => {
      const asg = asgMap.get(s.assignment_id);
      return {
        submission_id: s.id,
        assignment_id: s.assignment_id,
        assignment_title: asg?.title || 'Assignment',
        subject: asg?.subject || 'General',
        class_target: asg?.class_target || '',
        student_name: s.student_name,
        student_code: s.student_code,
        submitted_at: s.submitted_at || '',
        max_marks: Number(s.max_marks ?? asg?.max_marks ?? 100),
      };
    });
  },

  /**
   * Fetch ONLY the institutional app nickname (`app_display_name`) saved in `public.institutions`.
   * Intentionally excludes the legal/full institution `name`.
   */
  async getInstitutionAppDisplayName(institutionId?: string): Promise<string> {
    if (!institutionId) return '';
    try {
      const rows = await supabaseFetch<Array<{ app_display_name?: string | null }>>(
        `institutions?id=eq.${encodeURIComponent(institutionId)}&select=app_display_name&limit=1`
      );
      return (rows?.[0]?.app_display_name || '').trim();
    } catch {
      return '';
    }
  },

  /**
   * Upload a picked device file to Supabase Storage bucket `study-materials`.
   */
  async uploadStudyMaterialFile(params: {
    uri: string;
    fileName: string;
    mimeType?: string;
    institutionId?: string;
    folderPrefix?: string;
  }): Promise<string> {
    const safeFileName = (params.fileName || `material-${Date.now()}.pdf`).replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    const folder = params.institutionId ? encodeURIComponent(params.institutionId) : 'general';
    const prefix = params.folderPrefix ? `${params.folderPrefix.replace(/^\/+|\/+$/g, '')}/` : '';
    const objectPath = `${prefix}${folder}/${Date.now()}-${safeFileName}`;

    if ((!supabaseClaimToken || isClaimTokenExpiredOrStale(supabaseClaimToken)) && supabaseClaimRefresher) {
      await refreshClaimOnce();
    }

    const resolveFallbackMime = (name: string, raw?: string): string => {
      const cleaned = String(raw || '').trim().toLowerCase();
      if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
      const ext = name.trim().toLowerCase().split('.').pop() || '';
      const map: Record<string, string> = {
        pdf: 'application/pdf',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        csv: 'text/csv',
        txt: 'text/plain',
        doc: 'application/msword',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ppt: 'application/vnd.ms-powerpoint',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        xls: 'application/vnd.ms-excel',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
      return map[ext] || 'application/octet-stream';
    };

    const executeUpload = async (): Promise<Response> => {
      const formData = new FormData();
      formData.append('file', {
        uri: params.uri,
        name: safeFileName,
        type: resolveFallbackMime(safeFileName, params.mimeType),
      } as any);

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 25000) : null;
      try {
        return await fetch(
          `${SUPABASE_URL}/storage/v1/object/study-materials/${objectPath}`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
              'x-upsert': 'true',
              ...(supabaseClaimToken ? { 'x-alpha-claim': supabaseClaimToken } : {}),
            },
            body: formData,
            ...(controller ? { signal: controller.signal } : {}),
          }
        );
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw new Error('File upload timed out. Please check your internet connection.');
        }
        throw err;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    };

    let res = await executeUpload();
    if ((res.status === 401 || res.status === 403) && supabaseClaimRefresher) {
      const fresh = await refreshClaimOnce();
      if (fresh) {
        res = await executeUpload();
      }
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn(`Supabase storage upload failed [${res.status}]:`, errText);
      throw new Error(formatSupabaseError(res.status, errText || `File upload failed (${res.status}).`));
    }

    return `${SUPABASE_URL}/storage/v1/object/public/study-materials/${objectPath}`;
  },

  /**
   * Fetch study materials uploaded by a teacher (or for an institution) from Supabase.
   */
  async getStudyMaterialsByTeacher(
    staffId: string,
    institutionId?: string
  ): Promise<
    Array<{
      id: string;
      institution_id: string;
      uploaded_by: string;
      teacher_name?: string | null;
      class_grade: string;
      section: string;
      subject: string;
      title: string;
      description?: string | null;
      file_url: string;
      file_name?: string | null;
      file_size_bytes?: number | null;
      file_type?: string | null;
      created_at: string;
    }>
  > {
    const filters = [`uploaded_by=eq.${encodeURIComponent(staffId)}`, 'order=created_at.desc'];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    return await supabaseFetch(`institutional_study_materials?${filters.join('&')}`);
  },

  /**
   * Insert a study material record directly into `institutional_study_materials`.
   */
  async createStudyMaterial(payload: {
    institution_id: string;
    uploaded_by: string;
    teacher_name: string;
    class_grade: string;
    section: string;
    subject: string;
    subject_id?: string | null;
    title: string;
    description?: string;
    file_url: string;
    file_name?: string;
    file_size_bytes?: number;
    file_type?: string;
  }) {
    const rows = await supabaseFetch<any[]>('institutional_study_materials', {
      method: 'POST',
      body: {
        institution_id: payload.institution_id,
        uploaded_by: payload.uploaded_by,
        teacher_name: payload.teacher_name,
        class_grade: payload.class_grade,
        section: payload.section,
        subject: payload.subject,
        subject_id: payload.subject_id ?? null,
        title: payload.title,
        description: payload.description || null,
        file_url: payload.file_url,
        file_name: payload.file_name || null,
        file_size_bytes: payload.file_size_bytes ?? null,
        file_type: payload.file_type || 'PDF',
      },
    });
    return rows?.[0];
  },

  /**
   * Upsert a user's Expo push token and alert preferences in Supabase.
   */
  async upsertUserPushToken(payload: {
    institution_id?: string | null;
    user_id: string;
    user_role: string;
    expo_push_token: string;
    platform?: string;
    exam_alerts?: boolean;
    homework_alerts?: boolean;
    circular_alerts?: boolean;
  }): Promise<void> {
    if (!payload.user_id || !payload.expo_push_token) return;
    await supabaseFetch('user_push_tokens?on_conflict=user_id,expo_push_token', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: {
        institution_id: payload.institution_id ?? null,
        user_id: payload.user_id,
        user_role: payload.user_role,
        expo_push_token: payload.expo_push_token,
        platform: payload.platform ?? null,
        ...(payload.exam_alerts !== undefined ? { exam_alerts: payload.exam_alerts } : {}),
        ...(payload.homework_alerts !== undefined
          ? { homework_alerts: payload.homework_alerts }
          : {}),
        ...(payload.circular_alerts !== undefined
          ? { circular_alerts: payload.circular_alerts }
          : {}),
        updated_at: new Date().toISOString(),
      },
    });
  },

  async getUserNotificationPreferences(
    userId: string,
    institutionId?: string
  ): Promise<{
    exam_alerts: boolean;
    homework_alerts: boolean;
    circular_alerts: boolean;
  } | null> {
    if (!userId) return null;
    const filters = [
      `user_id=eq.${encodeURIComponent(userId)}`,
      'select=exam_alerts,homework_alerts,circular_alerts',
      'order=updated_at.desc',
      'limit=1',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    const rows = await supabaseFetch<
      Array<{
        exam_alerts: boolean;
        homework_alerts: boolean;
        circular_alerts: boolean;
      }>
    >(`user_push_tokens?${filters.join('&')}`);
    return rows?.[0] ?? null;
  },

  /**
   * Sync canonical subject qualifications (`institutional_staff_subjects`) for a teacher.
   */
  async syncStaffSubjects(params: {
    institutionId: string;
    staffId: string;
    subjectIds: string[];
    maxPeriodsPerWeek?: number;
  }): Promise<void> {
    if (!params.institutionId || !params.staffId) return;
    const existing = await supabaseFetch<
      Array<{ id: string; subject_id: string; max_periods_per_week?: number | null }>
    >(
      `institutional_staff_subjects?institution_id=eq.${encodeURIComponent(params.institutionId)}&staff_id=eq.${encodeURIComponent(params.staffId)}&select=id,subject_id,max_periods_per_week`
    ).catch(() => []);
    const existingMaxPeriodsBySubject = new Map<string, number>();
    let fallbackMaxPeriods = 30;
    for (const row of existing) {
      if (typeof row.max_periods_per_week === 'number' && row.max_periods_per_week > 0) {
        existingMaxPeriodsBySubject.set(row.subject_id, row.max_periods_per_week);
        fallbackMaxPeriods = row.max_periods_per_week;
      }
    }

    const targetSet = new Set(params.subjectIds.filter(Boolean));
    const toDelete = existing.filter((row) => !targetSet.has(row.subject_id));
    if (toDelete.length > 0) {
      const idsFilter = toDelete.map((r) => encodeURIComponent(r.id)).join(',');
      await supabaseFetch(
        `institutional_staff_subjects?id=in.(${idsFilter})&institution_id=eq.${encodeURIComponent(params.institutionId)}`,
        { method: 'DELETE' }
      ).catch(() => { });
    }

    if (targetSet.size > 0) {
      const payload = Array.from(targetSet).map((sid, idx) => ({
        institution_id: params.institutionId,
        staff_id: params.staffId,
        subject_id: sid,
        is_primary: idx === 0,
        max_periods_per_week:
          params.maxPeriodsPerWeek !== undefined && Number(params.maxPeriodsPerWeek) > 0
            ? Number(params.maxPeriodsPerWeek)
            : (existingMaxPeriodsBySubject.get(sid) ?? fallbackMaxPeriods),
        updated_at: new Date().toISOString(),
      }));
      await supabaseFetch(
        `institutional_staff_subjects?on_conflict=institution_id,staff_id,subject_id`,
        {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: payload,
        }
      );
    }
  },

  /**
   * Log daily syllabus progress / lesson delivery for a canonical (class_id, subject_id, teacher_id).
   */
  async createLessonLog(payload: {
    institution_id: string;
    class_id: string;
    subject_id: string;
    teacher_id: string;
    teacher_name?: string;
    subject_name?: string;
    lesson_date?: string;
    period_number?: number;
    chapter_title: string;
    topic_covered?: string;
    completion_pct: number;
  }) {
    const rows = await supabaseFetch<LessonLogRecord[]>('institutional_lesson_logs', {
      method: 'POST',
      body: {
        institution_id: payload.institution_id,
        class_id: payload.class_id,
        subject_id: payload.subject_id,
        teacher_id: payload.teacher_id,
        teacher_name: payload.teacher_name || 'Faculty',
        subject_name: payload.subject_name || null,
        lesson_date: payload.lesson_date || formatLocalDateYmd(new Date()),
        period_number: payload.period_number ?? null,
        chapter_title: payload.chapter_title.trim(),
        topic_covered: payload.topic_covered?.trim() || null,
        completion_pct: Math.max(0, Math.min(100, Number(payload.completion_pct) || 0)),
      },
    });
    return rows?.[0] ?? null;
  },

  /**
   * Fetch student elective enrollments for a class.
   */
  async getClassElectiveEnrollments(
    institutionId: string,
    classId: string
  ): Promise<StudentElectiveRecord[]> {
    if (!institutionId || !classId) return [];
    try {
      return await supabaseFetch<StudentElectiveRecord[]>(
        `student_subject_enrollments?institution_id=eq.${encodeURIComponent(institutionId)}&class_id=eq.${encodeURIComponent(classId)}&status=eq.ACTIVE`
      );
    } catch {
      return [];
    }
  },

  /**
   * Fetch saved teacher remarks for a student from `institutional_students.remarks`.
   */
  async getStudentRemarks(
    studentId: string,
    institutionId?: string
  ): Promise<
    Array<{
      id: string;
      text: string;
      author_name: string;
      created_at: string;
    }>
  > {
    if (!studentId) return [];
    const filters = [
      `id=eq.${encodeURIComponent(studentId)}`,
      'deleted_at=is.null',
      'select=id,remarks',
      'limit=1',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    try {
      const rows = await supabaseFetch<Array<{ id: string; remarks?: unknown }>>(
        `institutional_students?${filters.join('&')}`
      );
      const raw = rows?.[0]?.remarks;
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  },

  /**
   * Append a teacher remark to `institutional_students.remarks` JSONB array.
   */
  async addStudentRemark(params: {
    studentId: string;
    institutionId?: string;
    text: string;
    authorName: string;
  }): Promise<
    Array<{
      id: string;
      text: string;
      author_name: string;
      created_at: string;
    }>
  > {
    const filters = [`id=eq.${encodeURIComponent(params.studentId)}`, 'deleted_at=is.null'];
    if (params.institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(params.institutionId)}`);
    }
    const existingRows = await supabaseFetch<Array<{ id: string; remarks?: unknown }>>(
      `institutional_students?${filters.join('&')}&select=id,remarks&limit=1`
    );
    const existing = Array.isArray(existingRows?.[0]?.remarks)
      ? (existingRows[0].remarks as Array<{
          id: string;
          text: string;
          author_name: string;
          created_at: string;
        }>)
      : [];
    const nextEntry = {
      id: `rem-${Date.now()}`,
      text: params.text.trim(),
      author_name: params.authorName || 'Faculty',
      created_at: new Date().toISOString(),
    };
    const nextRemarks = [nextEntry, ...existing].slice(0, 50);

    await supabaseFetch(`institutional_students?${filters.join('&')}`, {
      method: 'PATCH',
      body: {
        remarks: nextRemarks,
        updated_at: new Date().toISOString(),
      },
    });
    return nextRemarks;
  },

  /**
   * Fetch all recorded examination marks & exam titles for a specific student.
   */
  async getStudentExamResults(
    studentId: string,
    institutionId?: string
  ): Promise<
    Array<{
      id: string;
      exam_id: string;
      exam_title: string;
      subject: string;
      marks_obtained: number | null;
      max_marks: number;
      percentage: number | null;
      grade: string | null;
      is_absent: boolean;
      is_pass: boolean | null;
      status: string;
    }>
  > {
    if (!studentId) return [];
    const filters = [
      `student_id=eq.${encodeURIComponent(studentId)}`,
      'select=id,exam_id,subject,marks_obtained,max_marks,percentage,grade,is_absent,is_pass,status',
      'order=updated_at.desc',
      'limit=200',
    ];
    if (institutionId) {
      filters.push(`institution_id=eq.${encodeURIComponent(institutionId)}`);
    }
    const [marks, exams] = await Promise.all([
      supabaseFetch<any[]>(`institutional_exam_marks?${filters.join('&')}`).catch(
        () => []
      ),
      institutionId
        ? supabaseFetch<Array<{ id: string; title: string }>>(
            `institutional_examinations?institution_id=eq.${encodeURIComponent(institutionId)}&select=id,title`
          ).catch(() => [])
        : Promise.resolve([] as Array<{ id: string; title: string }>),
    ]);

    const examTitleMap = new Map(exams.map((e) => [e.id, e.title]));
    return (marks || []).map((m) => ({
      id: m.id,
      exam_id: m.exam_id,
      exam_title: examTitleMap.get(m.exam_id) || 'Examination',
      subject: m.subject,
      marks_obtained: m.marks_obtained !== null ? Number(m.marks_obtained) : null,
      max_marks: Number(m.max_marks ?? 100),
      percentage: m.percentage !== null ? Number(m.percentage) : null,
      grade: m.grade ?? null,
      is_absent: Boolean(m.is_absent),
      is_pass: m.is_pass ?? null,
      status: m.status || 'published',
    }));
  },
};

/**
 * Alpha Edu Hub - Supabase Database Client & Services
 * Single source of truth for institutional attendance, notices, fees, receipts, and leave.
 */

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://yfqklviecoirahttyhul.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_uv7Xyud3E-01uqlfjnRqTw_IlAYB71-';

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
  fee_status: 'paid' | 'due' | 'partial';
  total_annual_fee: number;
  amount_paid: number;
  amount_due: number;
  structure: FeeStructureRecord | null;
  receipts: FeeReceiptRecord[];
}

export interface LeaveApplicationRecord {
  id: string;
  institution_id?: string;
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
  const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    ...options.headers,
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => 'Network response was not ok');
    throw new Error(`Supabase query failed [${res.status}]: ${errorText}`);
  }

  const data = (await res.json()) as T;
  return data;
}

export const supabaseDataService = {
  /**
   * Fetch attendance records and computed summary for a student.
   */
  async getStudentAttendance(studentCode: string): Promise<AttendanceSummary> {
    if (!studentCode) {
      return {
        totalWorkingDays: 0,
        attendedDays: 0,
        absentDays: 0,
        leaveDays: 0,
        attendancePercentage: 0,
        records: [],
      };
    }

    try {
      // Query attendance records strictly for the authenticated student code
      const effectiveRecords = await supabaseFetch<AttendanceRecord[]>(
        `institutional_attendance_records?student_code=eq.${encodeURIComponent(studentCode)}&order=date.desc`
      );

      // Compute statistics
      const workingRecords = effectiveRecords.filter(
        (r) => r.status === 'PRESENT' || r.status === 'ABSENT' || r.status === 'LEAVE'
      );
      const totalWorkingDays = workingRecords.length;
      const attendedDays = effectiveRecords.filter((r) => r.status === 'PRESENT').length;
      const absentDays = effectiveRecords.filter((r) => r.status === 'ABSENT').length;
      const leaveDays = effectiveRecords.filter((r) => r.status === 'LEAVE').length;
      const attendancePercentage =
        totalWorkingDays > 0
          ? Math.round((attendedDays / totalWorkingDays) * 1000) / 10
          : 0;

      return {
        totalWorkingDays,
        attendedDays,
        absentDays,
        leaveDays,
        attendancePercentage,
        records: effectiveRecords,
      };
    } catch (err) {
      console.warn('Error fetching student attendance from Supabase:', err);
      return {
        totalWorkingDays: 0,
        attendedDays: 0,
        absentDays: 0,
        leaveDays: 0,
        attendancePercentage: 0,
        records: [],
      };
    }
  },

  /**
   * Fetch notices with optional category filter.
   */
  async getNotices(category?: string): Promise<NoticeRecord[]> {
    try {
      let query = 'institutional_notices?select=*&order=created_at.desc';
      if (category && category !== 'All') {
        query += `&category=eq.${encodeURIComponent(category)}`;
      }
      const data = await supabaseFetch<NoticeRecord[]>(query);
      return data;
    } catch (err) {
      console.warn('Error fetching notices from Supabase:', err);
      return [];
    }
  },

  /**
   * Fetch student fee breakdown, current balance, and past receipts.
   */
  async getStudentFeeOverview(studentCode: string, classGrade = ''): Promise<StudentFeeOverview> {
    if (!studentCode) {
      return {
        student_code: '',
        student_name: 'Student',
        class_grade: classGrade,
        fee_status: 'paid',
        total_annual_fee: 0,
        amount_paid: 0,
        amount_due: 0,
        structure: null,
        receipts: [],
      };
    }

    try {
      // 1. Fetch student record
      const students = await supabaseFetch<
        {
          id: string;
          institution_id?: string;
          student_code: string;
          full_name: string;
          student_email?: string;
          parent_phone?: string;
          emergency_contact?: string;
          class_grade: string;
          section?: string;
          fee_status: 'paid' | 'due' | 'partial';
          fee_amount_paid: number;
          fee_amount_due: number;
        }[]
      >(`institutional_students?student_code=eq.${encodeURIComponent(studentCode)}&limit=1`);

      const student = students[0];
      const grade = student?.class_grade || classGrade;

      // 2. Fetch fee structure for class grade
      const structures = await supabaseFetch<FeeStructureRecord[]>(
        `institutional_fee_structures?order=total_annual_fee.desc&limit=10`
      );
      const structure =
        structures.find((s) => grade && s.class_grade.toLowerCase() === grade.toLowerCase()) ||
        null;

      // 3. Fetch past paid receipts
      const receipts = await supabaseFetch<FeeReceiptRecord[]>(
        `institutional_fee_receipts?student_code=eq.${encodeURIComponent(studentCode)}&order=payment_date.desc`
      );

      const amountPaid =
        student?.fee_amount_paid !== undefined
          ? Number(student.fee_amount_paid)
          : receipts.reduce((acc, r) => acc + Number(r.amount_paid), 0);
      const amountDue =
        student?.fee_amount_due !== undefined
          ? Number(student.fee_amount_due)
          : Math.max(0, (structure?.total_annual_fee || 0) - amountPaid);
      const totalAnnual = structure?.total_annual_fee ?? amountPaid + amountDue;

      return {
        student_id: student?.id,
        institution_id: student?.institution_id,
        student_code: studentCode,
        student_name: student?.full_name || 'Student',
        student_email: student?.student_email,
        student_phone: student?.parent_phone || student?.emergency_contact,
        class_grade: grade,
        section: student?.section,
        fee_status: student?.fee_status || (amountDue <= 0 ? 'paid' : 'due'),
        total_annual_fee: totalAnnual,
        amount_paid: amountPaid,
        amount_due: amountDue,
        structure,
        receipts: receipts || [],
      };
    } catch (err) {
      console.warn('Error fetching fee overview from Supabase:', err);
      return {
        student_code: studentCode,
        student_name: 'Student',
        class_grade: classGrade,
        fee_status: 'paid',
        total_annual_fee: 0,
        amount_paid: 0,
        amount_due: 0,
        structure: null,
        receipts: [],
      };
    }
  },

  /**
   * Fetch leave applications for a student.
   */
  async getStudentLeaves(studentCode: string): Promise<LeaveApplicationRecord[]> {
    try {
      const leaves = await supabaseFetch<LeaveApplicationRecord[]>(
        `institutional_leave_applications?applicant_code=eq.${encodeURIComponent(studentCode)}&order=start_date.desc`
      );
      return leaves;
    } catch (err) {
      console.warn('Error fetching student leaves from Supabase:', err);
      return [];
    }
  },

  /**
   * Submit a new leave application to Supabase.
   */
  async applyStudentLeave(payload: {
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
   * Save homeroom daily attendance marked by faculty into Supabase
   * and update each student's live attendance_percentage.
   */
  async saveHomeroomAttendance(
    entries: {
      student_code: string;
      date: string;
      status: 'PRESENT' | 'ABSENT' | 'LEAVE';
      remarks?: string;
    }[]
  ): Promise<void> {
    try {
      for (const entry of entries) {
        if (!entry.student_code) continue;
        await supabaseFetch('institutional_attendance_records?on_conflict=student_code,date', {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: {
            student_code: entry.student_code,
            date: entry.date,
            status: entry.status,
            session: 'FULL_DAY',
            remarks: entry.remarks || '',
          },
        });

        // Recalculate and update live attendance_percentage on institutional_students
        const summary = await this.getStudentAttendance(entry.student_code);
        if (summary.totalWorkingDays > 0) {
          await supabaseFetch(
            `institutional_students?student_code=eq.${encodeURIComponent(entry.student_code)}`,
            {
              method: 'PATCH',
              body: { attendance_percentage: summary.attendancePercentage },
            }
          ).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Error saving homeroom attendance to Supabase:', err);
    }
  },

  /**
   * Fetch institutional AI service configuration (e.g. Groq API key & active model).
   */
  async getAiConfig(provider = 'groq'): Promise<{ api_key: string; model_name?: string } | null> {
    try {
      const rows = await supabaseFetch<{ api_key: string; model_name?: string }[]>(
        `platform_ai_config?provider=eq.${encodeURIComponent(provider)}&is_active=eq.true&limit=1`
      );
      return rows[0] || null;
    } catch {
      return null;
    }
  },

  /**
   * Fetch active institutional assignments from Supabase.
   */
  async getAssignments(classTarget?: string): Promise<any[]> {
    try {
      let query = 'institutional_assignments?select=*&order=created_at.desc';
      if (classTarget && classTarget !== 'All Classes') {
        query += `&class_target=eq.${encodeURIComponent(classTarget)}`;
      }
      const data = await supabaseFetch<any[]>(query);
      return data;
    } catch (err) {
      console.warn('Error fetching assignments from Supabase:', err);
      return [];
    }
  },

  /**
   * Publish new assignment or Groq AI quiz to Supabase.
   */
  async createAssignment(assignment: {
    id?: string;
    title: string;
    description: string;
    class_target: string;
    class_grade?: string;
    section?: string;
    subject: string;
    assignment_type: string;
    due_date: string;
    max_marks: number;
    time_limit_minutes?: number;
    total_students?: number;
    questions?: any[];
    teacher_name?: string;
  }): Promise<any> {
    try {
      const bodyPayload: Record<string, any> = {
        title: assignment.title,
        description: assignment.description,
        class_target: assignment.class_target,
        class_grade: assignment.class_grade || assignment.class_target.split('-')[0] || '',
        section: assignment.section || assignment.class_target.split('-')[1] || '',
        subject: assignment.subject,
        assignment_type: assignment.assignment_type,
        due_date: assignment.due_date,
        max_marks: assignment.max_marks,
        time_limit_minutes: assignment.time_limit_minutes || null,
        total_students: assignment.total_students ?? 0,
        total_submissions: 0,
        evaluated_count: 0,
        status: 'ACTIVE',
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
  async extendAssignmentDueDate(assignmentId: string, newDueDate: string): Promise<boolean> {
    try {
      await supabaseFetch(
        `institutional_assignments?id=eq.${encodeURIComponent(assignmentId)}`,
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

  /**
   * Fetch student submissions from Supabase.
   */
  async getAssignmentSubmissions(assignmentId?: string): Promise<any[]> {
    try {
      let query = 'institutional_assignment_submissions?select=*&order=submitted_at.desc';
      if (assignmentId) {
        query += `&assignment_id=eq.${encodeURIComponent(assignmentId)}`;
      }
      const data = await supabaseFetch<any[]>(query);
      return data;
    } catch (err) {
      console.warn('Error fetching assignment submissions from Supabase:', err);
      return [];
    }
  },

  /**
   * Persist or update a student's assignment/test submission in Supabase.
   */
  async upsertAssignmentSubmission(payload: {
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
    selected_answers?: Record<string, number>;
    obtained_marks?: number;
    max_marks: number;
    feedback?: string;
    graded_by?: string;
    graded_at?: string;
  }): Promise<any> {
    try {
      const rows = await supabaseFetch<any[]>(
        'institutional_assignment_submissions?on_conflict=assignment_id,student_id',
        {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: {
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
            selected_answers: payload.selected_answers || {},
            obtained_marks: payload.obtained_marks ?? null,
            max_marks: payload.max_marks,
            feedback: payload.feedback || null,
            graded_by: payload.graded_by || null,
            graded_at: payload.graded_at || null,
          },
        }
      );

      // Refresh aggregate counts on institutional_assignments
      const allForAsg = await this.getAssignmentSubmissions(payload.assignment_id);
      if (allForAsg.length > 0) {
        const evalCount = allForAsg.filter((s) => s.status === 'EVALUATED').length;
        await supabaseFetch(
          `institutional_assignments?id=eq.${encodeURIComponent(payload.assignment_id)}`,
          {
            method: 'PATCH',
            body: {
              total_submissions: allForAsg.length,
              evaluated_count: evalCount,
            },
          }
        ).catch(() => {});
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
    obtainedMarks: number;
    feedback: string;
    gradedBy: string;
  }): Promise<any> {
    try {
      const rows = await supabaseFetch<any[]>(
        `institutional_assignment_submissions?id=eq.${encodeURIComponent(payload.submissionId)}`,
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
        const allForAsg = await this.getAssignmentSubmissions(payload.assignmentId);
        const evalCount = allForAsg.filter((s) => s.status === 'EVALUATED').length;
        await supabaseFetch(
          `institutional_assignments?id=eq.${encodeURIComponent(payload.assignmentId)}`,
          {
            method: 'PATCH',
            body: {
              total_submissions: allForAsg.length,
              evaluated_count: evalCount,
            },
          }
        ).catch(() => {});
      }
      return rows[0];
    } catch (err) {
      console.warn('Error grading submission in Supabase:', err);
      return null;
    }
  },

  /**
   * Record a completed Razorpay fee payment into Supabase:
   * - Inserts official receipt into institutional_fee_receipts
   * - Updates fee_amount_paid, fee_amount_due, and fee_status on institutional_students
   */
  async recordStudentFeePayment(payload: {
    student_code: string;
    student_id?: string;
    institution_id?: string;
    amount_paid: number;
    payment_mode?: string;
    transaction_id: string;
    title?: string;
    term?: string;
    breakdown?: Record<string, number>;
  }): Promise<{
    receipt: FeeReceiptRecord;
    fee_amount_paid: number;
    fee_amount_due: number;
    fee_status: 'paid' | 'partial' | 'due';
  }> {
    const todayStr = new Date().toISOString().split('T')[0];
    const yearStr = todayStr.slice(0, 4);
    const receiptNo = `REC-${yearStr}-${Math.floor(1000 + Math.random() * 9000)}`;

    // 1. Fetch current student ledger values
    const students = await supabaseFetch<
      {
        id: string;
        institution_id?: string;
        fee_amount_paid?: number;
        fee_amount_due?: number;
      }[]
    >(`institutional_students?student_code=eq.${encodeURIComponent(payload.student_code)}&limit=1`);

    const studentRow = students[0];
    const currentPaid = Number(studentRow?.fee_amount_paid ?? 0);
    const currentDue = Number(studentRow?.fee_amount_due ?? 0);
    const paidNow = Number(payload.amount_paid);

    const newPaid = Math.round((currentPaid + paidNow) * 100) / 100;
    const newDue = Math.max(0, Math.round((currentDue - paidNow) * 100) / 100);
    const newStatus: 'paid' | 'partial' | 'due' = newDue <= 0 ? 'paid' : 'partial';

    // 2. Insert receipt into institutional_fee_receipts
    const insertedReceipts = await supabaseFetch<FeeReceiptRecord[]>('institutional_fee_receipts', {
      method: 'POST',
      body: {
        institution_id: payload.institution_id || studentRow?.institution_id || null,
        student_id: payload.student_id || studentRow?.id || null,
        student_code: payload.student_code,
        receipt_number: receiptNo,
        title: payload.title || 'Academic Fee Payment (Razorpay)',
        term: payload.term || `Installment ${todayStr}`,
        payment_date: todayStr,
        payment_mode: payload.payment_mode || 'Razorpay Gateway',
        transaction_id: payload.transaction_id,
        amount_paid: paidNow,
        payment_status: 'PAID',
        breakdown: payload.breakdown || { 'Institutional Fee Payment': paidNow },
      },
    });

    // 3. Update institutional_students totals and status
    await supabaseFetch(
      `institutional_students?student_code=eq.${encodeURIComponent(payload.student_code)}`,
      {
        method: 'PATCH',
        body: {
          fee_amount_paid: newPaid,
          fee_amount_due: newDue,
          fee_status: newStatus,
          updated_at: new Date().toISOString(),
        },
      }
    );

    return {
      receipt: insertedReceipts[0],
      fee_amount_paid: newPaid,
      fee_amount_due: newDue,
      fee_status: newStatus,
    };
  },
};

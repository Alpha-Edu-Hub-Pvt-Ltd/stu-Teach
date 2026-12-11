import {
  AssignmentItem,
  assignmentRepo,
  StudentSubmission,
} from '@/features/assignments';
import { apiClient } from '@/services/api';
import { supabaseDataService } from '@/services/supabase';
import {
  ApplyLeaveRequest,
  ChangePasswordRequest,
  ChangePasswordResponse,
  CreateAssignmentRequest,
  FacultyTimetableResponse,
  LoginRequest,
  LoginResponse,
  NoticeItem,
  StudentProfile,
  StudyMaterialItem,
  StudyMaterialsResponse,
  TeacherAssignmentItem,
  TeacherDashboardResponse,
  TeacherLeaveResponse,
  TeacherPayrollResponse,
  TeacherProfile,
  TimetableResponse,
  UpdateTeacherProfileRequest,
  UploadMaterialRequest,
} from '@/types/api';

export const authService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/api/auth/login', payload);
    return res.data;
  },

  async changePassword(payload: ChangePasswordRequest): Promise<ChangePasswordResponse> {
    const res = await apiClient.post<ChangePasswordResponse>('/api/auth/change-password', {
      ...payload,
      currentPassword: payload.oldPassword,
      confirmPassword: payload.newPassword,
    });
    return res.data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/api/auth/logout');
    } catch {
      // Logout should still succeed locally even if the network call fails
    }
  },

  async requestAccountDeletion(payload: {
    email?: string;
    reason?: string;
    role?: string;
  }): Promise<{ success: boolean; requestId?: string; message?: string }> {
    const res = await apiClient.post<{
      success: boolean;
      requestId?: string;
      message?: string;
    }>('/api/auth/delete-account', payload);
    return res.data;
  },

  async refreshMobileSupabaseClaim(): Promise<string | null> {
    try {
      const res = await apiClient.get<{
        success?: boolean;
        supabaseClaimToken?: string | null;
      }>('/api/auth/mobile-claim', { timeout: 10000 });
      return res.data?.supabaseClaimToken ?? null;
    } catch {
      return null;
    }
  },

  async requestPasswordResetOtp(email: string): Promise<{
    success: boolean;
    message?: string;
    cooldownSeconds?: number;
    error?: string;
  }> {
    const res = await apiClient.post<{
      success: boolean;
      message?: string;
      cooldownSeconds?: number;
      error?: string;
    }>('/api/auth/forgot-password', { email: email.trim().toLowerCase() });
    return res.data;
  },

  async resetPasswordWithOtp(payload: {
    email: string;
    otp: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }> {
    const res = await apiClient.post<{
      success: boolean;
      message?: string;
      error?: string;
    }>('/api/auth/reset-password', {
      email: payload.email.trim().toLowerCase(),
      otp: payload.otp.trim(),
      newPassword: payload.newPassword,
      confirmPassword: payload.confirmPassword,
    });
    return res.data;
  },
};

export const studentService = {
  async getProfile(studentId: string): Promise<StudentProfile> {
    const res = await apiClient.get<{ success: boolean; student: StudentProfile }>(
      `/api/institution/students/${studentId}`
    );
    return res.data.student;
  },

  async getTimetable(): Promise<TimetableResponse> {
    // Student timetable is served by supabaseDataService.getStudentBundle().
    // Avoid hitting admin-only /api/institution/timetable (which returns 403 for STUDENT).
    return {
      success: true,
      academicYear: '',
      status: 'published',
      periodsCount: 0,
      schedule: {},
    };
  },

  async getNotices(
    institutionId?: string,
    audience?: 'STUDENT' | 'TEACHER'
  ): Promise<NoticeItem[]> {
    const dbNotices = await supabaseDataService.getNotices(
      undefined,
      institutionId,
      audience
    );
    return dbNotices.map((n) => {
      const rawPriority = String(n.priority || '').toLowerCase();
      const priority: NoticeItem['priority'] =
        rawPriority === 'high'
          ? 'High'
          : rawPriority === 'low'
            ? 'Low'
            : 'Medium';
      return {
        id: n.id,
        title: n.title,
        content: n.content,
        category: n.category || 'Academic',
        targetAudience: (n.target_audience as any) || 'all',
        priority,
        date: n.created_at ? n.created_at.split('T')[0] : '',
        createdAt: n.created_at,
        isBanner: Boolean(n.is_banner),
        bannerTitle: n.banner_title ?? null,
        bannerSubtitle: n.banner_subtitle ?? null,
        bannerTag1: n.banner_tag_1 ?? null,
        bannerTag2: n.banner_tag_2 ?? null,
        bannerTag3: n.banner_tag_3 ?? null,
      };
    });
  },

  async getAttendance(studentCode: string, institutionId?: string) {
    return supabaseDataService.getStudentAttendance(studentCode, institutionId);
  },

  async getFeeOverview(
    studentCode: string,
    classGrade?: string,
    institutionId?: string,
    studentId?: string
  ) {
    return supabaseDataService.getStudentFeeOverview(
      studentCode,
      classGrade,
      institutionId,
      studentId
    );
  },

  async getLeaves(studentCode: string, institutionId?: string, studentId?: string) {
    return supabaseDataService.getStudentLeaves(studentCode, institutionId, studentId);
  },

  async applyLeave(payload: Parameters<typeof supabaseDataService.applyStudentLeave>[0]) {
    return supabaseDataService.applyStudentLeave(payload);
  },

  async getAssignments(
    classGrade?: string,
    section?: string,
    institutionId?: string
  ): Promise<AssignmentItem[]> {
    const all = await assignmentRepo.getAssignments(institutionId);
    if (!classGrade) return all;
    return all.filter((a) => {
      const matchGrade = !classGrade || a.classGrade.toLowerCase() === classGrade.toLowerCase();
      const matchSec = !section || a.section.toLowerCase() === section.toLowerCase();
      return matchGrade && matchSec;
    });
  },

  async getSubmissions(studentId?: string): Promise<StudentSubmission[]> {
    const all = await assignmentRepo.getSubmissions();
    if (studentId) {
      return all.filter((s) => s.studentId === studentId);
    }
    return all;
  },

  async submitAssignment(
    payload: Omit<StudentSubmission, 'id' | 'submittedAt'>
  ): Promise<StudentSubmission> {
    return assignmentRepo.submitAssignment(payload);
  },
};

export const teacherService = {
  async getDashboard(teacherId: string): Promise<TeacherDashboardResponse> {
    const res = await apiClient.get<TeacherDashboardResponse>(
      `/api/teacher/dashboard?staff_id=${encodeURIComponent(teacherId)}`
    );
    return res.data;
  },

  async getProfile(teacherId: string): Promise<{ success: boolean; teacher: TeacherProfile }> {
    const res = await apiClient.get<{ success: boolean; teacher: TeacherProfile }>(
      `/api/teacher/profile?staff_id=${encodeURIComponent(teacherId)}`
    );
    return res.data;
  },

  async updateProfile(
    payload: UpdateTeacherProfileRequest
  ): Promise<{ success: boolean; teacher: TeacherProfile }> {
    const res = await apiClient.put<{ success: boolean; teacher: TeacherProfile }>(
      '/api/teacher/profile',
      payload
    );
    return res.data;
  },

  async getTimetable(teacherId: string, day?: string): Promise<FacultyTimetableResponse> {
    const dayParam = day ? `&day=${encodeURIComponent(day)}` : '';
    const res = await apiClient.get<FacultyTimetableResponse>(
      `/api/teacher/timetable?staff_id=${encodeURIComponent(teacherId)}${dayParam}`
    );
    return res.data;
  },

  async getLeave(teacherId: string): Promise<TeacherLeaveResponse> {
    const res = await apiClient.get<TeacherLeaveResponse>(
      `/api/teacher/leave?staff_id=${encodeURIComponent(teacherId)}`
    );
    return res.data;
  },

  async applyLeave(payload: ApplyLeaveRequest): Promise<{ success: boolean; message?: string }> {
    const res = await apiClient.post<{ success: boolean; message?: string }>(
      '/api/teacher/leave',
      payload
    );
    return res.data;
  },

  async getMaterials(
    filters: { class_grade?: string; section?: string; subject?: string; staff_id?: string } = {}
  ): Promise<StudyMaterialItem[]> {
    const query = new URLSearchParams();
    if (filters.class_grade) query.append('class_grade', filters.class_grade);
    if (filters.section) query.append('section', filters.section);
    if (filters.subject) query.append('subject', filters.subject);
    if (filters.staff_id) query.append('staff_id', filters.staff_id);
    const queryString = query.toString();
    const res = await apiClient.get<StudyMaterialsResponse | { materials?: StudyMaterialItem[] }>(
      `/api/teacher/materials${queryString ? `?${queryString}` : ''}`
    );
    if ('materials' in res.data && Array.isArray(res.data.materials)) {
      return res.data.materials;
    }
    return [];
  },

  async uploadMaterial(payload: UploadMaterialRequest): Promise<StudyMaterialItem> {
    const res = await apiClient.post<{ success: boolean; material: StudyMaterialItem }>(
      '/api/teacher/materials',
      payload
    );
    return res.data.material;
  },

  async getPayroll(teacherId: string): Promise<TeacherPayrollResponse> {
    const res = await apiClient.get<TeacherPayrollResponse>(
      `/api/teacher/payroll?staff_id=${encodeURIComponent(teacherId)}`
    );
    return res.data;
  },

  async getAssignments(
    _teacherId?: string,
    institutionId?: string
  ): Promise<AssignmentItem[]> {
    return assignmentRepo.getAssignments(institutionId);
  },

  async createAssignment(
    payload: Omit<AssignmentItem, 'id' | 'createdAt'>
  ): Promise<AssignmentItem> {
    return assignmentRepo.createAssignment(payload);
  },

  async getSubmissions(assignmentId?: string): Promise<StudentSubmission[]> {
    return assignmentRepo.getSubmissions(assignmentId);
  },

  async extendAssignmentDueDate(assignmentId: string, newDueDate: string): Promise<void> {
    return assignmentRepo.extendDueDate(assignmentId, newDueDate);
  },

  async gradeSubmission(payload: {
    submissionId: string;
    obtainedMarks: number;
    feedback: string;
    gradedBy: string;
  }): Promise<StudentSubmission> {
    return assignmentRepo.gradeSubmission(
      payload.submissionId,
      payload.obtainedMarks,
      payload.feedback,
      payload.gradedBy
    );
  },
};

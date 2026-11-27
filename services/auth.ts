import { apiClient } from '@/services/api';
import {
  ChangePasswordRequest,
  ChangePasswordResponse,
  CreateAssignmentRequest,
  LoginRequest,
  LoginResponse,
  NoticeItem,
  StudentProfile,
  SubmitMarksRequest,
  TeacherAssignmentItem,
  TeacherDashboardResponse,
  TimetableResponse,
} from '@/types/api';

export const authService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/api/auth/login', payload);
    return res.data;
  },

  async changePassword(payload: ChangePasswordRequest): Promise<ChangePasswordResponse> {
    const res = await apiClient.post<ChangePasswordResponse>('/api/auth/change-password', payload);
    return res.data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/api/auth/logout');
    } catch {
      // Logout should still succeed locally even if the network call fails
    }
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
    const res = await apiClient.get<TimetableResponse>('/api/institution/timetable');
    return res.data;
  },

  async getNotices(): Promise<NoticeItem[]> {
    const res = await apiClient.get<{ success: boolean; notices: NoticeItem[] }>(
      '/api/institution/notices'
    );
    return res.data.notices;
  },

  async getReportCard(studentId: string): Promise<unknown> {
    const res = await apiClient.get(
      `/api/institution/results/report-card?student_id=${encodeURIComponent(studentId)}`
    );
    return res.data;
  },
};

export const teacherService = {
  async getDashboard(teacherId: string): Promise<TeacherDashboardResponse> {
    const res = await apiClient.get<TeacherDashboardResponse>(
      `/api/teacher/dashboard?staff_id=${encodeURIComponent(teacherId)}`
    );
    return res.data;
  },

  async getAssignments(teacherId: string): Promise<TeacherAssignmentItem[]> {
    const res = await apiClient.get<
      { success?: boolean; assignments?: TeacherAssignmentItem[] } | TeacherAssignmentItem[]
    >(`/api/teacher/assignments?teacher_id=${encodeURIComponent(teacherId)}`);
    if (Array.isArray(res.data)) {
      return res.data;
    }
    return res.data?.assignments ?? [];
  },

  async createAssignment(payload: CreateAssignmentRequest): Promise<unknown> {
    const res = await apiClient.post('/api/teacher/assignments', payload);
    return res.data;
  },

  async submitMarks(payload: SubmitMarksRequest): Promise<unknown> {
    const res = await apiClient.post('/api/institution/results/marks', payload);
    return res.data;
  },
};

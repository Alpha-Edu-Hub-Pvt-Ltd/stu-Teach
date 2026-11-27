import { apiClient } from '@/services/api';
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
  SubmitMarksRequest,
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

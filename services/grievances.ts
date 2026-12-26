import { apiClient } from '@/services/api';

export type GrievanceCategory =
  | 'ACADEMICS'
  | 'FEES'
  | 'EXAMS'
  | 'TRANSPORT'
  | 'FACILITY'
  | 'SAFETY'
  | 'OTHER';

export type GrievancePriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type GrievanceStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'AWAITING_USER'
  | 'FORWARDED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED';

export interface GrievanceMessage {
  id: string;
  ticket_id: string;
  sender_role: string;
  sender_id?: string | null;
  sender_name?: string | null;
  body: string;
  is_internal_note?: boolean;
  created_at: string;
}

export interface GrievanceTicket {
  id: string;
  institution_id: string;
  ticket_number: string;
  reporter_type: string;
  reporter_id: string;
  reporter_name?: string | null;
  reporter_code?: string | null;
  student_id?: string | null;
  class_id?: string | null;
  class_grade?: string | null;
  section?: string | null;
  class_label?: string | null;
  homeroom_teacher_id?: string | null;
  homeroom_teacher_name?: string | null;
  category: GrievanceCategory | string;
  priority: GrievancePriority | string;
  assigned_department_role: string;
  target_department_role: string;
  assigned_staff_id?: string | null;
  is_anonymous?: boolean;
  forwarded_by_teacher?: boolean;
  forwarded_at?: string | null;
  subject: string;
  description: string;
  status: GrievanceStatus | string;
  sla_due_at?: string | null;
  resolved_at?: string | null;
  rating?: number | null;
  rating_feedback?: string | null;
  created_at: string;
  updated_at: string;
  message_count?: number;
  messages?: GrievanceMessage[];
}

export const grievancesService = {
  async getStudentTickets(): Promise<GrievanceTicket[]> {
    const res = await apiClient.get<{ success: boolean; tickets?: GrievanceTicket[] }>(
      '/api/student/tickets'
    );
    return Array.isArray(res.data?.tickets) ? res.data.tickets : [];
  },

  async createStudentTicket(payload: {
    subject: string;
    description: string;
    category: GrievanceCategory;
    priority: GrievancePriority;
    is_anonymous?: boolean;
  }): Promise<GrievanceTicket> {
    const res = await apiClient.post<{ success: boolean; ticket: GrievanceTicket }>(
      '/api/student/tickets',
      payload
    );
    return res.data.ticket;
  },

  async getTeacherTickets(status?: string): Promise<GrievanceTicket[]> {
    const res = await apiClient.get<{ success: boolean; tickets?: GrievanceTicket[] }>(
      '/api/institution/tickets',
      status && status !== 'ALL' ? { params: { status } } : undefined
    );
    return Array.isArray(res.data?.tickets) ? res.data.tickets : [];
  },

  async getTicketThread(
    ticketId: string
  ): Promise<{ ticket: GrievanceTicket; messages: GrievanceMessage[] }> {
    const res = await apiClient.get<{
      success: boolean;
      ticket: GrievanceTicket;
      messages?: GrievanceMessage[];
    }>(`/api/institution/tickets/${ticketId}`);
    return {
      ticket: res.data.ticket,
      messages: Array.isArray(res.data?.messages) ? res.data.messages : [],
    };
  },

  async replyToTicket(
    ticketId: string,
    payload: { body: string; status?: GrievanceStatus }
  ): Promise<GrievanceTicket> {
    const res = await apiClient.patch<{ success: boolean; ticket: GrievanceTicket }>(
      `/api/institution/tickets/${ticketId}`,
      { action: 'reply', ...payload }
    );
    return res.data.ticket;
  },

  async forwardTicket(ticketId: string, note?: string): Promise<GrievanceTicket> {
    const res = await apiClient.patch<{ success: boolean; ticket: GrievanceTicket }>(
      `/api/institution/tickets/${ticketId}`,
      { action: 'forward', note }
    );
    return res.data.ticket;
  },

  async updateTicketStatus(
    ticketId: string,
    status: GrievanceStatus
  ): Promise<GrievanceTicket> {
    const res = await apiClient.patch<{ success: boolean; ticket: GrievanceTicket }>(
      `/api/institution/tickets/${ticketId}`,
      { action: 'status', status }
    );
    return res.data.ticket;
  },

  async rateTicket(
    ticketId: string,
    rating: number,
    rating_feedback?: string
  ): Promise<GrievanceTicket> {
    const res = await apiClient.patch<{ success: boolean; ticket: GrievanceTicket }>(
      `/api/institution/tickets/${ticketId}`,
      { action: 'rate', rating, rating_feedback }
    );
    return res.data.ticket;
  },
};

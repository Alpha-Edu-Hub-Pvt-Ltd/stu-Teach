import { apiClient } from '@/services/api';

export interface RfidPunchLog {
  id: string;
  card_uid: string;
  holder_type: string;
  holder_id: string;
  holder_name?: string | null;
  holder_code?: string | null;
  source?: string | null;
  location?: string | null;
  direction?: string | null;
  punched_at: string;
}

export interface RfidPunchResponse {
  success: boolean;
  debounced?: boolean;
  message?: string;
  punch?: RfidPunchLog;
  holder?: {
    type: string;
    id: string;
    name: string;
    code: string;
  };
  error?: string;
}

export const rfidService = {
  async getTodayPunches(dateYmd: string): Promise<RfidPunchLog[]> {
    const res = await apiClient.get<{ success: boolean; punches?: RfidPunchLog[] }>(
      '/api/institution/rfid/punch',
      { params: { date: dateYmd } }
    );
    return Array.isArray(res.data?.punches) ? res.data.punches : [];
  },

  async punchCard(cardUid: string, location = 'Homeroom'): Promise<RfidPunchResponse> {
    const res = await apiClient.post<RfidPunchResponse>('/api/institution/rfid/punch', {
      card_uid: cardUid,
      source: 'NFC_KIOSK',
      location,
      direction: 'IN',
    });
    return res.data;
  },

  async deletePunch(punchId: string): Promise<void> {
    await apiClient.delete('/api/institution/rfid/punch', { params: { id: punchId } });
  },
};

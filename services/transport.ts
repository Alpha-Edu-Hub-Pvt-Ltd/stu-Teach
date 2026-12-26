import { apiClient } from '@/services/api';
import { BusTripItem, DriverBusItem } from '@/types/api';

export interface ConductorBusesResponse {
  success: boolean;
  buses?: DriverBusItem[];
  error?: string;
}

export type ConductorActionType = 'start_trip' | 'checkpoint' | 'end_trip' | 'sos';

export interface ConductorActionPayload {
  action: ConductorActionType;
  bus_id: string;
  route_id?: string | null;
  trip_type?: 'MORNING_PICKUP' | 'AFTERNOON_DROP';
  checkpoint_name?: string;
  notes?: string;
}

export interface ConductorActionResponse {
  success: boolean;
  trip?: BusTripItem | null;
  error?: string;
}

export const transportService = {
  async getConductorBuses(): Promise<DriverBusItem[]> {
    const res = await apiClient.get<ConductorBusesResponse>('/api/transport/conductor');
    return Array.isArray(res.data?.buses) ? res.data.buses : [];
  },

  async performConductorAction(
    payload: ConductorActionPayload
  ): Promise<BusTripItem | null> {
    const res = await apiClient.post<ConductorActionResponse>(
      '/api/transport/conductor',
      payload
    );
    return res.data?.trip ?? null;
  },
};

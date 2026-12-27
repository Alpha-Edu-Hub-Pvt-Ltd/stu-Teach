import { apiClient } from '@/services/api';
import { BusStopItem, BusTripItem, DriverBusItem } from '@/types/api';

export interface ConductorBusesResponse {
  success: boolean;
  institutionName?: string | null;
  buses?: DriverBusItem[];
  myTrips?: BusTripItem[];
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

export interface StudentTransportDetails {
  pickup_stop_name?: string | null;
  drop_stop_name?: string | null;
  route_id?: string | null;
  route_name?: string | null;
  stops?: Array<BusStopItem | string>;
  monthly_transport_fee?: number | string | null;
  bus_id?: string | null;
  bus_number?: string | null;
  registration_plate?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  conductor_name?: string | null;
}

export interface StudentTransportResponse {
  success: boolean;
  assigned: boolean;
  transport: StudentTransportDetails | null;
  activeTrip: BusTripItem | null;
}

export const transportService = {
  async getStudentTransport(): Promise<StudentTransportResponse> {
    const res = await apiClient.get<StudentTransportResponse>('/api/student/transport');
    return {
      success: res.data?.success !== false,
      assigned: Boolean(res.data?.assigned && res.data?.transport),
      transport: res.data?.transport ?? null,
      activeTrip: res.data?.activeTrip ?? null,
    };
  },
  async getConductorData(): Promise<{
    institutionName: string | null;
    buses: DriverBusItem[];
    myTrips: BusTripItem[];
  }> {
    const res = await apiClient.get<ConductorBusesResponse>('/api/transport/conductor');
    return {
      institutionName: res.data?.institutionName ?? null,
      buses: Array.isArray(res.data?.buses) ? res.data.buses : [],
      myTrips: Array.isArray(res.data?.myTrips) ? res.data.myTrips : [],
    };
  },

  async getConductorBuses(): Promise<DriverBusItem[]> {
    const data = await transportService.getConductorData();
    return data.buses;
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

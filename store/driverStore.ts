import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { registerSessionCleanup } from '@/store/authStore';

const DRIVER_SELECTION_KEY = 'alpha_driver_bus_selection_v1';

interface DriverState {
  selectedBusId: string | null;
  selectedRouteId: string | null;
  hydrated: boolean;
  hydrateSelection: () => Promise<void>;
  selectBus: (busId: string | null, routeId?: string | null) => Promise<void>;
  selectRoute: (routeId: string | null) => Promise<void>;
  clearSelection: () => Promise<void>;
}

export const useDriverStore = create<DriverState>((set, get) => ({
  selectedBusId: null,
  selectedRouteId: null,
  hydrated: false,

  hydrateSelection: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(DRIVER_SELECTION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { busId?: string | null; routeId?: string | null };
        set({
          selectedBusId: parsed?.busId ?? null,
          selectedRouteId: parsed?.routeId ?? null,
          hydrated: true,
        });
        return;
      }
    } catch {
      // Ignore storage read errors
    }
    set({ hydrated: true });
  },

  selectBus: async (busId, routeId = null) => {
    set({ selectedBusId: busId, selectedRouteId: routeId, hydrated: true });
    try {
      if (!busId) {
        await AsyncStorage.removeItem(DRIVER_SELECTION_KEY);
      } else {
        await AsyncStorage.setItem(
          DRIVER_SELECTION_KEY,
          JSON.stringify({ busId, routeId })
        );
      }
    } catch {
      // Ignore storage write errors
    }
  },

  selectRoute: async (routeId) => {
    const busId = get().selectedBusId;
    set({ selectedRouteId: routeId });
    if (!busId) return;
    try {
      await AsyncStorage.setItem(
        DRIVER_SELECTION_KEY,
        JSON.stringify({ busId, routeId })
      );
    } catch {
      // Ignore storage write errors
    }
  },

  clearSelection: async () => {
    set({ selectedBusId: null, selectedRouteId: null, hydrated: false });
    try {
      await AsyncStorage.removeItem(DRIVER_SELECTION_KEY);
    } catch {
      // Ignore cleanup errors
    }
  },
}));

registerSessionCleanup(() => useDriverStore.getState().clearSelection());

import { create } from 'zustand';

interface ToastState {
  visible: boolean;
  message: string;
  show: (message: string, durationMs?: number) => void;
  hide: () => void;
}

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  visible: false,
  message: '',
  show: (message: string, durationMs = 2600) => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    set({ visible: true, message });
    hideTimer = setTimeout(() => {
      hideTimer = null;
      set({ visible: false });
    }, durationMs);
  },
  hide: () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    set({ visible: false });
  },
}));

/**
 * Displays a non-blocking success toast banner at the top of the app.
 */
export function showSuccessToast(message: string, durationMs = 2600): void {
  useToastStore.getState().show(message, durationMs);
}

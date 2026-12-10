import { create } from 'zustand';

export interface AppDialogButton {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export type AppDialogVariant = 'info' | 'success' | 'warning' | 'danger';

interface DialogState {
  visible: boolean;
  title: string;
  message: string;
  buttons: AppDialogButton[];
  variant: AppDialogVariant;
  modalHostCount: number;
  registerModalHost: () => () => void;
  show: (
    title: string,
    message?: string,
    buttons?: AppDialogButton[],
    variant?: AppDialogVariant
  ) => void;
  hide: () => void;
}

function inferDialogVariant(
  title: string,
  buttons?: AppDialogButton[]
): AppDialogVariant {
  const lower = title.toLowerCase();
  if (
    buttons?.some((b) => b.style === 'destructive') ||
    /error|failed|cannot|delete|abandon|discard/.test(lower)
  ) {
    return 'danger';
  }
  if (
    /published|saved|successful|success|logged|sent|submitted|recorded/.test(lower)
  ) {
    return 'success';
  }
  if (
    /required|invalid|validation|locked|pending|expired|nothing|notice|unavailable|select/.test(
      lower
    )
  ) {
    return 'warning';
  }
  return 'info';
}

export const useDialogStore = create<DialogState>((set) => ({
  visible: false,
  title: '',
  message: '',
  buttons: [],
  variant: 'info',
  modalHostCount: 0,
  registerModalHost: () => {
    set((s) => ({ modalHostCount: s.modalHostCount + 1 }));
    return () => {
      set((s) => ({ modalHostCount: Math.max(0, s.modalHostCount - 1) }));
    };
  },
  show: (title, message = '', buttons, variant) => {
    const normalizedButtons: AppDialogButton[] =
      buttons && buttons.length > 0 ? buttons : [{ text: 'OK', style: 'default' }];
    set({
      visible: true,
      title,
      message,
      buttons: normalizedButtons,
      variant: variant ?? inferDialogVariant(title, normalizedButtons),
    });
  },
  hide: () => set({ visible: false }),
}));

/**
 * Displays a clean themed confirmation or notification dialog matching the app UI.
 */
export function showAppAlert(
  title: string,
  message?: string,
  buttons?: AppDialogButton[],
  variant?: AppDialogVariant
): void {
  useDialogStore.getState().show(title, message, buttons, variant);
}

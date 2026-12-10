import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export type HapticType =
  | 'selection'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'success'
  | 'warning'
  | 'error';

/**
 * Resilient, high-performance haptics engine for iOS and Android.
 * Gracefully no-ops on web or unsupported devices without throwing.
 */
class HapticsService {
  // Click/tap vibrations disabled app-wide for a quieter, non-intrusive experience.
  private isAvailable = false;

  /**
   * Ultra-fast, subtle selection click (for segmented tabs, radio options, toggles)
   */
  selection = async () => {
    if (!this.isAvailable) return;
    try {
      await Haptics.selectionAsync();
    } catch {
      // Ignored for environments without haptics
    }
  };

  /**
   * Physical impact pulse for tactile button presses
   */
  impact = async (style: 'light' | 'medium' | 'heavy' = 'light') => {
    if (!this.isAvailable) return;
    try {
      const impactStyle =
        style === 'heavy'
          ? Haptics.ImpactFeedbackStyle.Heavy
          : style === 'medium'
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light;
      await Haptics.impactAsync(impactStyle);
    } catch {
      // Ignored
    }
  };

  /**
   * Positive reinforcement notification (successful save, task submission, verification)
   */
  success = async () => {
    if (!this.isAvailable) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // Ignored
    }
  };

  /**
   * Caution / alert pulse
   */
  warning = async () => {
    if (!this.isAvailable) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch {
      // Ignored
    }
  };

  /**
   * Error / rejection vibration
   */
  error = async () => {
    if (!this.isAvailable) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // Ignored
    }
  };

  /**
   * Trigger by name
   */
  trigger = (type: HapticType = 'light') => {
    switch (type) {
      case 'selection':
        return this.selection();
      case 'light':
      case 'medium':
      case 'heavy':
        return this.impact(type);
      case 'success':
        return this.success();
      case 'warning':
        return this.warning();
      case 'error':
        return this.error();
    }
  };
}

export const haptics = new HapticsService();

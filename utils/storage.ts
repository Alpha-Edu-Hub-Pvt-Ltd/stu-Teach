import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Platform-safe secure key-value storage wrapper.
 * Uses Expo SecureStore on iOS/Android and sessionStorage (non-persistent across browser closes) on web.
 */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
      } catch {
        return null;
      }
    }
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(key, value);
        }
      } catch {
        // Ignore storage quota errors on web
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(key);
        }
      } catch {
        // Ignore
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

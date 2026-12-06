import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { secureStorage } from '@/utils/storage';

const BIOMETRIC_KEY_PREFIX = 'alpha_edu_biometric_lock_';

function getKey(userId?: string): string {
  const safeId = (userId || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${BIOMETRIC_KEY_PREFIX}${safeId}`;
}

export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export async function getBiometricLockEnabled(userId?: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const val = await secureStorage.getItem(getKey(userId));
    return val === '1';
  } catch {
    return false;
  }
}

export async function setBiometricLockEnabled(
  enabled: boolean,
  userId?: string
): Promise<void> {
  try {
    if (enabled) {
      await secureStorage.setItem(getKey(userId), '1');
    } else {
      await secureStorage.removeItem(getKey(userId));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Alpha Edu Hub'
): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use Device Passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

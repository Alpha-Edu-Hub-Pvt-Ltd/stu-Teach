import Constants from 'expo-constants';
import { Platform } from 'react-native';

type NfcManagerModule = typeof import('react-native-nfc-manager');

let cachedNfcModule: NfcManagerModule | null | undefined;

function isExpoGoClient(): boolean {
  return (
    Constants.appOwnership === 'expo' ||
    (Constants.executionEnvironment as string | undefined) === 'storeClient' ||
    Boolean((Constants as { expoGoConfig?: unknown }).expoGoConfig)
  );
}

function getNfcModule(): NfcManagerModule | null {
  if (Platform.OS === 'web' || isExpoGoClient()) {
    return null;
  }
  if (cachedNfcModule !== undefined) {
    return cachedNfcModule;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedNfcModule = require('react-native-nfc-manager') as NfcManagerModule;
    return cachedNfcModule;
  } catch {
    cachedNfcModule = null;
    return null;
  }
}

export async function checkNfcAvailability(): Promise<{
  supported: boolean;
  enabled: boolean;
  reason?: string;
}> {
  if (isExpoGoClient()) {
    return { supported: false, enabled: false, reason: 'Expo Go does not support NFC' };
  }
  const mod = getNfcModule();
  if (!mod?.default) {
    return { supported: false, enabled: false, reason: 'NFC native module not in build' };
  }
  try {
    let supported = false;
    try {
      supported = await mod.default.isSupported();
    } catch {
      await new Promise((r) => setTimeout(r, 180));
      supported = await mod.default.isSupported();
    }
    if (!supported) {
      return { supported: false, enabled: false, reason: 'Device hardware lacks NFC' };
    }
    await mod.default.start();
    const enabled = await mod.default.isEnabled();
    return { supported: true, enabled };
  } catch (err) {
    return {
      supported: false,
      enabled: false,
      reason: err instanceof Error ? err.message : 'NFC init failed',
    };
  }
}

export async function startNfcTagSession(
  onTagDiscovered: (uid: string) => void
): Promise<() => Promise<void>> {
  const mod = getNfcModule();
  if (!mod?.default) return async () => {};
  const NfcManager = mod.default;
  const { NfcEvents } = mod;

  await NfcManager.start();
  NfcManager.setEventListener(NfcEvents.DiscoverTag, (tag: { id?: string | number[] }) => {
    const rawId = tag?.id;
    let uid = '';
    if (typeof rawId === 'string') {
      uid = rawId.trim().toUpperCase();
    } else if (Array.isArray(rawId)) {
      uid = rawId.map((b) => Number(b).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    if (uid) {
      onTagDiscovered(uid);
    }
  });
  await NfcManager.registerTagEvent();

  return async () => {
    try {
      NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
      await NfcManager.unregisterTagEvent();
    } catch {
      // Ignore teardown errors
    }
  };
}

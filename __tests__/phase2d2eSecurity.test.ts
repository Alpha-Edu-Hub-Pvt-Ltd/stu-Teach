import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearAllLocalCache,
  decryptLocalPayload,
  encryptLocalPayload,
} from '@/utils/localCache';
import {
  OfflineQueueFullError,
  clearOfflineQueue,
  enqueueOfflineMutation,
  readOfflineQueue,
  setOfflineQueueScope,
} from '@/utils/offlineQueue';
import { apiClient, reportMobileCrash } from '@/services/api';

describe('Phase 2D+2E + Phase 3 Mobile Security Hardening (AEAD, Queue Preservation, L5)', () => {
  beforeEach(async () => {
    await clearAllLocalCache();
    setOfflineQueueScope('tenant-1', 'user-1');
    await clearOfflineQueue();
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  test('AEAD: encryptLocalPayload uses @noble/ciphers XChaCha20-Poly1305 (v4) and rejects tampering', async () => {
    const plaintext = JSON.stringify({ student: 'Synthetic A', marks: 95 });
    const encrypted = await encryptLocalPayload(plaintext);
    expect(encrypted).toMatch(/^v4:[0-9a-f]{48}:[0-9a-f]+$/);
    expect(encrypted).not.toContain('Synthetic A');

    const decrypted = await decryptLocalPayload(encrypted);
    expect(decrypted).toBe(plaintext);

    // Flip one hex nibble in ciphertext/tag to verify Poly1305 rejects tampering
    const parts = encrypted.split(':');
    const tamperedSealed = (parts[2][0] === 'a' ? 'b' : 'a') + parts[2].slice(1);
    expect(await decryptLocalPayload(`${parts[0]}:${parts[1]}:${tamperedSealed}`)).toBeNull();
  });

  test('OfflineQueue: encrypts at rest, isolates users, preserves pending work across logout, and deduplicates', async () => {
    setOfflineQueueScope('tenant-1', 'user-1');
    const mutation = {
      type: 'APPLY_STUDENT_LEAVE' as const,
      payload: {
        institution_id: 'tenant-1',
        student_id: 'user-1',
        student_name: 'Alice Secret',
        from_date: '2026-12-23',
        to_date: '2026-12-24',
        reason: 'Medical leave private',
      } as any,
    };

    const count1 = await enqueueOfflineMutation(mutation);
    expect(count1).toBe(1);

    // Duplicate enqueue must not create duplicate entries
    const countDup = await enqueueOfflineMutation(mutation);
    expect(countDup).toBe(1);

    const storedRaw = await AsyncStorage.getItem('alpha_eduhub_offline_write_queue_v2:tenant-1:user-1');
    expect(storedRaw).toMatch(/^v4:[0-9a-f]{48}:[0-9a-f]+$/);
    expect(storedRaw).not.toContain('Alice Secret');
    expect(storedRaw).not.toContain('Medical leave private');

    // Simulate logout: clear read cache & reset scope, then log in as user-2
    await clearAllLocalCache();
    setOfflineQueueScope('tenant-1', 'user-2');
    expect(await readOfflineQueue()).toEqual([]);

    // Log back in as user-1: pending encrypted queue MUST still be readable & intact
    setOfflineQueueScope('tenant-1', 'user-1');
    const items = await readOfflineQueue();
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe('APPLY_STUDENT_LEAVE');
  });

  test('OfflineQueue: throws OfflineQueueFullError instead of silently dropping pending submissions at cap (100)', async () => {
    setOfflineQueueScope('tenant-cap', 'user-cap');
    for (let i = 0; i < 100; i++) {
      await enqueueOfflineMutation({
        type: 'CREATE_LESSON_LOG',
        payload: {
          institution_id: 'tenant-cap',
          subject: 'Math',
          chapter_title: `Lesson ${i}`,
        } as any,
      });
    }
    await expect(
      enqueueOfflineMutation({
        type: 'CREATE_LESSON_LOG',
        payload: {
          institution_id: 'tenant-cap',
          subject: 'Math',
          chapter_title: 'Lesson 100 overflow',
        } as any,
      })
    ).rejects.toThrow(OfflineQueueFullError);

    expect(await readOfflineQueue()).toHaveLength(100);
  });

  test('L5: reportMobileCrash scrubs tokens, JWTs, emails, passwords, and phone numbers', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValue({ data: { success: true } } as any);

    await reportMobileCrash({
      message:
        'Auth failed with Bearer secretToken123 for alice@school.edu phone +91 9876543210 password=MySecretPass',
      stack: 'at login eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456',
      screen: 'LoginScreen',
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const body = postSpy.mock.calls[0][1] as { message: string; stack: string };
    expect(body.message).not.toContain('secretToken123');
    expect(body.message).not.toContain('alice@school.edu');
    expect(body.message).not.toContain('9876543210');
    expect(body.message).not.toContain('MySecretPass');
    expect(body.stack).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(body.message).toContain('[REDACTED]');
    expect(body.stack).toContain('[REDACTED_JWT]');
  });
});

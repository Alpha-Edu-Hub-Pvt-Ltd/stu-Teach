/// <reference types="jest" />
import { apiClient, getApiErrorMessage, getRetryAfterSeconds } from '@/services/api';
import { authService } from '@/services/auth';
import { generate10McqsWithGroq } from '@/services/groq';
import { dispatchPushNotification } from '@/services/notifications';
import {
  createRazorpayOrderSession,
  verifyRazorpayOrderPayment,
} from '@/services/razorpay';
import {
  extractR2ObjectKey,
  resolveDownloadableFileUrl,
  resolveR2ContentType,
  uploadFileToR2,
} from '@/services/storage';

jest.mock('expo-constants', () => ({
  appOwnership: 'standalone',
  expoConfig: { version: '1.0.0', extra: { eas: { projectId: 'eas-1' } } },
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
}));

describe('razorpay service proxy', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects payment amounts below 1 rupee before making network calls', async () => {
    await expect(
      createRazorpayOrderSession({
        amountInRupees: 0.5,
        studentName: 'Student',
        studentCode: 'STU-1',
        classGrade: '10-A',
        email: 's@alphaeduhub.in',
        phone: '9999999999',
      })
    ).rejects.toThrow('Minimum payable amount via Razorpay is ₹1.');
  });

  it('creates and verifies Razorpay orders via authenticated API routes', async () => {
    const postSpy = jest
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: {
          success: true,
          orderId: 'order_123',
          keyId: 'rzp_test_123',
          amountPaise: 250000,
          amountInRupees: 2500,
          currency: 'INR',
          schoolName: 'Alpha Academy',
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          isPaid: true,
          status: 'captured',
          paymentId: 'pay_999',
          amountPaidInRupees: 2500,
        },
      });

    const session = await createRazorpayOrderSession({
      amountInRupees: 2500,
      studentName: 'Aarav',
      studentCode: 'STU-101',
      classGrade: '10-A',
      email: 'aarav@alphaeduhub.in',
      phone: '9999999999',
    });
    expect(session.orderId).toBe('order_123');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/student/fees/razorpay/create-order',
      expect.any(Object),
      { timeout: 20000 }
    );

    const verified = await verifyRazorpayOrderPayment({
      razorpayOrderId: 'order_123',
      razorpayPaymentId: 'pay_999',
      razorpaySignature: 'sig_abc',
      studentCode: 'STU-101',
    });
    expect(verified.isPaid).toBe(true);
    expect(verified.paymentId).toBe('pay_999');
  });
});

describe('groq AI service proxy & notifications dispatch', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back cleanly to 10 structured MCQs when AI backend fails', async () => {
    jest.spyOn(apiClient, 'post').mockRejectedValueOnce(new Error('Network down'));

    const res = await generate10McqsWithGroq({
      topic: 'Quadratic Equations',
      subject: 'Mathematics',
      difficulty: 'Medium',
    });

    expect(res.source).toBe('CURRICULUM_ENGINE');
    expect(res.questions).toHaveLength(10);
    expect(res.questions[0].options).toHaveLength(4);
  });

  it('dispatches push notification payload cleanly and ignores blank titles', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValue({ data: { success: true } });

    await dispatchPushNotification({
      institutionId: 'inst-1',
      title: '   ',
      body: 'Ignored',
      category: 'circular',
    });
    expect(postSpy).not.toHaveBeenCalled();

    await dispatchPushNotification({
      institutionId: 'inst-1',
      title: 'Exam Datesheet Live',
      body: 'Term 1 timetable published',
      category: 'exam',
    });
    expect(postSpy).toHaveBeenCalledWith(
      '/api/notifications/dispatch',
      expect.objectContaining({ title: 'Exam Datesheet Live', category: 'exam' }),
      { timeout: 8000 }
    );
  });

  it('normalizes email and calls forgot-password and reset-password endpoints', async () => {
    const postSpy = jest
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { success: true, message: 'OTP sent', cooldownSeconds: 60 } })
      .mockResolvedValueOnce({ data: { success: true, message: 'Password reset complete' } });

    const otpRes = await authService.requestPasswordResetOtp('  Student@AlphaEduHub.edu ');
    expect(otpRes.success).toBe(true);
    expect(otpRes.cooldownSeconds).toBe(60);
    expect(postSpy).toHaveBeenNthCalledWith(1, '/api/auth/forgot-password', {
      email: 'student@alphaeduhub.edu',
    });

    const resetRes = await authService.resetPasswordWithOtp({
      email: '  Student@AlphaEduHub.edu ',
      otp: ' 123456 ',
      newPassword: 'StrongPass1!',
      confirmPassword: 'StrongPass1!',
    });
    expect(resetRes.success).toBe(true);
    expect(postSpy).toHaveBeenNthCalledWith(2, '/api/auth/reset-password', {
      email: 'student@alphaeduhub.edu',
      otp: '123456',
      newPassword: 'StrongPass1!',
      confirmPassword: 'StrongPass1!',
    });
  });

  it('treats QStash queued push broadcasts as accepted dispatch without requiring sent > 0', async () => {
    jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        queued: true,
        messageId: 'qstash_msg_1',
        sent: 0,
        skipped: 0,
      },
    });

    const result = await dispatchPushNotification({
      institutionId: 'inst-1',
      title: 'Holiday Notice',
      body: 'School closed tomorrow',
      category: 'circular',
    });

    expect(result).toEqual({
      success: true,
      queued: true,
      messageId: 'qstash_msg_1',
      sent: 0,
      skipped: 0,
    });
  });

  it('extracts 429 Retry-After delays and maps WAF/503 HTTP errors cleanly', () => {
    const rateLimitErr = {
      isAxiosError: true,
      response: {
        status: 429,
        headers: { 'retry-after': '12' },
        data: '<html>cloudflare rate limit</html>',
      },
    };
    expect(getRetryAfterSeconds(rateLimitErr)).toBe(12);
    expect(getApiErrorMessage(rateLimitErr)).toContain('Too many attempts');

    const busyErr = {
      isAxiosError: true,
      response: { status: 503, headers: {}, data: null },
    };
    expect(getApiErrorMessage(busyErr)).toContain('temporarily busy');
  });

  it('uploads via Cloudflare R2 presigned PUT storing key and resolves presigned GET download URLs', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        uploadUrl: 'https://account.r2.cloudflarestorage.com/alpha-eduhub-storage/institutions/inst-1/documents/1-notes.pdf?X-Amz-Signature=sig',
        key: 'institutions/inst-1/documents/1-notes.pdf',
        publicUrl: null,
        expiresInSeconds: 600,
      },
    });
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        downloadUrl: 'https://account.r2.cloudflarestorage.com/alpha-eduhub-storage/institutions/inst-1/documents/1-notes.pdf?X-Amz-Signature=dl',
        key: 'institutions/inst-1/documents/1-notes.pdf',
        expiresInSeconds: 900,
      },
    });

    const originalFetch = globalThis.fetch;
    const mockBlob = { size: 12, type: 'application/pdf' };
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, blob: async () => mockBlob })
      .mockResolvedValueOnce({ ok: true });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      expect(resolveR2ContentType('photo.jpg')).toBe('image/jpeg');
      expect(extractR2ObjectKey('institutions/inst-1/documents/1-notes.pdf')).toBe(
        'institutions/inst-1/documents/1-notes.pdf'
      );

      const uploadRes = await uploadFileToR2({
        uri: 'file:///cache/notes.pdf',
        fileName: 'notes.pdf',
        mimeType: 'application/pdf',
        folder: 'documents',
        institutionId: 'inst-1',
      });

      expect(postSpy).toHaveBeenCalledWith('/api/storage/presign', {
        folder: 'documents',
        filename: 'notes.pdf',
        contentType: 'application/pdf',
        institutionId: 'inst-1',
      });
      expect(fetchMock).toHaveBeenNthCalledWith(1, 'file:///cache/notes.pdf');
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('X-Amz-Signature=sig'),
        expect.objectContaining({
          method: 'PUT',
          headers: { 'Content-Type': 'application/pdf' },
          body: mockBlob,
        })
      );
      expect(uploadRes.key).toBe('institutions/inst-1/documents/1-notes.pdf');

      const signedDownloadUrl = await resolveDownloadableFileUrl(uploadRes.key);
      expect(getSpy).toHaveBeenCalledWith('/api/storage/presign', {
        params: { key: 'institutions/inst-1/documents/1-notes.pdf' },
      });
      expect(signedDownloadUrl).toContain('X-Amz-Signature=dl');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

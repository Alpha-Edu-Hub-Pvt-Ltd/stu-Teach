/// <reference types="jest" />
import { apiClient } from '@/services/api';
import { authService } from '@/services/auth';
import { generate10McqsWithGroq } from '@/services/groq';
import { dispatchPushNotification } from '@/services/notifications';
import {
  createRazorpayPaymentSession,
  verifyRazorpayPaymentSession,
} from '@/services/razorpay';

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
      createRazorpayPaymentSession({
        amountInRupees: 0.5,
        studentName: 'Student',
        studentCode: 'STU-1',
        classGrade: '10-A',
        email: 's@alphaeduhub.in',
        phone: '9999999999',
      })
    ).rejects.toThrow('Minimum payable amount via Razorpay is ₹1.');
  });

  it('creates and verifies hosted payment links via authenticated API routes', async () => {
    const postSpy = jest
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        data: {
          success: true,
          paymentLinkId: 'plink_123',
          shortUrl: 'https://rzp.io/i/test',
          amountInRupees: 2500,
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          isPaid: true,
          status: 'paid',
          paymentId: 'pay_999',
          amountPaidInRupees: 2500,
        },
      });

    const session = await createRazorpayPaymentSession({
      amountInRupees: 2500,
      studentName: 'Aarav',
      studentCode: 'STU-101',
      classGrade: '10-A',
      email: 'aarav@alphaeduhub.in',
      phone: '9999999999',
    });
    expect(session.paymentLinkId).toBe('plink_123');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/student/fees/razorpay/create-link',
      expect.any(Object),
      { timeout: 20000 }
    );

    const verified = await verifyRazorpayPaymentSession('plink_123');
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
});

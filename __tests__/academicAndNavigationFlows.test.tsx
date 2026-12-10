import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { OnlineTestModal } from '@/components/student/academic/OnlineTestModal';
import { HomeworkSubmitModal } from '@/components/student/academic/HomeworkSubmitModal';
import { ChangePasswordModal } from '@/components/student/ChangePasswordModal';
import { FeePaymentModal } from '@/components/student/fees/FeePaymentModal';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { AppDialog } from '@/components/ui/AppDialog';
import StudentLayout from '@/app/(student)/_layout';
import TeacherLayout from '@/app/(teacher)/_layout';
import { authService } from '@/services/auth';
import * as razorpayService from '@/services/razorpay';
import { useAuthStore } from '@/store/authStore';
import * as dialogStore from '@/store/dialogStore';
import { AssignmentItem } from '@/features/assignments';

jest.mock('@/utils/haptics', () => ({
  haptics: {
    selection: jest.fn(() => Promise.resolve()),
    impact: jest.fn(() => Promise.resolve()),
    trigger: jest.fn(() => Promise.resolve()),
    success: jest.fn(() => Promise.resolve()),
    warning: jest.fn(() => Promise.resolve()),
    error: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock('expo-blur', () => {
  const actualReact = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    BlurView: ({ children, ...props }: { children?: React.ReactNode }) =>
      actualReact.createElement(View, props, children),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const actualReact = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode }) =>
      actualReact.createElement(View, props, children),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('@/services/supabase', () => ({
  setSupabaseClaimToken: jest.fn(),
  supabaseDataService: {
    uploadStudyMaterialFile: jest.fn(),
  },
}));

jest.mock('expo-router', () => {
  const actualReact = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const Redirect = ({ href }: { href: string }) =>
    actualReact.createElement(Text, { testID: 'mock-redirect' }, href);
  const Stack = ({ children }: { children?: React.ReactNode }) =>
    actualReact.createElement(actualReact.Fragment, null, children);
  Stack.Screen = () => null;
  return {
    __esModule: true,
    Redirect,
    Stack,
    useRouter: () => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: () => true,
    }),
  };
});

const SAMPLE_TEST: AssignmentItem = {
  id: 'test-1',
  institutionId: 'inst-1',
  title: 'Physics Mechanics Quiz',
  description: 'Answer all MCQs within the timer.',
  subject: 'Physics',
  classGrade: 'Class 10',
  section: 'A',
  targetClass: 'Class 10 - A',
  teacherId: 'FAC-1',
  teacherName: 'Dr. Verma',
  dueDate: '2026-12-20',
  totalMarks: 10,
  type: 'ONLINE_TEST',
  timeLimitMinutes: 1,
  status: 'ACTIVE',
  createdAt: '2026-12-01T10:00:00Z',
  questions: [
    {
      id: 'q1',
      question: 'SI unit of force?',
      options: ['Joule', 'Newton', 'Watt', 'Pascal'],
      correctOptionIndex: 1,
      marks: 5,
    },
    {
      id: 'q2',
      question: 'Acceleration due to gravity on Earth?',
      options: ['9.8 m/s^2', '4.2 m/s^2', '12.0 m/s^2', '1.6 m/s^2'],
      correctOptionIndex: 0,
      marks: 5,
    },
  ],
};

const SAMPLE_HOMEWORK: AssignmentItem = {
  id: 'hw-1',
  institutionId: 'inst-1',
  title: 'Quadratic Equations Worksheet',
  description: 'Show full derivation steps.',
  subject: 'Mathematics',
  classGrade: 'Class 10',
  section: 'A',
  targetClass: 'Class 10 - A',
  teacherId: 'FAC-2',
  teacherName: 'Ms. Rao',
  dueDate: '2026-12-22',
  totalMarks: 20,
  type: 'HOMEWORK',
  status: 'ACTIVE',
  createdAt: '2026-12-01T10:00:00Z',
};

describe('Academic & Navigation UI Flows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    dialogStore.useDialogStore.getState().hide();
    useAuthStore.setState({
      isHydrated: true,
      token: null,
      supabaseClaimToken: null,
      user: null,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('OnlineTestModal handles question progression, scoring, and manual submit confirmation', async () => {
    const onSubmitTest = jest.fn();
    const alertSpy = jest
      .spyOn(dialogStore, 'showAppAlert')
      .mockImplementation((_t, _m, buttons) => {
        const confirmBtn = buttons?.find((b) => b.text === 'Confirm & Submit');
        confirmBtn?.onPress?.();
      });

    const { getByText } = await render(
      <OnlineTestModal assignment={SAMPLE_TEST} onClose={jest.fn()} onSubmitTest={onSubmitTest} />
    );

    expect(getByText('Question 1 of 2')).toBeTruthy();
    await fireEvent.press(getByText('Newton'));
    await fireEvent.press(getByText('Next Question'));

    expect(getByText('Question 2 of 2')).toBeTruthy();
    await fireEvent.press(getByText('9.8 m/s^2'));
    await fireEvent.press(getByText('Submit Test'));

    expect(alertSpy).toHaveBeenCalled();
    expect(onSubmitTest).toHaveBeenCalledWith(
      expect.objectContaining({
        assignment: SAMPLE_TEST,
        selectedAnswers: { q1: 1, q2: 0 },
        obtainedMarks: 10,
        maxMarks: 10,
        percentage: 100,
        correctCount: 2,
        totalCount: 2,
      })
    );
  });

  it('OnlineTestModal auto-submits with Alert when timer hits 00:00', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    const onSubmitTest = jest.fn();
    const alertSpy = jest.spyOn(dialogStore, 'showAppAlert').mockImplementation(jest.fn());

    const { getByText } = await render(
      <OnlineTestModal assignment={SAMPLE_TEST} onClose={jest.fn()} onSubmitTest={onSubmitTest} />
    );

    await fireEvent.press(getByText('Newton'));

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });

    expect(onSubmitTest).toHaveBeenCalledTimes(1);
    expect(onSubmitTest).toHaveBeenCalledWith(
      expect.objectContaining({
        obtainedMarks: 5,
        percentage: 50,
        correctCount: 1,
      })
    );
    expect(alertSpy).toHaveBeenCalledWith('Time Expired', expect.any(String));
  });

  it('HomeworkSubmitModal validates empty input and submits written answers', async () => {
    const onSubmit = jest.fn();
    const alertSpy = jest.spyOn(dialogStore, 'showAppAlert').mockImplementation(jest.fn());

    const { getByText, getByPlaceholderText } = await render(
      <HomeworkSubmitModal
        assignment={SAMPLE_HOMEWORK}
        institutionId="inst-1"
        isSubmitting={false}
        onClose={jest.fn()}
        onSubmit={onSubmit}
      />
    );

    await fireEvent.press(getByText('Submit to Faculty'));
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Required Content', expect.any(String));
    });
    expect(onSubmit).not.toHaveBeenCalled();

    await fireEvent.changeText(
      getByPlaceholderText('Type your complete solution or response...'),
      'Step 1: discriminant b^2 - 4ac = 0'
    );
    await fireEvent.press(getByText('Submit to Faculty'));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          assignment: SAMPLE_HOMEWORK,
          writtenAnswer: 'Step 1: discriminant b^2 - 4ac = 0',
          attachedFileName: undefined,
        })
      );
    });
  });

  it('FloatingTabBar navigates on tap, hides href:null tabs, and returns home on double-tap', async () => {
    const mockNavigate = jest.fn();
    const mockEmit = jest.fn(() => ({ defaultPrevented: false }));
    let mockNow = 1000;
    const dateSpy = jest.spyOn(Date, 'now').mockImplementation(() => mockNow);

    const { getByLabelText, queryByLabelText } = await render(
      <FloatingTabBar
        state={{
          index: 0,
          routes: [
            { key: 'home-k', name: 'home' },
            { key: 'acad-k', name: 'academic' },
            { key: 'prof-k', name: 'profile' },
            { key: 'hidden-k', name: 'examination' },
          ],
        }}
        descriptors={{
          'home-k': { options: { title: 'Home' } },
          'acad-k': { options: { title: 'Academic' } },
          'prof-k': { options: { title: 'Profile' } },
          'hidden-k': { options: { href: null } as any },
        }}
        navigation={{ navigate: mockNavigate, emit: mockEmit }}
      />
    );

    expect(queryByLabelText('Examination')).toBeNull();

    const academicTab = getByLabelText('Academic');
    await fireEvent.press(academicTab);
    expect(mockNavigate).toHaveBeenNthCalledWith(1, 'academic');

    mockNow = 1200;
    await fireEvent.press(academicTab);
    expect(mockNavigate).toHaveBeenNthCalledWith(2, 'home');
    expect(dateSpy).toHaveBeenCalled();
  });

  it('enforces role and authentication Redirect guards in StudentLayout and TeacherLayout', async () => {
    await act(async () => {
      useAuthStore.setState({ isHydrated: true, token: null, user: null });
    });
    const unauthStudent = await render(<StudentLayout />);
    expect(unauthStudent.getByTestId('mock-redirect').props.children).toBe('/(auth)/login');
    await unauthStudent.unmount();

    await act(async () => {
      useAuthStore.setState({
        isHydrated: true,
        token: 'tok-teacher',
        user: {
          userId: 'FAC-1',
          tenantId: 'inst-1',
          role: 'TEACHER',
          firstName: 'Anita',
          lastName: 'Rao',
          email: 'anita@school.edu',
          avatarUrl: null,
          mustChangePassword: false,
        },
      });
    });
    const teacherInStudentLayout = await render(<StudentLayout />);
    expect(teacherInStudentLayout.getByTestId('mock-redirect').props.children).toBe(
      '/(teacher)/(tabs)/home'
    );
    await teacherInStudentLayout.unmount();

    const validTeacher = await render(<TeacherLayout />);
    expect(validTeacher.queryByTestId('mock-redirect')).toBeNull();
    await validTeacher.unmount();

    await act(async () => {
      useAuthStore.setState({
        isHydrated: true,
        token: 'tok-student',
        user: {
          userId: 'STU-1',
          tenantId: 'inst-1',
          role: 'STUDENT',
          firstName: 'Ansh',
          lastName: 'Verma',
          email: 'ansh@school.edu',
          avatarUrl: null,
          mustChangePassword: false,
        },
      });
    });
    const studentInTeacherLayout = await render(<TeacherLayout />);
    expect(studentInTeacherLayout.getByTestId('mock-redirect').props.children).toBe(
      '/(student)/(tabs)/home'
    );
    await studentInTeacherLayout.unmount();

    const validStudent = await render(<StudentLayout />);
    expect(validStudent.queryByTestId('mock-redirect')).toBeNull();
    await validStudent.unmount();
  });

  it('ChangePasswordModal surfaces backend API error messages instead of false Network error', async () => {
    const changeSpy = jest.spyOn(authService, 'changePassword').mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 401,
        data: { error: 'Current password is incorrect' },
      },
      message: 'Request failed with status code 401',
    });

    const { getByPlaceholderText, getByText, queryByText } = await render(
      <ChangePasswordModal visible email="26101@alphaeduhub.in" onClose={jest.fn()} />
    );

    await fireEvent.changeText(getByPlaceholderText('Enter current password'), 'wrong-pass');
    await fireEvent.changeText(getByPlaceholderText('Enter new password'), 'NewPass@123');
    await fireEvent.changeText(getByPlaceholderText('Re-type new password'), 'NewPass@123');
    await fireEvent.press(getByText('Update Password'));

    await waitFor(() => {
      expect(getByText('Current password is incorrect')).toBeTruthy();
    });
    expect(queryByText('Network error. Please try again.')).toBeNull();
    expect(changeSpy).toHaveBeenCalledTimes(1);
  });

  it('AppDialog renders themed confirmations and executes button callbacks cleanly', async () => {
    const onDiscard = jest.fn();
    const { getByText, queryByText, unmount } = await render(<AppDialog />);

    await act(async () => {
      dialogStore.showAppAlert(
        'Marks Published',
        '3 student record(s) are now live on student report cards.'
      );
    });
    expect(getByText('Marks Published')).toBeTruthy();
    await fireEvent.press(getByText('OK'));
    expect(queryByText('Marks Published')).toBeNull();

    await act(async () => {
      dialogStore.showAppAlert('Discard Unsaved Marks?', 'Exit without saving?', [
        { text: 'Stay & Save', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onDiscard },
      ]);
    });
    expect(getByText('Discard Unsaved Marks?')).toBeTruthy();
    await fireEvent.press(getByText('Discard'));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(queryByText('Discard Unsaved Marks?')).toBeNull();

    await unmount();
  });

  it('FeePaymentModal renders institution payee info and handles disabled school gateway cleanly', async () => {
    jest
      .spyOn(razorpayService, 'createRazorpayPaymentSession')
      .mockRejectedValueOnce(
        new razorpayService.RazorpayDisabledError(
          'Online fee payments are currently disabled for this campus.'
        )
      );

    const { getByText, unmount } = await render(
      <FeePaymentModal
        amountDue={12000}
        studentName="Ansh Verma"
        studentCode="26101"
        institutionId="inst-1"
        institutionName="Delhi Public Academy"
        studentClassLabel="Class 10 - Section A"
        studentEmail="ansh@school.edu"
        studentPhone="+919876543210"
        onClose={jest.fn()}
        onPaymentSuccess={jest.fn()}
      />
    );

    expect(getByText('Paying to Delhi Public Academy')).toBeTruthy();
    await fireEvent.press(getByText('Pay ₹12,000'));

    await waitFor(() => {
      expect(getByText('Online Fee Payment Unavailable')).toBeTruthy();
    });
    expect(
      getByText('Online fee payments are currently disabled for this campus.')
    ).toBeTruthy();

    await unmount();
  });

  it('requires a server-confirmed receipt and blocks client-side fee receipt fallback', async () => {
    const onClose = jest.fn();
    const onPaymentSuccess = jest.fn();
    jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
    jest
      .spyOn(razorpayService, 'createRazorpayPaymentSession')
      .mockResolvedValueOnce({
        paymentLinkId: 'plink_123',
        shortUrl: 'https://rzp.io/i/test123',
        amountInRupees: 12000,
      });
    jest
      .spyOn(razorpayService, 'verifyRazorpayPaymentSession')
      .mockResolvedValueOnce({
        paymentId: 'pay_123',
        status: 'paid',
        isPaid: true,
        amountPaidInRupees: 12000,
        receipt: null,
        fee_status: 'paid',
      });

    const { getByText, unmount } = await render(
      <FeePaymentModal
        amountDue={12000}
        studentName="Ansh Verma"
        studentCode="26101"
        institutionId="inst-1"
        institutionName="Delhi Public Academy"
        studentClassLabel="Class 10 - Section A"
        studentEmail="ansh@school.edu"
        studentPhone="+919876543210"
        onClose={onClose}
        onPaymentSuccess={onPaymentSuccess}
      />
    );

    await fireEvent.press(getByText('Pay ₹12,000'));
    await waitFor(() => {
      expect(getByText('Verify Payment Status')).toBeTruthy();
    });

    await fireEvent.press(getByText('Verify Payment Status'));
    await waitFor(() => {
      expect(getByText('Verification Incomplete')).toBeTruthy();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(onPaymentSuccess).not.toHaveBeenCalled();
    await unmount();
  });
});

import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';

import { useAuthStore } from '@/store/authStore';
import { apiClient } from '@/services/api';
import { assignmentRepo, registerAssignmentScopeUserGetter } from '@/features/assignments';
import { HomeworkSubmitModal } from '@/components/student/academic/HomeworkSubmitModal';
import { StorageNotConfiguredError, uploadFileToR2 } from '@/services/storage';
import * as dialogStore from '@/store/dialogStore';

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('@/services/storage', () => {
  const actual = jest.requireActual('@/services/storage');
  return {
    ...actual,
    uploadFileToR2: jest.fn(),
  };
});

describe('Phase 2C.1 Mobile Privacy & Auth Hardening', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Task 6: authStore.hydrateSession strictly rejects non-JWT opaque strings', async () => {
    await useAuthStore.getState().setSession(
      'jwt-tok',
      {
        userId: '55555555-5555-4555-8555-555555555555',
        tenantId: '11111111-1111-4111-8111-111111111111',
        role: 'STUDENT',
        email: 's@test.local',
      } as any,
      null,
      true
    );

    await useAuthStore.getState().hydrateSession();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  test('Task 5: HomeworkSubmitModal fails closed without public Supabase fallback and preserves draft when R2 is unavailable', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///hw.pdf', name: 'hw.pdf', mimeType: 'application/pdf', size: 2048 }],
    });
    (uploadFileToR2 as jest.Mock).mockRejectedValueOnce(new StorageNotConfiguredError('R2 disabled'));
    const alertSpy = jest.spyOn(dialogStore, 'showAppAlert').mockImplementation(jest.fn());
    const onSubmit = jest.fn();

    const { getByText, getByPlaceholderText } = await render(
      <HomeworkSubmitModal
        assignment={{
          id: 'hw-1',
          title: 'Algebra Sheet',
          description: 'Solve problems',
          subject: 'Math',
          classGrade: 'Class 10',
          section: 'A',
          targetClass: 'Class 10 - A',
          teacherId: 't-1',
          teacherName: 'Mr. Rao',
          dueDate: '2026-12-30',
          totalMarks: 20,
          type: 'HOMEWORK',
          status: 'ACTIVE',
          createdAt: '2026-12-01',
        }}
        institutionId="inst-1"
        isSubmitting={false}
        onClose={jest.fn()}
        onSubmit={onSubmit}
      />
    );

    const input = getByPlaceholderText(/Type your complete solution/i);
    fireEvent.changeText(input, 'My important draft answer');
    await fireEvent.press(getByText(/Attach Worksheet/i));
    await waitFor(() => expect(getByText('hw.pdf')).toBeTruthy());

    await fireEvent.press(getByText('Submit to Faculty'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Attachment Upload Failed',
        expect.stringContaining('Private file storage is currently unavailable')
      );
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(getByText('hw.pdf')).toBeTruthy();
    expect(input.props.value).toBe('My important draft answer');
  });

  test('Task 3: assignmentRepo.submitAssignment uses server-side grading endpoint', async () => {
    registerAssignmentScopeUserGetter(() => ({ userId: 'stu-1', tenantId: 'inst-1', role: 'STUDENT' }));
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        submission: {
          id: 'sub-server-1',
          status: 'EVALUATED',
          obtained_marks: 10,
          max_marks: 10,
          submitted_at: '2026-12-22T00:00:00Z',
        },
        gradedResult: {
          obtainedMarks: 10,
          maxMarks: 10,
          percentage: 100,
          correctCount: 2,
          totalCount: 2,
          questions: [],
        },
      },
      status: 200,
    });

    const saved = await assignmentRepo.submitAssignment({
      assignmentId: 'asg-1',
      studentId: 'stu-1',
      studentName: 'Student',
      studentCode: '26101',
      rollNumber: '1',
      classGrade: 'Class 10',
      section: 'A',
      status: 'EVALUATED',
      submissionType: 'ONLINE_TEST',
      selectedAnswers: { q1: 1, q2: 0 },
      maxMarks: 10,
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/api/student/assignments/asg-1/submit',
      expect.objectContaining({ selectedAnswers: { q1: 1, q2: 0 } })
    );
    expect(saved.gradedResult?.obtainedMarks).toBe(10);
    expect(saved.gradedResult?.percentage).toBe(100);
  });
});

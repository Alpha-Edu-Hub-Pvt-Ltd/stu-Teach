/// <reference types="jest" />
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ChangePasswordModal } from '@/components/student/ChangePasswordModal';
import { DatePickerField, toIsoDateString } from '@/components/ui/DatePickerField';
import { QueryErrorBanner } from '@/components/ui/QueryErrorBanner';
import { authService } from '@/services/auth';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

describe('UI & Screen Component Flows', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('QueryErrorBanner displays message and invokes onRetry when pressed', async () => {
    const onRetry = jest.fn();
    const { getByText } = await render(<QueryErrorBanner onRetry={onRetry} />);

    expect(getByText('Unable to connect')).toBeTruthy();
    await fireEvent.press(getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('DatePickerField quick-select chips emit Today and Tomorrow ISO dates', async () => {
    const onChange = jest.fn();
    const { getByText } = await render(
      <DatePickerField label="Start Date" value="" onChange={onChange} />
    );

    await fireEvent.press(getByText('Today'));
    expect(onChange).toHaveBeenLastCalledWith(toIsoDateString(new Date()));

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    await fireEvent.press(getByText('Tomorrow'));
    expect(onChange).toHaveBeenLastCalledWith(toIsoDateString(tomorrow));
  });

  it('ChangePasswordModal validates mismatch and submits valid password update', async () => {
    const changeSpy = jest.spyOn(authService, 'changePassword').mockResolvedValueOnce({
      success: true,
      message: 'Updated',
    });
    const onClose = jest.fn();

    const { getByPlaceholderText, getByText } = await render(
      <ChangePasswordModal
        visible
        email="student@alphaeduhub.in"
        onClose={onClose}
      />
    );

    await fireEvent.changeText(getByPlaceholderText('Enter current password'), 'OldPass1!');
    await fireEvent.changeText(getByPlaceholderText('Enter new password'), 'NewPass1!');
    await fireEvent.changeText(getByPlaceholderText('Re-type new password'), 'Different1!');
    await fireEvent.press(getByText('Update Password'));
    expect(getByText('Passwords do not match')).toBeTruthy();

    await fireEvent.changeText(getByPlaceholderText('Re-type new password'), 'NewPass1!');
    await fireEvent.press(getByText('Update Password'));

    await waitFor(() => {
      expect(changeSpy).toHaveBeenCalledWith({
        email: 'student@alphaeduhub.in',
        oldPassword: 'OldPass1!',
        newPassword: 'NewPass1!',
      });
    });
  });
});

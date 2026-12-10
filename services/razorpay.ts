import { isAxiosError } from 'axios';
import { apiClient } from '@/services/api';

export class RazorpayDisabledError extends Error {
  readonly code = 'RAZORPAY_CHECKOUT_DISABLED';
  constructor(message = 'Online fee payments are not enabled by your school yet.') {
    super(message);
    this.name = 'RazorpayDisabledError';
  }
}

export function isRazorpayDisabledError(err: unknown): boolean {
  if (err instanceof RazorpayDisabledError) return true;
  if (isAxiosError(err)) {
    const status = err.response?.status;
    const data = err.response?.data as { code?: string; error?: string } | undefined;
    if (status === 503 || data?.code === 'RAZORPAY_CHECKOUT_DISABLED') {
      return true;
    }
  }
  if (err && typeof err === 'object' && (err as { code?: string }).code === 'RAZORPAY_CHECKOUT_DISABLED') {
    return true;
  }
  return false;
}

export interface CreateRazorpayLinkParams {
  amountInRupees: number;
  studentName: string;
  studentCode: string;
  studentId?: string;
  institutionId?: string;
  classGrade: string;
  email: string;
  phone: string;
}

export interface RazorpayLinkSession {
  paymentLinkId: string;
  shortUrl: string;
  amountInRupees: number;
}

export interface RazorpayVerificationResult {
  isPaid: boolean;
  status: string;
  paymentId?: string;
  amountPaidInRupees?: number;
  receipt?: {
    receipt_number?: string;
  } | null;
  fee_status?: 'paid' | 'partial' | 'due';
  fee_amount_paid?: number;
  fee_amount_due?: number;
}

/**
 * Requests a hosted Razorpay payment link from the authenticated backend server.
 * Gateway secrets stay strictly on the server.
 */
export async function createRazorpayPaymentSession(
  params: CreateRazorpayLinkParams
): Promise<RazorpayLinkSession> {
  const amountPaise = Math.round(params.amountInRupees * 100);
  if (amountPaise < 100) {
    throw new Error('Minimum payable amount via Razorpay is ₹1.');
  }

  try {
    const res = await apiClient.post<{
      success?: boolean;
      error?: string;
      code?: string;
      paymentLinkId?: string;
      shortUrl?: string;
      amountInRupees?: number;
    }>('/api/student/fees/razorpay/create-link', params, { timeout: 20000 });

    if (res.data?.code === 'RAZORPAY_CHECKOUT_DISABLED') {
      throw new RazorpayDisabledError(res.data.error);
    }

    if (!res.data?.success || !res.data?.paymentLinkId || !res.data?.shortUrl) {
      throw new Error(
        res.data?.error || 'Unable to initialize Razorpay checkout session.'
      );
    }

    return {
      paymentLinkId: res.data.paymentLinkId,
      shortUrl: res.data.shortUrl,
      amountInRupees: res.data.amountInRupees ?? params.amountInRupees,
    };
  } catch (err) {
    if (isRazorpayDisabledError(err)) {
      const serverMsg =
        isAxiosError(err) && (err.response?.data as { error?: string } | undefined)?.error;
      throw new RazorpayDisabledError(
        serverMsg || 'Online fee payments are not enabled for this school yet.'
      );
    }
    throw err;
  }
}

/**
 * Verifies a Razorpay Payment Link server-side and atomically records the verified receipt.
 */
export async function verifyRazorpayPaymentSession(
  paymentLinkId: string,
  context?: {
    studentCode?: string;
    studentId?: string;
    institutionId?: string;
    amountInRupees?: number;
    title?: string;
  }
): Promise<RazorpayVerificationResult> {
  const res = await apiClient.post<
    RazorpayVerificationResult & { success?: boolean; error?: string }
  >(
    '/api/student/fees/razorpay/verify-payment',
    {
      paymentLinkId,
      ...(context ?? {}),
    },
    { timeout: 20000 }
  );

  if (!res.data?.success) {
    throw new Error(res.data?.error || 'Unable to verify payment right now.');
  }

  return {
    isPaid: Boolean(res.data.isPaid),
    status: res.data.status || 'created',
    paymentId: res.data.paymentId || paymentLinkId,
    amountPaidInRupees: res.data.amountPaidInRupees,
    receipt: res.data.receipt ?? null,
    fee_status: res.data.fee_status,
    fee_amount_paid: res.data.fee_amount_paid,
    fee_amount_due: res.data.fee_amount_due,
  };
}

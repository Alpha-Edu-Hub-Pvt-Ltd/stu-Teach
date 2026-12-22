import { apiClient, isApiError } from '@/services/api';

export class RazorpayDisabledError extends Error {
  readonly code = 'RAZORPAY_CHECKOUT_DISABLED';
  constructor(message = 'Online fee payments are not enabled by your school yet.') {
    super(message);
    this.name = 'RazorpayDisabledError';
  }
}

export function isRazorpayDisabledError(err: unknown): boolean {
  if (err instanceof RazorpayDisabledError) return true;
  if (isApiError(err)) {
    const status = err.response?.status;
    const data = err.response?.data as { code?: string } | undefined;
    if (status === 503 || data?.code === 'RAZORPAY_CHECKOUT_DISABLED') {
      return true;
    }
  }
  if (err && typeof err === 'object' && (err as { code?: string }).code === 'RAZORPAY_CHECKOUT_DISABLED') {
    return true;
  }
  return false;
}

export interface CreateRazorpayOrderParams {
  amountInRupees: number;
  studentName: string;
  studentCode: string;
  studentId?: string;
  institutionId?: string;
  classGrade: string;
  email: string;
  phone: string;
}

export interface RazorpayOrderSession {
  orderId: string;
  keyId: string;
  amountPaise: number;
  amountInRupees: number;
  currency: string;
  schoolName: string;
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
 * Creates a Razorpay Order for in-app checkout. Only public `keyId` and `orderId` are returned.
 */
export async function createRazorpayOrderSession(
  params: CreateRazorpayOrderParams
): Promise<RazorpayOrderSession> {
  const amountPaise = Math.round(params.amountInRupees * 100);
  if (amountPaise < 100) {
    throw new Error('Minimum payable amount via Razorpay is ₹1.');
  }

  try {
    const res = await apiClient.post<{
      success?: boolean;
      error?: string;
      code?: string;
      orderId?: string;
      keyId?: string;
      amountPaise?: number;
      amountInRupees?: number;
      currency?: string;
      schoolName?: string;
    }>('/api/student/fees/razorpay/create-order', params, { timeout: 20000 });

    if (res.data?.code === 'RAZORPAY_CHECKOUT_DISABLED') {
      throw new RazorpayDisabledError(res.data.error);
    }

    if (!res.data?.success || !res.data?.orderId || !res.data?.keyId) {
      throw new Error(res.data?.error || 'Unable to start payment session.');
    }

    return {
      orderId: res.data.orderId,
      keyId: res.data.keyId,
      amountPaise: res.data.amountPaise ?? amountPaise,
      amountInRupees: res.data.amountInRupees ?? params.amountInRupees,
      currency: res.data.currency || 'INR',
      schoolName: res.data.schoolName || 'School Accounts',
    };
  } catch (err) {
    if (isRazorpayDisabledError(err)) {
      const serverMsg =
        isApiError(err) && (err.response?.data as { error?: string } | undefined)?.error;
      throw new RazorpayDisabledError(
        serverMsg || 'Online fee payments are not enabled for this school yet.'
      );
    }
    throw err;
  }
}

/**
 * Verifies a completed Razorpay checkout payment server-side and records the receipt.
 */
export async function verifyRazorpayOrderPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  studentCode?: string;
  studentId?: string;
  institutionId?: string;
  title?: string;
}): Promise<RazorpayVerificationResult> {
  const res = await apiClient.post<
    RazorpayVerificationResult & { success?: boolean; error?: string }
  >('/api/student/fees/razorpay/verify-payment', params, { timeout: 20000 });

  if (!res.data?.success) {
    throw new Error(res.data?.error || 'Unable to verify payment right now.');
  }

  return {
    isPaid: Boolean(res.data.isPaid),
    status: res.data.status || 'captured',
    paymentId: res.data.paymentId || params.razorpayPaymentId,
    amountPaidInRupees: res.data.amountPaidInRupees,
    receipt: res.data.receipt ?? null,
    fee_status: res.data.fee_status,
    fee_amount_paid: res.data.fee_amount_paid,
    fee_amount_due: res.data.fee_amount_due,
  };
}

/**
 * Checks a Razorpay Order server-side by `orderId` (used when returning from UPI apps).
 */
export async function verifyRazorpayOrderStatus(params: {
  razorpayOrderId: string;
  studentCode?: string;
  studentId?: string;
  institutionId?: string;
  title?: string;
}): Promise<RazorpayVerificationResult> {
  const res = await apiClient.post<
    RazorpayVerificationResult & { success?: boolean; error?: string }
  >('/api/student/fees/razorpay/verify-payment', params, { timeout: 20000 });

  if (!res.data?.success) {
    throw new Error(res.data?.error || 'Unable to verify payment right now.');
  }

  return {
    isPaid: Boolean(res.data.isPaid),
    status: res.data.status || 'created',
    paymentId: res.data.paymentId,
    amountPaidInRupees: res.data.amountPaidInRupees,
    receipt: res.data.receipt ?? null,
    fee_status: res.data.fee_status,
    fee_amount_paid: res.data.fee_amount_paid,
    fee_amount_due: res.data.fee_amount_due,
  };
}

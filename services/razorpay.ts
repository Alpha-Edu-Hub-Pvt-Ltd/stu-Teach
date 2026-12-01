import axios from 'axios';

const RAZORPAY_PAYMENT_LINKS_URL = 'https://api.razorpay.com/v1/payment_links';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

function encodeBase64(input: string): string {
  let output = '';
  let i = 0;
  while (i < input.length) {
    const chr1 = input.charCodeAt(i++);
    const chr2 = i < input.length ? input.charCodeAt(i++) : Number.NaN;
    const chr3 = i < input.length ? input.charCodeAt(i++) : Number.NaN;

    const enc1 = chr1 >> 2;
    const enc2 = ((chr1 & 3) << 4) | (Number.isNaN(chr2) ? 0 : chr2 >> 4);
    const enc3 = Number.isNaN(chr2) ? 64 : ((chr2 & 15) << 2) | (Number.isNaN(chr3) ? 0 : chr3 >> 6);
    const enc4 = Number.isNaN(chr3) ? 64 : chr3 & 63;

    output +=
      BASE64_CHARS.charAt(enc1) +
      BASE64_CHARS.charAt(enc2) +
      BASE64_CHARS.charAt(enc3) +
      BASE64_CHARS.charAt(enc4);
  }
  return output;
}

export interface CreateRazorpayLinkParams {
  amountInRupees: number;
  studentName: string;
  studentCode: string;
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
}

export function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  return {
    keyId: process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID?.trim() || '',
    keySecret: process.env.EXPO_PUBLIC_RAZORPAY_KEY_SECRET?.trim() || '',
  };
}

function getAuthHeader(): string {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay credentials are not configured in .env yet. Please add EXPO_PUBLIC_RAZORPAY_KEY_ID and EXPO_PUBLIC_RAZORPAY_KEY_SECRET.'
    );
  }
  return `Basic ${encodeBase64(`${keyId}:${keySecret}`)}`;
}

/**
 * Creates an official Razorpay Payment Link for the custom amount entered by the user
 * and returns the hosted checkout URL to complete UPI / Card / NetBanking payment.
 */
export async function createRazorpayPaymentSession(
  params: CreateRazorpayLinkParams
): Promise<RazorpayLinkSession> {
  const authHeader = getAuthHeader();
  const amountPaise = Math.round(params.amountInRupees * 100);
  if (amountPaise < 100) {
    throw new Error('Minimum payable amount via Razorpay is ₹1.');
  }

  const cleanPhone = params.phone.replace(/[^\d+]/g, '');
  const customer: Record<string, string> = {
    name: params.studentName || 'Student',
  };
  if (params.email && params.email.includes('@')) {
    customer.email = params.email.trim();
  }
  if (cleanPhone.length >= 10) {
    customer.contact = cleanPhone;
  }

  const response = await axios.post(
    RAZORPAY_PAYMENT_LINKS_URL,
    {
      amount: amountPaise,
      currency: 'INR',
      description: `Institutional Fee Payment (${params.studentCode} • ${params.classGrade})`,
      customer,
      notify: {
        sms: Boolean(customer.contact),
        email: Boolean(customer.email),
      },
      notes: {
        student_code: params.studentCode,
        class_grade: params.classGrade,
      },
    },
    {
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );

  const data = response.data as { id?: string; short_url?: string };
  if (!data?.id || !data?.short_url) {
    throw new Error('Unable to initialize Razorpay checkout session.');
  }

  return {
    paymentLinkId: data.id,
    shortUrl: data.short_url,
    amountInRupees: params.amountInRupees,
  };
}

/**
 * Checks Razorpay for the live payment status of an active Payment Link.
 */
export async function verifyRazorpayPaymentSession(
  paymentLinkId: string
): Promise<RazorpayVerificationResult> {
  const authHeader = getAuthHeader();

  const response = await axios.get(`${RAZORPAY_PAYMENT_LINKS_URL}/${encodeURIComponent(paymentLinkId)}`, {
    headers: {
      Authorization: authHeader,
    },
    timeout: 15000,
  });

  const data = response.data as {
    status?: string;
    amount_paid?: number;
    payments?: { payment_id?: string; status?: string }[];
  };

  const isPaid = data?.status === 'paid' || (data?.amount_paid ?? 0) > 0;
  const capturedPayment = data?.payments?.find((p) => p.payment_id) ?? data?.payments?.[0];

  return {
    isPaid,
    status: data?.status || 'created',
    paymentId: capturedPayment?.payment_id || paymentLinkId,
    amountPaidInRupees: data?.amount_paid ? data.amount_paid / 100 : undefined,
  };
}

export interface RosterFeeDisplay {
  label: string;
  isPaid: boolean;
}

/**
 * Formats student fee status consistently for teacher rosters, treating newly
 * onboarded students with `fee_amount_paid = 0` as Unpaid rather than Paid.
 */
export function formatRosterFeeStatus(
  feeStatus?: string | null,
  amountPaid?: number | string | null,
  amountDue?: number | string | null
): RosterFeeDisplay {
  const normalized = String(feeStatus || '').trim().toLowerCase();
  const hasExplicitDueAmount =
    amountDue !== undefined && amountDue !== null && amountDue !== '';
  const dueNum = hasExplicitDueAmount ? Number(amountDue) : NaN;
  if (hasExplicitDueAmount && Number.isFinite(dueNum) && dueNum <= 0) {
    return { label: 'Paid', isPaid: true };
  }

  const hasExplicitPaidAmount =
    amountPaid !== undefined && amountPaid !== null && amountPaid !== '';
  const paidNum = hasExplicitPaidAmount ? Number(amountPaid) : NaN;

  if (normalized === 'paid') {
    if (hasExplicitPaidAmount && Number.isFinite(paidNum) && paidNum <= 0) {
      return { label: 'Unpaid', isPaid: false };
    }
    return { label: 'Paid', isPaid: true };
  }

  if (normalized === 'partial') {
    return { label: 'Partial', isPaid: false };
  }

  if (normalized === 'due' || normalized === 'unpaid' || normalized === 'pending') {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      isPaid: false,
    };
  }

  return { label: '—', isPaid: false };
}

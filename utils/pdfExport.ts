import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapDocument(title: string, institutionName: string, subtitle: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      body { margin: 0; padding: 28px; color: #0F172A; background: #FFFFFF; }
      .header { border-bottom: 2px solid #0066FF; padding-bottom: 14px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
      .inst { font-size: 20px; font-weight: 800; color: #0F172A; margin: 0; }
      .sub { font-size: 12px; font-weight: 600; color: #64748B; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.6px; }
      .badge { background: #EFF6FF; color: #0066FF; font-size: 11px; font-weight: 700; padding: 5px 10px; border-radius: 6px; border: 1px solid #BFDBFE; }
      .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 14px; margin-bottom: 18px; }
      .meta-item { font-size: 12px; }
      .meta-label { color: #64748B; font-weight: 600; display: block; margin-bottom: 2px; }
      .meta-val { color: #0F172A; font-weight: 700; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      th, td { padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: left; font-size: 12.5px; }
      th { background: #F1F5F9; color: #334155; font-weight: 700; text-transform: uppercase; font-size: 11px; letter-spacing: 0.4px; }
      .right { text-align: right; }
      .total-row td { font-weight: 800; font-size: 14px; background: #F8FAFC; border-top: 2px solid #CBD5E1; color: #0F172A; }
      .footer { margin-top: 24px; padding-top: 12px; border-top: 1px dashed #CBD5E1; font-size: 11px; color: #64748B; display: flex; justify-content: space-between; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="inst">${escapeHtml(institutionName || 'Alpha Edu Hub')}</div>
        <div class="sub">${escapeHtml(subtitle)}</div>
      </div>
      <div class="badge">OFFICIAL DOCUMENT</div>
    </div>
    ${bodyHtml}
    <div class="footer">
      <span>Generated via Alphyn Mobile</span>
      <span>${escapeHtml(new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))}</span>
    </div>
  </body>
</html>`;
}

export async function exportBrandedPdf(html: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (canShare && uri) {
    try {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle,
        UTI: 'com.adobe.pdf',
      });
      return;
    } catch (shareErr) {
      console.warn('Sharing PDF failed, falling back to Print dialog:', shareErr);
    }
  }
  await Print.printAsync({ html });
}

export async function exportFeeReceiptPdf(params: {
  institutionName: string;
  receiptNumber: string;
  studentName: string;
  studentCode: string;
  classLabel: string;
  paymentDate: string;
  paymentMode: string;
  transactionId?: string;
  amountPaid: number;
  breakdown: Record<string, number>;
}): Promise<void> {
  const rows = Object.entries(params.breakdown || {})
    .map(
      ([label, amt]) =>
        `<tr><td>${escapeHtml(label)}</td><td class="right">₹${Number(amt).toLocaleString('en-IN')}</td></tr>`
    )
    .join('');

  const html = wrapDocument(
    `Fee Receipt ${params.receiptNumber}`,
    params.institutionName,
    'Official Fee Payment Receipt',
    `
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Receipt No.</span><span class="meta-val">${escapeHtml(params.receiptNumber)}</span></div>
        <div class="meta-item"><span class="meta-label">Payment Date</span><span class="meta-val">${escapeHtml(params.paymentDate)}</span></div>
        <div class="meta-item"><span class="meta-label">Student Name</span><span class="meta-val">${escapeHtml(params.studentName)}</span></div>
        <div class="meta-item"><span class="meta-label">Student Code & Class</span><span class="meta-val">${escapeHtml(params.studentCode)} (${escapeHtml(params.classLabel)})</span></div>
        <div class="meta-item"><span class="meta-label">Payment Mode</span><span class="meta-val">${escapeHtml(params.paymentMode)}</span></div>
        <div class="meta-item"><span class="meta-label">Transaction Ref</span><span class="meta-val">${escapeHtml(params.transactionId || '—')}</span></div>
      </div>
      <table>
        <thead><tr><th>Fee Component</th><th class="right">Amount</th></tr></thead>
        <tbody>
          ${rows || '<tr><td>Institutional Fee Payment</td><td class="right">₹' + escapeHtml(Number(params.amountPaid).toLocaleString('en-IN')) + '</td></tr>'}
          <tr class="total-row"><td>Total Amount Cleared</td><td class="right">₹${escapeHtml(Number(params.amountPaid).toLocaleString('en-IN'))}</td></tr>
        </tbody>
      </table>
    `
  );

  await exportBrandedPdf(html, `Fee Receipt ${params.receiptNumber}`);
}

export async function exportReportCardPdf(params: {
  institutionName: string;
  termTitle: string;
  academicYear: string;
  studentName: string;
  studentCode: string;
  classLabel: string;
  rollNumber: string;
  totalMarksObtained: number;
  maxTotalMarks: number;
  overallPercentage: number;
  overallGrade: string;
  classRank?: number;
  totalClassStudents?: number;
  subjects: Array<{
    subject: string;
    marksObtained: number;
    maxMarks: number;
    grade: string;
    isAbsent?: boolean;
  }>;
}): Promise<void> {
  const rows = params.subjects
    .map(
      (s) =>
        `<tr><td>${escapeHtml(s.subject)}</td><td class="right">${s.isAbsent ? 'AB' : `${escapeHtml(s.marksObtained)} / ${escapeHtml(s.maxMarks)}`}</td><td class="right">${escapeHtml(s.grade)}</td></tr>`
    )
    .join('');

  const html = wrapDocument(
    `${params.termTitle} Report Card`,
    params.institutionName,
    `${params.termTitle} (${params.academicYear}) • Academic Transcript`,
    `
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Student Name</span><span class="meta-val">${escapeHtml(params.studentName)}</span></div>
        <div class="meta-item"><span class="meta-label">Student Code</span><span class="meta-val">${escapeHtml(params.studentCode)}</span></div>
        <div class="meta-item"><span class="meta-label">Class & Section</span><span class="meta-val">${escapeHtml(params.classLabel)}</span></div>
        <div class="meta-item"><span class="meta-label">Roll Number</span><span class="meta-val">${escapeHtml(params.rollNumber)}</span></div>
        <div class="meta-item"><span class="meta-label">Overall Grade</span><span class="meta-val">${escapeHtml(params.overallGrade)} (${escapeHtml(params.overallPercentage)}%)</span></div>
        <div class="meta-item"><span class="meta-label">Class Rank</span><span class="meta-val">${params.classRank ? `#${escapeHtml(params.classRank)} / ${escapeHtml(params.totalClassStudents || '—')}` : '—'}</span></div>
      </div>
      <table>
        <thead><tr><th>Subject</th><th class="right">Score</th><th class="right">Grade</th></tr></thead>
        <tbody>
          ${rows}
          <tr class="total-row"><td>Aggregate Total</td><td class="right">${escapeHtml(params.totalMarksObtained)} / ${escapeHtml(params.maxTotalMarks)}</td><td class="right">${escapeHtml(params.overallGrade)}</td></tr>
        </tbody>
      </table>
    `
  );

  await exportBrandedPdf(html, `${params.termTitle} Transcript`);
}

export async function exportAdmitCardPdf(params: {
  institutionName: string;
  examTitle: string;
  studentName: string;
  studentCode: string;
  classLabel: string;
  rollNumber: string;
  instructions?: string;
  papers: Array<{
    subject: string;
    examDate: string;
    timeSlot: string;
    room?: string;
    seat?: string;
  }>;
}): Promise<void> {
  const rows = params.papers
    .map(
      (p) =>
        `<tr><td>${escapeHtml(p.subject)}</td><td>${escapeHtml(p.examDate)}</td><td>${escapeHtml(p.timeSlot)}</td><td>${escapeHtml(p.room || '—')}</td><td>${escapeHtml(p.seat || '—')}</td></tr>`
    )
    .join('');

  const html = wrapDocument(
    `${params.examTitle} Admit Card`,
    params.institutionName,
    `${params.examTitle} • Official Examination Admit Card`,
    `
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Candidate Name</span><span class="meta-val">${escapeHtml(params.studentName)}</span></div>
        <div class="meta-item"><span class="meta-label">Student Code</span><span class="meta-val">${escapeHtml(params.studentCode)}</span></div>
        <div class="meta-item"><span class="meta-label">Class & Section</span><span class="meta-val">${escapeHtml(params.classLabel)}</span></div>
        <div class="meta-item"><span class="meta-label">Roll Number</span><span class="meta-val">${escapeHtml(params.rollNumber)}</span></div>
      </div>
      <table>
        <thead><tr><th>Subject</th><th>Date</th><th>Time</th><th>Room</th><th>Seat</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No papers scheduled yet.</td></tr>'}</tbody>
      </table>
      ${params.instructions ? `<p style="margin-top:16px;font-size:12px;color:#334155;"><strong>Instructions:</strong> ${escapeHtml(params.instructions)}</p>` : ''}
    `
  );

  await exportBrandedPdf(html, `${params.examTitle} Admit Card`);
}

export async function exportSalarySlipPdf(params: {
  institutionName: string;
  cycle: string;
  teacherName: string;
  grossSalary: number;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  pfDeduction: number;
  taxDeduction: number;
  netSalary: number;
  paymentStatus: string;
  transactionRef?: string;
}): Promise<void> {
  const html = wrapDocument(
    `Payslip ${params.cycle}`,
    params.institutionName,
    `Faculty Salary Statement • ${params.cycle}`,
    `
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Faculty Name</span><span class="meta-val">${escapeHtml(params.teacherName)}</span></div>
        <div class="meta-item"><span class="meta-label">Pay Cycle</span><span class="meta-val">${escapeHtml(params.cycle)}</span></div>
        <div class="meta-item"><span class="meta-label">Payment Status</span><span class="meta-val">${escapeHtml(params.paymentStatus)}</span></div>
        <div class="meta-item"><span class="meta-label">Transaction Ref</span><span class="meta-val">${escapeHtml(params.transactionRef || '—')}</span></div>
      </div>
      <table>
        <thead><tr><th>Earnings / Deductions</th><th class="right">Amount</th></tr></thead>
        <tbody>
          <tr><td>Basic Pay</td><td class="right">₹${escapeHtml(Number(params.basicPay).toLocaleString('en-IN'))}</td></tr>
          <tr><td>House Rent Allowance (HRA)</td><td class="right">₹${escapeHtml(Number(params.hra).toLocaleString('en-IN'))}</td></tr>
          <tr><td>Special Allowances</td><td class="right">₹${escapeHtml(Number(params.specialAllowance).toLocaleString('en-IN'))}</td></tr>
          <tr><td>Gross Earnings</td><td class="right"><strong>₹${escapeHtml(Number(params.grossSalary).toLocaleString('en-IN'))}</strong></td></tr>
          <tr><td>PF Deduction</td><td class="right">- ₹${escapeHtml(Number(params.pfDeduction).toLocaleString('en-IN'))}</td></tr>
          <tr><td>TDS / Tax Deduction</td><td class="right">- ₹${escapeHtml(Number(params.taxDeduction).toLocaleString('en-IN'))}</td></tr>
          <tr class="total-row"><td>Net Payable Salary</td><td class="right">₹${escapeHtml(Number(params.netSalary).toLocaleString('en-IN'))}</td></tr>
        </tbody>
      </table>
    `
  );

  await exportBrandedPdf(html, `Payslip ${params.cycle}`);
}

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateTimeIST, formatReadableDate, MONTHS_2026 } from './calendar2026';

export interface PaySlipData {
  employeeName: string;
  staffId: number | null;
  phone?: string;
  monthKey: string; // e.g., '2026-12'
  payoutDate?: string;
  payoutNote?: string;
  baseEarnings: number;
  incentives: number;
  deductionsOrExpenses: number;
  thisPayoutAmount?: number;
  totalSalaryPaid: number;
  remainingBalance: number;
  presentDays: number;
  workingHoursSummary: string;
}

function pdfINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN').format(safe)}`;
}

export function getMonthTitle2026(monthKey: string): string {
  const meta = MONTHS_2026.find((m) => m.key === monthKey);
  return meta ? `${meta.fullName} 2026` : monthKey;
}

export function buildPaySlipSummaryText(data: PaySlipData): string {
  const monthTitle = getMonthTitle2026(data.monthKey);
  const netEarnable = data.baseEarnings + data.incentives - data.deductionsOrExpenses;
  return [
    `WORLDBUILDING PAYMENTS — PAY SLIP (${monthTitle})`,
    `Employee: ${data.employeeName}${data.staffId ? ` (ID #${data.staffId})` : ''}`,
    data.payoutDate ? `Payout Date: ${formatReadableDate(data.payoutDate)}` : null,
    `Base Earnings: Rs. ${Math.round(data.baseEarnings).toLocaleString('en-IN')}`,
    `Incentives Earned: Rs. ${Math.round(data.incentives).toLocaleString('en-IN')}`,
    `Deductions / Staff Expenses: Rs. ${Math.round(data.deductionsOrExpenses).toLocaleString('en-IN')}`,
    `Net Payable: Rs. ${Math.round(netEarnable).toLocaleString('en-IN')}`,
    data.thisPayoutAmount
      ? `This Payout: Rs. ${Math.round(data.thisPayoutAmount).toLocaleString('en-IN')}`
      : null,
    `Total Salary Paid: Rs. ${Math.round(data.totalSalaryPaid).toLocaleString('en-IN')}`,
    `Remaining Balance Due: Rs. ${Math.round(data.remainingBalance).toLocaleString('en-IN')}`,
    `Attendance: ${data.presentDays} Present Days | Total Hours: ${data.workingHoursSummary}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function createPaySlipPdfDoc(data: PaySlipData): { doc: jsPDF; fileName: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const monthTitle = getMonthTitle2026(data.monthKey);
  const netEarnable = data.baseEarnings + data.incentives - data.deductionsOrExpenses;

  // Clean crisp dark-slate header bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('WORLDBUILDING PAYMENTS', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`OFFICIAL EMPLOYEE SALARY PAY SLIP  •  ${monthTitle.toUpperCase()}`, 14, 21);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(new Date().toISOString())}`, 14, 27);

  // Employee Info Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 38, pageWidth - 28, 28, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(data.employeeName, 18, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Staff ID: ${data.staffId ? `ID #${data.staffId}` : 'Unlinked'}`, 18, 53);
  doc.text(`Salary Month: ${monthTitle}`, 18, 59.5);

  doc.text(`Present Days (${monthTitle}): ${data.presentDays} Days`, 105, 46);
  doc.text(`Working Hours in Office: ${data.workingHoursSummary || '—'}`, 105, 53);
  if (data.payoutDate) {
    doc.text(`Payout Date: ${formatReadableDate(data.payoutDate)}`, 105, 59.5);
  }

  // Earnings & Deductions Breakdown Table
  const rows: (string | number)[][] = [
    ['Base Daily Earnings', pdfINR(data.baseEarnings)],
    ['Incentives Added', pdfINR(data.incentives)],
    ['Deductions / Staff Expenses', `- ${pdfINR(data.deductionsOrExpenses)}`],
    ['Net Payable Amount', pdfINR(netEarnable)],
  ];
  if (data.thisPayoutAmount && data.thisPayoutAmount > 0) {
    rows.push([
      `This Payout${data.payoutNote ? ` (${data.payoutNote})` : ''}`,
      pdfINR(data.thisPayoutAmount),
    ]);
  }
  rows.push(['Total Salary Paid (2026)', pdfINR(data.totalSalaryPaid)]);
  rows.push(['Remaining Balance Due', pdfINR(data.remainingBalance)]);

  autoTable(doc, {
    startY: 73,
    head: [['Earnings / Payout Component', 'Amount']],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 3.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === rows.length - 1) {
        hookData.cell.styles.fillColor = [236, 253, 245];
        hookData.cell.styles.textColor = [6, 95, 70];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This is an official digital pay slip generated by WORLDBUILDING PAYMENTS.',
    14,
    finalY + 12
  );

  const safeName = data.employeeName.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  const fileName = `PaySlip_${safeName || 'Employee'}_${data.monthKey}.pdf`;
  return { doc, fileName };
}

export function downloadPaySlipPdf(data: PaySlipData): string {
  const { doc, fileName } = createPaySlipPdfDoc(data);
  doc.save(fileName);
  return fileName;
}

export async function sharePaySlipNative(data: PaySlipData): Promise<{
  shared: boolean;
  fallbackDownloaded?: boolean;
  message: string;
}> {
  const { doc, fileName } = createPaySlipPdfDoc(data);
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });
  const text = buildPaySlipSummaryText(data);

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Pay Slip — ${data.employeeName} (${getMonthTitle2026(data.monthKey)})`,
          text,
          files: [file],
        });
        return { shared: true, message: 'Pay slip shared via system share sheet ✓' };
      }
      await navigator.share({
        title: `Pay Slip — ${data.employeeName}`,
        text,
      });
      return { shared: true, message: 'Pay slip summary shared ✓' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { shared: false, message: 'Share cancelled.' };
      }
    }
  }

  doc.save(fileName);
  return {
    shared: false,
    fallbackDownloaded: true,
    message: `Native share unavailable on this browser — downloaded ${fileName} instead.`,
  };
}

export function openPaySlipWhatsAppShare(data: PaySlipData): void {
  const text = encodeURIComponent(buildPaySlipSummaryText(data));
  const cleanPhone = (data.phone || '').replace(/\D/g, '').slice(-10);
  const url = cleanPhone
    ? `https://wa.me/91${cleanPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

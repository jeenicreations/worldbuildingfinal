import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isVisibleInMonth } from '../store/useAppStore';
import { AppDataStore } from '../types';
import {
  formatDateTimeIST,
  getDayInfo2026,
  getMonthMetaFromIso,
} from './calendar2026';
import { formatEmployeeDisplayName } from './format';

function formatPdfMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN').format(safe)}`;
}

export function downloadDailyPdfReport(
  store: AppDataStore,
  isoDate: string,
  options?: { dailyOnly?: boolean }
): string {
  const dailyOnly = Boolean(options?.dailyOnly);
  const dayInfo = getDayInfo2026(isoDate);
  const monthMeta = getMonthMetaFromIso(isoDate);
  const monthKey = monthMeta.key;
  const staffMap = new Map(store.staffProfiles.map((s) => [s.id, s]));

  const visibleEarnings = store.earningsRoster.filter((emp) =>
    isVisibleInMonth(emp.status, emp.resignedMonth, monthKey)
  );

  const visibleEditors = (store.editorsRoster || []).filter((ed) =>
    isVisibleInMonth(ed.status, ed.resignedMonth, monthKey)
  );

  const visibleAttendance = store.attendanceRoster
    .filter((entry) => isVisibleInMonth(entry.status, entry.resignedMonth, monthKey))
    .map((entry) => ({ entry, staff: staffMap.get(entry.staffId) }))
    .filter((x) => Boolean(x.staff))
    .sort((a, b) => a.entry.staffId - b.entry.staffId);

  let totalDailyEarnings = 0;
  let totalDailyIncentives = 0;
  for (const emp of visibleEarnings) {
    totalDailyEarnings += store.dailyEarnings[emp.id]?.[isoDate] || 0;
    totalDailyIncentives += store.dailyIncentives[emp.id]?.[isoDate] || 0;
  }

  let totalDailyVideos = 0;
  for (const ed of visibleEditors) {
    totalDailyVideos += store.dailyVideos?.[ed.id]?.[isoDate] || 0;
  }

  const totalSalaryPaidToday = store.salaryPayouts
    .filter((p) => p.date === isoDate)
    .reduce((s, p) => s + p.amount, 0);

  let presentCount = 0;
  let absentCount = 0;
  for (const { entry } of visibleAttendance) {
    const rec = store.dailyAttendance[String(entry.staffId)]?.[isoDate];
    const hasIn = Boolean(rec?.checkInPhoto || rec?.checkInMethod === 'Owner Direct' || rec?.checkInTime);
    const hasOut = Boolean(rec?.checkOutPhoto || rec?.checkOutMethod === 'Owner Direct' || rec?.checkOutTime);
    if (rec && hasIn && hasOut && rec.status === 'Present') {
      presentCount += 1;
    } else {
      absentCount += 1;
    }
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`WORLDBUILDING PAYMENTS - DAILY REPORT (${dayInfo.readableDate})`, 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-BRANCH GPS FACE-MATCH ATTENDANCE & STAFF RECORDS',
    14,
    18.5
  );
  doc.text(
    `Date: ${dayInfo.fullWeekday}, ${dayInfo.readableDate} (${isoDate})   |   Generated: ${formatDateTimeIST(new Date().toISOString())}`,
    14,
    24
  );

  // Executive Summary Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 33, pageWidth - 28, 26, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('EXECUTIVE SUMMARY', 18, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Date: ${dayInfo.fullWeekday}, ${dayInfo.readableDate}`, 18, 46);
  doc.text(`Total Daily Earnings: ${formatPdfMoney(totalDailyEarnings)}`, 18, 52);
  doc.text(`Total Daily Incentives: ${formatPdfMoney(totalDailyIncentives)}`, 86, 46);
  doc.text(`Salary Paid Out Today: ${formatPdfMoney(totalSalaryPaidToday)}`, 86, 52);
  doc.text(
    `Camera Attendance: Present (${presentCount}) | Absent (${absentCount})   |   Videos Edited Today: ${totalDailyVideos}`,
    18,
    57.5
  );

  // Section A — Daily Staff Earnings, Incentives & Salary Payouts Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Section A - Daily Staff Earnings, Incentives & Salary Payouts', 14, 68);

  const sectionARows = visibleEarnings.map((emp) => {
    const linked = emp.staffId !== null ? staffMap.get(emp.staffId) : undefined;
    const eMap = store.dailyEarnings[emp.id] || {};
    const iMap = store.dailyIncentives[emp.id] || {};

    const todayEarn = eMap[isoDate] || 0;
    const todayInc = iMap[isoDate] || 0;
    const todayPaid = store.salaryPayouts
      .filter((p) => p.employeeId === emp.id && p.date === isoDate)
      .reduce((s, p) => s + p.amount, 0);

    const monthTotal =
      Object.entries(eMap)
        .filter(([dt]) => dt.startsWith(monthKey))
        .reduce((s, [, v]) => s + v, 0) +
      Object.entries(iMap)
        .filter(([dt]) => dt.startsWith(monthKey))
        .reduce((s, [, v]) => s + v, 0);

    const totalEarned2026 =
      Object.values(eMap).reduce((s, v) => s + v, 0) +
      Object.values(iMap).reduce((s, v) => s + v, 0);
    const totalTaken2026 = store.salaryPayouts
      .filter((p) => p.employeeId === emp.id)
      .reduce((s, p) => s + p.amount, 0);
    const remainingBalance = totalEarned2026 - totalTaken2026;

    return dailyOnly
      ? [
          emp.staffId ? `ID #${emp.staffId}` : 'Unlinked',
          formatEmployeeDisplayName(emp.fullName, emp.nickname),
          emp.phone || linked?.phone || '-',
          formatPdfMoney(todayEarn),
          formatPdfMoney(todayInc),
        ]
      : [
          emp.staffId ? `ID #${emp.staffId}` : 'Unlinked',
          formatEmployeeDisplayName(emp.fullName, emp.nickname),
          emp.phone || linked?.phone || '-',
          formatPdfMoney(todayEarn),
          formatPdfMoney(todayInc),
          formatPdfMoney(todayPaid),
          formatPdfMoney(monthTotal),
          formatPdfMoney(remainingBalance),
        ];
  });

  autoTable(doc, {
    startY: 71,
    head: [
      dailyOnly
        ? [
            'Staff ID',
            'Employee Name (Nickname)',
            'Phone',
            'Daily Earning',
            'Daily Incentive',
          ]
        : [
            'Staff ID',
            'Employee Name (Nickname)',
            'Phone',
            'Daily Earning',
            'Daily Incentive',
            'Salary Taken Today',
            `${monthMeta.shortName} Total`,
            'Remaining Balance',
          ],
    ],
    body:
      sectionARows.length > 0
        ? sectionARows
        : [
            dailyOnly
              ? ['-', 'No employees in Daily Earnings for this date', '-', '-', '-']
              : ['-', 'No employees in Daily Earnings for this month', '-', '-', '-', '-', '-', '-'],
          ],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Section B — Daily Staff Attendance & Camera Verification Table
  const afterA =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
  const sectionBTitleY = afterA + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Section B - Daily Staff Attendance & Live Camera Verification', 14, sectionBTitleY);

  const sectionBRows = visibleAttendance.map(({ entry, staff }) => {
    const rec = store.dailyAttendance[String(entry.staffId)]?.[isoDate];
    const hasIn = Boolean(rec?.checkInPhoto || rec?.checkInMethod === 'Owner Direct' || rec?.checkInTime);
    const hasOut = Boolean(rec?.checkOutPhoto || rec?.checkOutMethod === 'Owner Direct' || rec?.checkOutTime);
    const isPresent = Boolean(hasIn && hasOut && rec?.status === 'Present');
    const inTag = rec?.checkInMethod ? ` (${rec.checkInMethod})` : '';
    const outTag = rec?.checkOutMethod ? ` (${rec.checkOutMethod})` : '';
    const cameraStatus =
      hasIn && hasOut
        ? `Check-In${inTag} & Check-Out${outTag}`
        : hasIn
        ? `Check-Out Pending (Check-In${inTag})`
        : 'A (Absent)';

    return [
      `ID #${entry.staffId}`,
      staff ? formatEmployeeDisplayName(staff.fullName, staff.nickname) : `Staff #${entry.staffId}`,
      isPresent ? 'P (Present)' : hasIn && rec?.status === 'Present' ? 'A (Pending)' : 'A (Absent)',
      rec?.checkInTime || '-',
      rec?.checkOutTime || '-',
      rec?.totalDuration || '-',
      cameraStatus,
    ];
  });

  autoTable(doc, {
    startY: sectionBTitleY + 3,
    head: [
      [
        'Staff ID',
        'Employee Name (Nickname)',
        'Status',
        'Check-In Time',
        'Check-Out Time',
        'Total Working Hours',
        'Camera Proof Status',
      ],
    ],
    body:
      sectionBRows.length > 0
        ? sectionBRows
        : [['-', 'No staff in Attendance Roster for this month', '-', '-', '-', '-', '-']],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Section C — Editors Daily Videos Log
  const afterB =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 175;
  const sectionCTitleY = afterB + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Section C - Editors Daily Videos Log', 14, sectionCTitleY);

  const sectionCRows = visibleEditors.map((ed) => {
    const vMap = store.dailyVideos?.[ed.id] || {};
    const todayVideos = vMap[isoDate] || 0;
    const monthVideos = Object.entries(vMap)
      .filter(([dt]) => dt.startsWith(monthKey))
      .reduce((s, [, v]) => s + v, 0);
    const total2026Videos = Object.values(vMap).reduce((s, v) => s + v, 0);
    return [
      ed.staffId ? `ID #${ed.staffId}` : 'Unlinked',
      formatEmployeeDisplayName(ed.fullName, ed.nickname),
      String(todayVideos),
      String(monthVideos),
      String(total2026Videos),
    ];
  });

  autoTable(doc, {
    startY: sectionCTitleY + 3,
    head: [
      [
        'Staff ID',
        'Editor Name (Nickname)',
        'Videos Today',
        `${monthMeta.shortName} Videos`,
        '2026 Total Videos',
      ],
    ],
    body:
      sectionCRows.length > 0
        ? sectionCRows
        : [['-', 'No editors in Videos Log for this month', '-', '-', '-']],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [3, 105, 161], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const filename = `WORLDBUILDING_PAYMENTS_${isoDate}.pdf`;
  doc.save(filename);
  return filename;
}

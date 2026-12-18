export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function formatAadhaar(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 12);
  return clean.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function cleanDigits(value: string, maxLen: number): string {
  return value.replace(/\D/g, '').slice(0, maxLen);
}

export function getInitials(fullName: string, nickname?: string): string {
  const src = (fullName || nickname || 'W').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function formatEmployeeDisplayName(fullName: string, nickname?: string): string {
  const f = fullName.trim();
  const n = (nickname || '').trim();
  if (n && n.toLowerCase() !== f.toLowerCase()) {
    return `${f} (${n})`;
  }
  return f;
}

export function isEditorStaff(staff?: { nickname?: string; jobRole?: string } | null): boolean {
  if (!staff) return false;
  const hay = `${staff.nickname || ''} ${staff.jobRole || ''}`.toLowerCase();
  return hay.includes('editor') || hay.includes('editing');
}

export function hasAttendanceCheckIn(rec?: {
  status?: string;
  checkInTime?: string;
  checkInPhoto?: string;
  checkInMethod?: string;
}): boolean {
  if (!rec || rec.status !== 'Present') return false;
  return Boolean(rec.checkInPhoto || rec.checkInMethod === 'Owner Direct' || rec.checkInTime);
}

export function hasAttendanceCheckOut(rec?: {
  status?: string;
  checkOutTime?: string;
  checkOutPhoto?: string;
  checkOutMethod?: string;
}): boolean {
  if (!rec || rec.status !== 'Present') return false;
  return Boolean(rec.checkOutPhoto || rec.checkOutMethod === 'Owner Direct' || rec.checkOutTime);
}

/**
 * Strict Morning + Evening Scan Rule:
 * Morning Check-In + Evening Check-Out = P (Present).
 * Check-In without Check-Out remains A (Absent) with "Check-Out Pending".
 */
export function isAttendanceRecordPresent(rec?: {
  status?: string;
  checkInTime?: string;
  checkInPhoto?: string;
  checkInMethod?: string;
  checkOutTime?: string;
  checkOutPhoto?: string;
  checkOutMethod?: string;
}): boolean {
  return hasAttendanceCheckIn(rec) && hasAttendanceCheckOut(rec);
}

export function getAttendanceDaySummary(rec?: {
  status?: string;
  checkInTime?: string;
  checkInPhoto?: string;
  checkInMethod?: string;
  checkOutTime?: string;
  checkOutPhoto?: string;
  checkOutMethod?: string;
}): {
  code: 'P' | 'A';
  label: string;
  checkOutPending: boolean;
  checkedIn: boolean;
  checkedOut: boolean;
} {
  const checkedIn = hasAttendanceCheckIn(rec);
  const checkedOut = hasAttendanceCheckOut(rec);
  if (checkedIn && checkedOut) {
    return { code: 'P', label: 'P (Present)', checkOutPending: false, checkedIn: true, checkedOut: true };
  }
  if (checkedIn && !checkedOut) {
    return { code: 'A', label: 'A (Absent)', checkOutPending: true, checkedIn: true, checkedOut: false };
  }
  return { code: 'A', label: 'A (Absent)', checkOutPending: false, checkedIn: false, checkedOut: false };
}

export function buildOverdue11AmWhatsAppHref(staff: {
  fullName: string;
  phone?: string;
}): string {
  const digits = cleanDigits(staff.phone || '', 10);
  const msg = encodeURIComponent(
    `Good morning ${staff.fullName}, we noticed you have not checked in at the office by 11:00 AM today. Please let us know the reason for your absence / delay today. — WORLDBUILDING`
  );
  return digits.length === 10
    ? `https://wa.me/91${digits}?text=${msg}`
    : `https://wa.me/?text=${msg}`;
}

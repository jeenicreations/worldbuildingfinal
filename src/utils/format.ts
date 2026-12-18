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

export function isAttendanceRecordPresent(rec?: {
  status?: string;
  checkInPhoto?: string;
  checkOutPhoto?: string;
  checkInMethod?: string;
  checkOutMethod?: string;
}): boolean {
  if (!rec || rec.status !== 'Present') return false;
  return Boolean(
    rec.checkInPhoto ||
      rec.checkOutPhoto ||
      rec.checkInMethod === 'Owner Direct' ||
      rec.checkOutMethod === 'Owner Direct'
  );
}

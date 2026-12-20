const STAFF_APK_EMP_ID_KEY = 'wb_staff_apk_emp_id_v1';

export function buildEmployeePortalPath(staff: {
  id: number;
  fullName: string;
  nickname?: string;
}): string {
  const baseName = (staff.nickname || staff.fullName || 'Staff')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safeName = baseName || 'Staff';
  return `/?emp=${safeName}_ID${staff.id}`;
}

export function buildEmployeePortalUrl(staff: {
  id: number;
  fullName: string;
  nickname?: string;
}): string {
  const path = buildEmployeePortalPath(staff);
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function buildStaffApkUrl(staff?: {
  id: number;
  fullName: string;
  nickname?: string;
}): string {
  const path = staff ? `${buildEmployeePortalPath(staff)}&mode=staff_apk` : '/?mode=staff_apk';
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function buildGoogleDataUrl(staff?: {
  id: number;
  fullName: string;
  nickname?: string;
}): string {
  const path = staff ? `${buildEmployeePortalPath(staff)}&mode=google_data` : '/?mode=google_data';
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function isStaffApkModeFromSearch(search: string): boolean {
  try {
    const params = new URLSearchParams(search);
    return params.get('mode') === 'staff_apk';
  } catch {
    return false;
  }
}

export function isGoogleDataModeFromSearch(search: string): boolean {
  try {
    const params = new URLSearchParams(search);
    return params.get('mode') === 'google_data';
  } catch {
    return false;
  }
}

export function getSavedStaffApkEmpId(): number | null {
  try {
    const raw = localStorage.getItem(STAFF_APK_EMP_ID_KEY);
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveStaffApkEmpId(empId: number | null): void {
  try {
    if (empId && empId > 0) {
      localStorage.setItem(STAFF_APK_EMP_ID_KEY, String(empId));
    } else {
      localStorage.removeItem(STAFF_APK_EMP_ID_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function parseEmployeePortalIdFromSearch(search: string): number | null {
  try {
    const params = new URLSearchParams(search);
    const empParam = params.get('emp');
    if (empParam) {
      const idMatch = empParam.match(/_ID(\d+)$/i) || empParam.match(/^(\d+)$/);
      if (idMatch) {
        const idNum = parseInt(idMatch[1], 10);
        if (Number.isFinite(idNum) && idNum > 0) return idNum;
      }
    }

    const legacyEmpId = params.get('empId');
    if (legacyEmpId) {
      const parsed = parseInt(legacyEmpId, 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

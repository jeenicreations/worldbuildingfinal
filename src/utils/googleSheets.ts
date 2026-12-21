import { AppDataStore } from '../types';
import {
  DAYS_BY_MONTH,
  MONTHS_2026,
  calculateAgeFromDOB,
  formatDateTimeIST,
  formatReadableDate,
} from './calendar2026';
import { formatEmployeeDisplayName } from './format';

// Universal Shared Cloud Database Endpoint (Mobile <-> Google Sheets <-> Laptop)
// Paste your deployed Google Apps Script Web App URL here (or configure via Settings / VITE_GOOGLE_SHEETS_URL)
export const CLOUD_SYNC_URL = 'YOUR_GOOGLE_APPS_SCRIPT_EXEC_URL_HERE';

export const DEFAULT_GAS_WEB_APP_URL = (
  import.meta.env.VITE_GOOGLE_SHEETS_URL || CLOUD_SYNC_URL
).trim();
export const DEFAULT_GOOGLE_SHEETS_URL = DEFAULT_GAS_WEB_APP_URL;

export function isValidCloudSyncUrl(url: string | undefined | null): boolean {
  const trimmed = (url || '').trim();
  return (
    Boolean(trimmed) &&
    trimmed !== 'YOUR_GOOGLE_APPS_SCRIPT_EXEC_URL_HERE' &&
    /^https?:\/\//i.test(trimmed)
  );
}

export interface CloudFetchResult {
  ok: boolean;
  hasCloudData: boolean;
  state?: Partial<AppDataStore>;
  message: string;
}

export async function fetchCloudStateFromSheets(url: string): Promise<CloudFetchResult> {
  const trimmed = url.trim();
  if (!isValidCloudSyncUrl(trimmed)) {
    return { ok: false, hasCloudData: false, message: 'No Google Sheets Web App URL configured.' };
  }

  try {
    const separator = trimmed.includes('?') ? '&' : '?';
    const res = await fetch(`${trimmed}${separator}action=FETCH_ALL&t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!res.ok) {
      return { ok: false, hasCloudData: false, message: `HTTP ${res.status} from Google Sheets.` };
    }
    const json = (await res.json()) as {
      status?: string;
      hasCloudData?: boolean;
      state?: Partial<AppDataStore>;
      message?: string;
    };

    if (json.status === 'success') {
      return {
        ok: true,
        hasCloudData: Boolean(json.hasCloudData && json.state),
        state: json.state,
        message: json.hasCloudData ? 'Cloud state fetched from Google Sheets.' : 'Google Sheet ready (empty).',
      };
    }

    return {
      ok: false,
      hasCloudData: false,
      message: json.message || 'Apps Script returned an error on FETCH_ALL.',
    };
  } catch (err) {
    return {
      ok: false,
      hasCloudData: false,
      message: err instanceof Error ? err.message : 'Failed to fetch from Google Sheets.',
    };
  }
}

export function buildFullCloudSyncPayload(store: AppDataStore, actionName = 'SYNC_FULL_STATE') {
  const staffMap = new Map(store.staffProfiles.map((s) => [s.id, s]));
  const empMap = new Map(store.earningsRoster.map((e) => [e.id, e]));
  const nowIst = formatDateTimeIST(new Date().toISOString());

  // 1. Jan 2026 .. Dec 2026 rows matching Code.gs headers
  const monthlySheets = MONTHS_2026.map((month) => {
    const days = DAYS_BY_MONTH[month.index];
    const rows: Array<Array<string | number>> = [];

    for (const emp of store.earningsRoster) {
      const eMap = store.dailyEarnings[emp.id] || {};
      const iMap = store.dailyIncentives[emp.id] || {};
      const linked = emp.staffId !== null ? staffMap.get(emp.staffId) : undefined;
      const phone = emp.phone || linked?.phone || '-';
      const monthTotal =
        Object.entries(eMap)
          .filter(([dt]) => dt.startsWith(month.key))
          .reduce((s, [, v]) => s + v, 0) +
        Object.entries(iMap)
          .filter(([dt]) => dt.startsWith(month.key))
          .reduce((s, [, v]) => s + v, 0);
      const grand2026 =
        Object.values(eMap).reduce((s, v) => s + v, 0) +
        Object.values(iMap).reduce((s, v) => s + v, 0);

      for (const day of days) {
        const amt = eMap[day.isoDate] || 0;
        if (amt > 0) {
          rows.push([
            emp.staffId ? `ID #${emp.staffId}` : 'Unlinked',
            formatEmployeeDisplayName(emp.fullName, emp.nickname),
            phone,
            day.isoDate,
            day.readableDate,
            amt,
            monthTotal,
            grand2026,
            nowIst,
          ]);
        }
      }
    }
    return { tabName: month.sheetTabName, rows };
  });

  // 2. Daily Incentives 2026
  const incentives2026: Array<Array<string | number>> = [];
  for (const emp of store.earningsRoster) {
    const iMap = store.dailyIncentives[emp.id] || {};
    const linked = emp.staffId !== null ? staffMap.get(emp.staffId) : undefined;
    const phone = emp.phone || linked?.phone || '-';
    const yearIncTotal = Object.values(iMap).reduce((s, v) => s + v, 0);

    for (const [isoDate, amt] of Object.entries(iMap).sort(([a], [b]) => a.localeCompare(b))) {
      if (amt > 0) {
        const monthKey = isoDate.slice(0, 7);
        const monthMeta = MONTHS_2026.find((m) => m.key === monthKey);
        const monthIncTotal = Object.entries(iMap)
          .filter(([dt]) => dt.startsWith(monthKey))
          .reduce((s, [, v]) => s + v, 0);

        incentives2026.push([
          emp.staffId ? `ID #${emp.staffId}` : 'Unlinked',
          formatEmployeeDisplayName(emp.fullName, emp.nickname),
          phone,
          monthMeta ? monthMeta.sheetTabName : monthKey,
          isoDate,
          formatReadableDate(isoDate),
          amt,
          monthIncTotal,
          yearIncTotal,
          nowIst,
        ]);
      }
    }
  }

  // 3. Staff Attendance 2026
  const attendance2026: Array<Array<string | number>> = [];
  for (const entry of store.attendanceRoster) {
    const staff = staffMap.get(entry.staffId);
    const attMap = store.dailyAttendance[String(entry.staffId)] || {};
    for (const [isoDate, rec] of Object.entries(attMap).sort(([a], [b]) => a.localeCompare(b))) {
      const monthKey = isoDate.slice(0, 7);
      const monthMeta = MONTHS_2026.find((m) => m.key === monthKey);
      const hasIn = Boolean(rec.checkInPhoto || rec.checkInMethod === 'Owner Direct' || rec.checkInTime);
      const hasOut = Boolean(rec.checkOutPhoto || rec.checkOutMethod === 'Owner Direct' || rec.checkOutTime);
      const hasPhoto = Boolean(rec.checkInPhoto || rec.checkOutPhoto);
      const isDirectPresent = Boolean(
        rec.checkInMethod === 'Owner Direct' || rec.checkOutMethod === 'Owner Direct'
      );
      const isStrictPresent = hasIn && hasOut && rec.status === 'Present';
      const methodParts = [
        rec.checkInTime ? `In: ${rec.checkInMethod || 'Manual Snap'}` : null,
        rec.checkOutTime ? `Out: ${rec.checkOutMethod || 'Manual Snap'}` : null,
      ].filter(Boolean);
      const verificationSummary = !hasIn
        ? 'Auto Absent'
        : !hasOut
          ? `Check-Out Pending (${methodParts.join(' • ')})`
          : hasPhoto
            ? `Live Camera Verified (${methodParts.join(' • ')})`
            : isDirectPresent
              ? `Owner Logged (${methodParts.join(' • ')})`
              : 'Verified';
      attendance2026.push([
        `ID #${entry.staffId}`,
        staff ? formatEmployeeDisplayName(staff.fullName, staff.nickname) : `Staff #${entry.staffId}`,
        staff?.phone || '-',
        monthMeta ? monthMeta.sheetTabName : monthKey,
        isoDate,
        formatReadableDate(isoDate),
        isStrictPresent ? 'P (Present)' : hasIn && rec.status === 'Present' ? 'A (Check-Out Pending)' : 'A (Absent)',
        rec.checkInTime || '-',
        rec.checkOutTime || '-',
        rec.totalDuration || '-',
        verificationSummary,
        nowIst,
      ]);
    }
  }

  // Append Owner Live Location (GPS) Attendance rows so Attendance sheet includes Owner records
  for (const [isoDate, oRec] of Object.entries(store.ownerAttendance || {}).sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    const monthKey = isoDate.slice(0, 7);
    const monthMeta = MONTHS_2026.find((m) => m.key === monthKey);
    const gpsInfo = oRec.checkOutGps || oRec.checkInGps;
    const coordsText = gpsInfo
      ? `GPS: ${gpsInfo.lat.toFixed(5)}, ${gpsInfo.lng.toFixed(5)} (${gpsInfo.distanceMeters}m${gpsInfo.branchLabel ? ` • ${gpsInfo.branchLabel}` : ''})`
      : 'Owner GPS';
    attendance2026.push([
      'OWNER',
      'OWNER (WORLDBUILDING)',
      store.ownerProfile?.phone || '-',
      monthMeta ? monthMeta.sheetTabName : monthKey,
      isoDate,
      formatReadableDate(isoDate),
      'Live Location Recorded ✓',
      oRec.checkInTime || '-',
      oRec.checkOutTime || '-',
      oRec.totalDuration || '-',
      coordsText,
      nowIst,
    ]);
  }

  // 3b. Editors Videos 2026
  const editorsVideos2026: Array<Array<string | number>> = [];
  for (const ed of store.editorsRoster || []) {
    const vMap = store.dailyVideos?.[ed.id] || {};
    const dMap = store.dailyVideoDetails?.[ed.id] || {};
    const linked = ed.staffId !== null ? staffMap.get(ed.staffId) : undefined;
    const phone = ed.phone || linked?.phone || '-';
    const allDates = Array.from(new Set([...Object.keys(vMap), ...Object.keys(dMap)])).sort();
    const yearVideosTotal = allDates.reduce(
      (s, dt) => s + (dMap[dt]?.total ?? vMap[dt] ?? 0),
      0
    );

    for (const isoDate of allDates) {
      const detail = dMap[isoDate];
      const cnt = detail?.total ?? vMap[isoDate] ?? 0;
      const specialLabel =
        detail?.specialType === 'Other'
          ? `Other${detail.specialNote ? `: ${detail.specialNote}` : ''}`
          : detail?.specialType || detail?.specialNote || '-';
      if (cnt > 0 || (detail && (detail.specialType || detail.specialNote))) {
        const monthKey = isoDate.slice(0, 7);
        const monthMeta = MONTHS_2026.find((m) => m.key === monthKey);
        const monthVideosTotal = allDates
          .filter((dt) => dt.startsWith(monthKey))
          .reduce((s, dt) => s + (dMap[dt]?.total ?? vMap[dt] ?? 0), 0);

        editorsVideos2026.push([
          ed.staffId ? `ID #${ed.staffId}` : 'Unlinked',
          formatEmployeeDisplayName(ed.fullName, ed.nickname),
          phone,
          monthMeta ? monthMeta.sheetTabName : monthKey,
          isoDate,
          formatReadableDate(isoDate),
          detail ? detail.visual : 0,
          detail ? detail.strong : 0,
          detail ? detail.modelVisual : 0,
          cnt,
          cnt < 20 ? specialLabel : '-',
          monthVideosTotal,
          yearVideosTotal,
          nowIst,
        ]);
      }
    }
  }

  // 4. Staff Personal Details
  const staffPersonalDetails = store.staffProfiles.map((s) => {
    const age = calculateAgeFromDOB(s.dob);
    return [
      s.id,
      s.fullName,
      s.nickname,
      formatEmployeeDisplayName(s.fullName, s.nickname),
      s.phone,
      `${s.mobileDeviceBrand} ${s.mobileDeviceModel}`.trim(),
      s.caste || '-',
      s.subCaste || '-',
      s.aadhaar || '-',
      s.aadhaarFrontPhoto ? 'Uploaded ✓' : 'Missing',
      s.aadhaarBackPhoto ? 'Uploaded ✓' : 'Missing',
      s.fatherPhone || '-',
      s.villageCity || '-',
      s.address || '-',
      s.dob || '-',
      age !== null ? `${age} Years` : '-',
      s.maritalStatus,
      s.degreeStatus,
      s.courseSpecialization || '-',
      s.joiningDate || '-',
      s.jobRole || '-',
      s.bloodGroup || '-',
      s.upiId || '-',
      s.colorHex,
      s.status === 'resigned' ? 'Resigned' : 'Active',
      nowIst,
    ];
  });

  // 5. Master Summary 2026
  const masterSummary2026 = store.earningsRoster.map((emp) => {
    const linked = emp.staffId !== null ? staffMap.get(emp.staffId) : undefined;
    const baseEarnings = Object.values(store.dailyEarnings[emp.id] || {}).reduce((a, b) => a + b, 0);
    const incTotal = Object.values(store.dailyIncentives[emp.id] || {}).reduce((a, b) => a + b, 0);
    const combined = baseEarnings + incTotal;
    const taken = store.salaryPayouts
      .filter((p) => p.employeeId === emp.id)
      .reduce((a, p) => a + p.amount, 0);
    return [
      emp.staffId ? `ID #${emp.staffId}` : 'Unlinked',
      formatEmployeeDisplayName(emp.fullName, emp.nickname),
      emp.phone || linked?.phone || '-',
      emp.status === 'resigned' ? 'Resigned' : 'Active',
      emp.resignedMonth || '-',
      baseEarnings,
      incTotal,
      combined,
      taken,
      combined - taken,
      nowIst,
    ];
  });

  // 6. Salary Payouts 2026
  const salaryPayouts2026 = store.salaryPayouts.map((p) => {
    const emp = empMap.get(p.employeeId);
    const linked = emp?.staffId != null ? staffMap.get(emp.staffId) : undefined;
    const earned = emp
      ? Object.values(store.dailyEarnings[emp.id] || {}).reduce((a, b) => a + b, 0) +
        Object.values(store.dailyIncentives[emp.id] || {}).reduce((a, b) => a + b, 0)
      : 0;
    const taken = store.salaryPayouts
      .filter((x) => x.employeeId === p.employeeId)
      .reduce((a, x) => a + x.amount, 0);
    return [
      emp?.staffId ? `ID #${emp.staffId}` : 'Unlinked',
      emp ? formatEmployeeDisplayName(emp.fullName, emp.nickname) : p.employeeId,
      emp?.phone || linked?.phone || '-',
      p.salaryForMonth || p.date.slice(0, 7),
      p.date,
      formatReadableDate(p.date),
      p.amount,
      p.note || '-',
      earned - taken,
      formatDateTimeIST(p.timestamp),
    ];
  });

  // 7. Old Employees
  const oldEmployees = store.oldEmployees.map((old) => [
    old.staffId ? `ID #${old.staffId}` : old.employeeId,
    formatEmployeeDisplayName(old.fullName, old.nickname),
    (old.staffId ? staffMap.get(old.staffId)?.phone : '') || '-',
    old.resignedMonth,
    formatReadableDate(old.resignedDate),
    old.finalTotals.combinedEarned2026,
    nowIst,
  ]);

  // 8. Recently Deleted & Audit Log
  const recentlyDeletedAuditLog = store.recentlyDeleted.map((item) => [
    'DELETE_RECORD',
    item.deleteId,
    item.label,
    item.category,
    item.recordDate || '-',
    item.amount ?? 0,
    'Verified via Admin Password',
    formatDateTimeIST(item.deletedAt),
  ]);

  // 9. Google Maps Leads 2026
  const googleMapsLeads2026 = (store.submittedLeads || []).map((lead) => [
    lead.date,
    lead.editorStaffId ? `ID #${lead.editorStaffId}` : lead.editorId,
    lead.editorName,
    lead.companyName,
    lead.phone,
    lead.address || '-',
    lead.category || '-',
    formatDateTimeIST(lead.createdAt),
  ]);

  // 10. Staff Messages 2026
  const staffMessages2026 = (store.staffMessages || []).map((msg) => {
    const sp = staffMap.get(msg.staffId);
    const kind = msg.audioDataUrl ? 'Voice' : msg.photoDataUrl ? 'Photo' : 'Text';
    return [
      `ID #${msg.staffId}`,
      sp ? formatEmployeeDisplayName(sp.fullName, sp.nickname) : msg.senderName,
      msg.sender === 'owner' ? 'Owner Reply' : 'Staff Message',
      kind,
      msg.text || (msg.audioDataUrl ? '[Voice Clip]' : '[Photo Attachment]'),
      formatDateTimeIST(msg.createdAt),
    ];
  });

  // Full cloud snapshot for Mobile <-> Laptop granular record-level sync
  const fullState = {
    version: 2,
    staffProfiles: store.staffProfiles,
    earningsRoster: store.earningsRoster,
    dailyEarnings: store.dailyEarnings,
    dailyEarningsUpdatedAt: store.dailyEarningsUpdatedAt || {},
    dailyIncentives: store.dailyIncentives,
    dailyIncentivesUpdatedAt: store.dailyIncentivesUpdatedAt || {},
    editorsRoster: store.editorsRoster || [],
    dailyVideos: store.dailyVideos || {},
    dailyVideosUpdatedAt: store.dailyVideosUpdatedAt || {},
    dailyVideoDetails: store.dailyVideoDetails || {},
    attendanceRoster: store.attendanceRoster,
    dailyAttendance: store.dailyAttendance,
    salaryPayouts: store.salaryPayouts,
    oldEmployees: store.oldEmployees,
    recentlyDeleted: store.recentlyDeleted,
    ownerProfile: store.ownerProfile || { photo: '', phone: '', updatedAt: 0 },
    ownerAttendance: store.ownerAttendance || {},
    submittedLeads: store.submittedLeads || [],
    staffMessages: store.staffMessages || [],
    tombstones: store.tombstones || {},
    idSequenceCounter: store.idSequenceCounter,
  };

  return {
    action: actionName,
    sheetTitle: store.settings.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
    syncedAt: new Date().toISOString(),
    fullState,
    tables: {
      monthlySheets,
      incentives2026,
      editorsVideos2026,
      attendance2026,
      staffPersonalDetails,
      masterSummary2026,
      salaryPayouts2026,
      oldEmployees,
      recentlyDeletedAuditLog,
      googleMapsLeads2026,
      staffMessages2026,
    },
  };
}

export async function pushFullStateToSheets(
  url: string,
  store: AppDataStore,
  actionName = 'SYNC_FULL_STATE'
): Promise<{ ok: boolean; message: string }> {
  const trimmed = url.trim();
  if (!isValidCloudSyncUrl(trimmed)) {
    return { ok: false, message: 'No valid Google Apps Script Web App URL configured.' };
  }

  const payload = buildFullCloudSyncPayload(store, actionName);

  try {
    const res = await fetch(trimmed, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const text = await res.text();
      try {
        const json = JSON.parse(text);
        if (json && (json.status === 'success' || json.status === 'ok')) {
          return { ok: true, message: 'Cloud Synced to Google Sheets ✓' };
        }
        return { ok: false, message: json.message || 'Apps Script returned an error.' };
      } catch {
        return { ok: true, message: 'Cloud Synced to Google Sheets ✓' };
      }
    }

    return { ok: false, message: `HTTP ${res.status} from Google Apps Script.` };
  } catch (err) {
    try {
      await fetch(trimmed, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return { ok: true, message: 'Cloud sync dispatched to Google Sheets.' };
    } catch (innerErr) {
      return {
        ok: false,
        message: innerErr instanceof Error ? innerErr.message : String(err),
      };
    }
  }
}

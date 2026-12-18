// Complete 2026 Calendar Engine (Non-Leap Year: 12 Months, 365 Total Days)
// Strictly configured for 2026-01-01 through 2026-12-31 with IST (Asia/Kolkata) support

export interface Month2026Meta {
  index: number; // 0..11
  monthNumber: number; // 1..12
  key: string; // '2026-01' .. '2026-12'
  shortName: string; // 'Jan' .. 'Dec'
  fullName: string; // 'January' .. 'December'
  daysCount: number; // 31, 28, 31, ...
  sheetTabName: string; // 'Jan 2026' .. 'Dec 2026'
}

export interface Day2026Info {
  isoDate: string; // 'YYYY-MM-DD'
  day: number; // 1..31
  monthIndex: number; // 0..11
  monthKey: string; // 'YYYY-MM'
  weekdayIndex: number; // 0 (Sun) .. 6 (Sat)
  shortWeekday: string; // 'Sun' .. 'Sat'
  fullWeekday: string; // 'Sunday' .. 'Saturday'
  readableDate: string; // '13 Dec 2026'
  longFormatted: string; // 'Sunday, 13 December 2026'
  bannerTitle: string; // 'Sunday, December 13, 2026'
}

export const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const MONTHS_2026: readonly Month2026Meta[] = [
  { index: 0, monthNumber: 1, key: '2026-01', shortName: 'Jan', fullName: 'January', daysCount: 31, sheetTabName: 'Jan 2026' },
  { index: 1, monthNumber: 2, key: '2026-02', shortName: 'Feb', fullName: 'February', daysCount: 28, sheetTabName: 'Feb 2026' },
  { index: 2, monthNumber: 3, key: '2026-03', shortName: 'Mar', fullName: 'March', daysCount: 31, sheetTabName: 'Mar 2026' },
  { index: 3, monthNumber: 4, key: '2026-04', shortName: 'Apr', fullName: 'April', daysCount: 30, sheetTabName: 'Apr 2026' },
  { index: 4, monthNumber: 5, key: '2026-05', shortName: 'May', fullName: 'May', daysCount: 31, sheetTabName: 'May 2026' },
  { index: 5, monthNumber: 6, key: '2026-06', shortName: 'Jun', fullName: 'June', daysCount: 30, sheetTabName: 'Jun 2026' },
  { index: 6, monthNumber: 7, key: '2026-07', shortName: 'Jul', fullName: 'July', daysCount: 31, sheetTabName: 'Jul 2026' },
  { index: 7, monthNumber: 8, key: '2026-08', shortName: 'Aug', fullName: 'August', daysCount: 31, sheetTabName: 'Aug 2026' },
  { index: 8, monthNumber: 9, key: '2026-09', shortName: 'Sep', fullName: 'September', daysCount: 30, sheetTabName: 'Sep 2026' },
  { index: 9, monthNumber: 10, key: '2026-10', shortName: 'Oct', fullName: 'October', daysCount: 31, sheetTabName: 'Oct 2026' },
  { index: 10, monthNumber: 11, key: '2026-11', shortName: 'Nov', fullName: 'November', daysCount: 30, sheetTabName: 'Nov 2026' },
  { index: 11, monthNumber: 12, key: '2026-12', shortName: 'Dec', fullName: 'December', daysCount: 31, sheetTabName: 'Dec 2026' },
] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');

// Build deterministic 365-day lookup map for 2026 using UTC date math (immune to local DST/TZ shifts)
export const ALL_2026_DAYS: Day2026Info[] = [];
export const DAYS_BY_ISO: Record<string, Day2026Info> = {};
export const DAYS_BY_MONTH: Record<number, Day2026Info[]> = {};

for (const month of MONTHS_2026) {
  const monthDays: Day2026Info[] = [];
  for (let d = 1; d <= month.daysCount; d++) {
    const utcDate = new Date(Date.UTC(2026, month.index, d));
    const weekdayIndex = utcDate.getUTCDay();
    const shortWeekday = SHORT_WEEKDAYS[weekdayIndex];
    const fullWeekday = FULL_WEEKDAYS[weekdayIndex];
    const isoDate = `2026-${pad2(month.monthNumber)}-${pad2(d)}`;
    const readableDate = `${pad2(d)} ${month.shortName} 2026`;
    const longFormatted = `${fullWeekday}, ${d} ${month.fullName} 2026`;
    const bannerTitle = `${fullWeekday}, ${month.fullName} ${d}, 2026`;

    const info: Day2026Info = {
      isoDate,
      day: d,
      monthIndex: month.index,
      monthKey: month.key,
      weekdayIndex,
      shortWeekday,
      fullWeekday,
      readableDate,
      longFormatted,
      bannerTitle,
    };

    monthDays.push(info);
    ALL_2026_DAYS.push(info);
    DAYS_BY_ISO[isoDate] = info;
  }
  DAYS_BY_MONTH[month.index] = monthDays;
}

/**
 * Returns today's exact ISO date in Indian Standard Time (Asia/Kolkata).
 * If system clock is outside 2026, clamps cleanly to 2026-01-01 or 2026-12-31
 * so the 2026 calendar engine always lands on a valid 2026 date.
 */
export function getTodayIST2026(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const istDate = formatter.format(new Date()); // YYYY-MM-DD
    if (DAYS_BY_ISO[istDate]) return istDate;
    if (istDate < '2026-01-01') return '2026-01-01';
    return '2026-12-31';
  } catch {
    return '2026-12-13';
  }
}

/**
 * Returns the previous day in 2026 (even across month boundaries like Dec 1 -> Nov 30).
 * Clamps at '2026-01-01'.
 */
export function getAdjacentDay2026(isoDate: string, delta: -1 | 1): string {
  const idx = ALL_2026_DAYS.findIndex((d) => d.isoDate === isoDate);
  if (idx === -1) return getTodayIST2026();
  const nextIdx = Math.max(0, Math.min(ALL_2026_DAYS.length - 1, idx + delta));
  return ALL_2026_DAYS[nextIdx].isoDate;
}

export function getYesterdayIST2026(): string {
  return getAdjacentDay2026(getTodayIST2026(), -1);
}

/**
 * Returns the Monday-Sunday ISO bounds of the current active week in IST.
 * Automatically advances every Monday so previous weeks drop out of Manager view.
 */
export function getCurrentWeekBoundsIST(refIsoDate?: string): {
  weekStartIso: string;
  weekEndIso: string;
  label: string;
} {
  const target = refIsoDate && DAYS_BY_ISO[refIsoDate] ? refIsoDate : getTodayIST2026();
  const idx = ALL_2026_DAYS.findIndex((d) => d.isoDate === target);
  if (idx === -1) {
    return { weekStartIso: target, weekEndIso: target, label: formatReadableDate(target) };
  }
  const info = ALL_2026_DAYS[idx];
  const mondayOffset = info.weekdayIndex === 0 ? -6 : 1 - info.weekdayIndex;
  const startIdx = Math.max(0, idx + mondayOffset);
  const endIdx = Math.min(ALL_2026_DAYS.length - 1, idx + mondayOffset + 6);
  const weekStartIso = ALL_2026_DAYS[startIdx].isoDate;
  const weekEndIso = ALL_2026_DAYS[endIdx].isoDate;
  return {
    weekStartIso,
    weekEndIso,
    label: `${formatReadableDate(weekStartIso).replace(' 2026', '')} – ${formatReadableDate(weekEndIso)}`,
  };
}

export function getDayInfo2026(isoDate: string): Day2026Info {
  return DAYS_BY_ISO[isoDate] || DAYS_BY_ISO['2026-12-13'];
}

export function getMonthMetaFromIso(isoDate: string): Month2026Meta {
  const monthIdx = Number(isoDate.slice(5, 7)) - 1;
  return MONTHS_2026[monthIdx] || MONTHS_2026[11];
}

export function formatReadableDate(isoDate: string): string {
  if (DAYS_BY_ISO[isoDate]) return DAYS_BY_ISO[isoDate].readableDate;
  if (!isoDate) return '—';
  const dt = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatStatementDate(isoDate: string): string {
  const info = DAYS_BY_ISO[isoDate];
  if (info) return `${info.readableDate}, ${info.shortWeekday}`;
  return formatReadableDate(isoDate);
}

export function formatDateTimeIST(isoTimestamp: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoTimestamp));
  } catch {
    return isoTimestamp;
  }
}

export function calculateAgeFromDOB(dob: string): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const todayIso = getTodayIST2026();
  const [ty, tm, td] = todayIso.split('-').map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function formatISTTimeOnly(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

export function getISTHour24(date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(date);
    const hourStr = parts.find((p) => p.type === 'hour')?.value || '12';
    const n = Number(hourStr);
    return Number.isFinite(n) ? n % 24 : 12;
  } catch {
    return date.getHours();
  }
}

export function getISTHourMinute(date: Date = new Date()): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value || '0') % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value || '0');
    return { hour: h, minute: m };
  } catch {
    return { hour: date.getHours(), minute: date.getMinutes() };
  }
}

export function computeWorkingDuration(
  checkInIso?: string,
  checkOutIso?: string
): { label: string; totalMinutes: number } {
  if (!checkInIso || !checkOutIso) {
    return { label: '—', totalMinutes: 0 };
  }
  const start = new Date(checkInIso).getTime();
  const end = new Date(checkOutIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { label: '0m', totalMinutes: 0 };
  }
  const totalMinutes = Math.round((end - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours <= 0) return { label: `${mins}m`, totalMinutes };
  if (mins === 0) return { label: `${hours}h 00m`, totalMinutes };
  return { label: `${hours}h ${String(mins).padStart(2, '0')}m`, totalMinutes };
}


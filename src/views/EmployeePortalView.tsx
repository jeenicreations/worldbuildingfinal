import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Cake,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  FileText,
  Film,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { CameraCaptureMode, LiveCameraModal } from '../components/LiveCameraModal';
import { PaySlipModal } from '../components/PaySlipModal';
import {
  AppSettings,
  AttendanceCaptureMethod,
  AttendanceGpsPing,
  AttendanceRecord,
  DbSyncStatus,
  EarningsEmployee,
  EditorProfile,
  ExpenseRecord,
  SalaryPayout,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';
import {
  getDayInfo2026,
  getISTHourMinute,
  getMonthMetaFromIso,
  getTodayIST2026,
  MONTHS_2026,
} from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';
import { PaySlipData } from '../utils/payslip';
import { isSoundEnabled, playAlertTone, setSoundEnabled } from '../utils/sound';

export interface TopPerformerSummary {
  name: string;
  amount: number;
}

interface EmployeePortalViewProps {
  empId: number;
  staff: StaffProfile | undefined;
  earningsEmployees: EarningsEmployee[];
  editors: EditorProfile[];
  dailyEarnings: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  dailyVideos: Record<string, Record<string, number>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  salaryPayouts: SalaryPayout[];
  expenses: ExpenseRecord[];
  staffLiveRadar: Record<string, StaffLiveRadarStatus>;
  settings: AppSettings;
  topPerformerToday: TopPerformerSummary | null;
  dbStatus: DbSyncStatus;
  onSyncNow: () => void;
  onCheckInCapture: (
    staffId: number,
    isoDate: string,
    photoDataUrl: string,
    capturedAt: Date,
    method?: AttendanceCaptureMethod,
    gps?: AttendanceGpsPing
  ) => void;
  onCheckOutCapture: (
    staffId: number,
    isoDate: string,
    photoDataUrl: string,
    capturedAt: Date,
    method?: AttendanceCaptureMethod,
    gps?: AttendanceGpsPing
  ) => void;
  onToggleBreak: (staffId: number, onBreak: boolean) => void;
}

export const EmployeePortalView: React.FC<EmployeePortalViewProps> = ({
  empId,
  staff,
  earningsEmployees,
  editors,
  dailyEarnings,
  dailyIncentives,
  dailyVideos,
  dailyAttendance,
  salaryPayouts,
  expenses,
  staffLiveRadar,
  settings,
  topPerformerToday,
  dbStatus,
  onSyncNow,
  onCheckInCapture,
  onCheckOutCapture,
  onToggleBreak,
}) => {
  const todayIst = getTodayIST2026();
  const todayInfo = getDayInfo2026(todayIst);
  const currentMonthMeta = getMonthMetaFromIso(todayIst);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthMeta.key);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [cameraMode, setCameraMode] = useState<CameraCaptureMode | null>(null);
  const [dropMessage, setDropMessage] = useState('');
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; title: string; subtitle: string } | null>(null);
  const [paySlipModal, setPaySlipModal] = useState<PaySlipData | null>(null);
  const [lunchBannerVisible, setLunchBannerVisible] = useState(false);

  const selectedMonthMeta = useMemo(
    () => MONTHS_2026.find((m) => m.key === selectedMonthKey) || currentMonthMeta,
    [selectedMonthKey, currentMonthMeta]
  );

  // Check Automated Birthday Wishes (Day & Month match in IST)
  const isBirthdayToday = useMemo(() => {
    if (!staff?.dob || staff.dob.length < 10) return false;
    return staff.dob.slice(5, 10) === todayIst.slice(5, 10);
  }, [staff?.dob, todayIst]);

  // One-Time Lunch Break Reminder strictly between 12:30 PM and 1:00 PM IST
  useEffect(() => {
    if (!staff) return;
    const checkLunchWindow = () => {
      const { hour, minute } = getISTHourMinute();
      const istMinutes = hour * 60 + minute;
      const inLunchWindow = istMinutes >= 12 * 60 + 30 && istMinutes <= 13 * 60;
      const storageKey = `wb_lunch_notified_${todayIst}_emp_${staff.id}`;
      const alreadyShown = localStorage.getItem(storageKey) === '1';

      if (inLunchWindow && !alreadyShown) {
        localStorage.setItem(storageKey, '1');
        setLunchBannerVisible(true);
        playAlertTone();
        if (typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            new Notification('WORLDBUILDING Lunch Break', {
              body: 'Lunch Time Reminder! Please have your lunch 🍱',
            });
          } else if (Notification.permission === 'default') {
            Notification.requestPermission().then((perm) => {
              if (perm === 'granted') {
                new Notification('WORLDBUILDING Lunch Break', {
                  body: 'Lunch Time Reminder! Please have your lunch 🍱',
                });
              }
            }).catch(() => undefined);
          }
        }
      } else if (!inLunchWindow) {
        setLunchBannerVisible(false);
      }
    };

    checkLunchWindow();
    const timer = window.setInterval(checkLunchWindow, 30_000);
    return () => window.clearInterval(timer);
  }, [staff, todayIst]);

  const linkedEarningsEmp = useMemo(() => {
    if (!staff) return undefined;
    return earningsEmployees.find((e) => e.staffId === staff.id);
  }, [staff, earningsEmployees]);

  const linkedEditor = useMemo(() => {
    if (!staff) return undefined;
    return editors.find((ed) => ed.staffId === staff.id);
  }, [staff, editors]);

  const isEditorRole = useMemo(() => {
    if (!staff) return false;
    const roleMatches = (staff.jobRole || '').toLowerCase().includes('editor');
    return roleMatches || Boolean(linkedEditor && !linkedEarningsEmp);
  }, [staff, linkedEditor, linkedEarningsEmp]);

  const todayRecord = staff ? dailyAttendance[String(staff.id)]?.[todayIst] : undefined;
  const isPresentToday = Boolean(
    todayRecord && (todayRecord.checkInPhoto || todayRecord.checkOutPhoto) && todayRecord.status === 'Present'
  );
  const myRadar = staff ? staffLiveRadar[String(staff.id)] : undefined;

  // Compute Editor Video Metrics
  const videoStats = useMemo(() => {
    if (!linkedEditor) {
      return { today: 0, month: 0, year: 0, recentLogs: [] as { date: string; count: number }[] };
    }
    const map = dailyVideos[linkedEditor.id] || {};
    let month = 0;
    let year = 0;
    const recentLogs: { date: string; count: number }[] = [];
    for (const [dt, val] of Object.entries(map)) {
      const count = Number(val) || 0;
      if (count <= 0) continue;
      year += count;
      if (dt.startsWith(selectedMonthKey)) {
        month += count;
        recentLogs.push({ date: dt, count });
      }
    }
    recentLogs.sort((a, b) => b.date.localeCompare(a.date));
    return {
      today: Number(map[todayIst]) || 0,
      month,
      year,
      recentLogs,
    };
  }, [linkedEditor, dailyVideos, selectedMonthKey, todayIst]);

  // Compute Earnings, Active Incentives, Deductions & Pay Slip Metrics
  const financialStats = useMemo(() => {
    const empIdKey = linkedEarningsEmp?.id;
    const earnMap = empIdKey ? dailyEarnings[empIdKey] || {} : {};
    const incMap = empIdKey ? dailyIncentives[empIdKey] || {} : {};

    let monthEarnings = 0;
    let yearEarnings = 0;
    let monthIncentives = 0;
    let yearIncentives = 0;
    const activeIncentiveRows: { date: string; amount: number }[] = [];

    for (const [dt, val] of Object.entries(earnMap)) {
      const amt = Number(val) || 0;
      yearEarnings += amt;
      if (dt.startsWith(selectedMonthKey)) monthEarnings += amt;
    }

    for (const [dt, val] of Object.entries(incMap)) {
      const amt = Number(val) || 0;
      if (amt <= 0) continue;
      yearIncentives += amt;
      if (dt.startsWith(selectedMonthKey)) {
        monthIncentives += amt;
        activeIncentiveRows.push({ date: dt, amount: amt });
      }
    }
    activeIncentiveRows.sort((a, b) => b.date.localeCompare(a.date));

    const myPayouts = empIdKey ? salaryPayouts.filter((p) => p.employeeId === empIdKey) : [];
    const monthPayouts = myPayouts.filter(
      (p) => (p.salaryForMonth || p.date.slice(0, 7)) === selectedMonthKey
    );

    const monthSalaryPaid = monthPayouts.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const yearSalaryPaid = myPayouts.reduce((s, p) => s + (Number(p.amount) || 0), 0);

    const monthExpenses = expenses
      .filter(
        (ex) =>
          ex.date.startsWith(selectedMonthKey) &&
          (ex.staffId === empId || (empIdKey && ex.employeeId === empIdKey))
      )
      .reduce((s, ex) => s + (Number(ex.amount) || 0), 0);

    const monthBalance = Math.max(
      0,
      monthEarnings + monthIncentives - monthSalaryPaid - monthExpenses
    );

    return {
      todayEarning: Number(earnMap[todayIst]) || 0,
      todayIncentive: Number(incMap[todayIst]) || 0,
      monthEarnings,
      yearEarnings,
      monthIncentives,
      yearIncentives,
      activeIncentiveRows,
      monthPayouts,
      monthSalaryPaid,
      yearSalaryPaid,
      monthExpenses,
      monthBalance,
    };
  }, [linkedEarningsEmp, dailyEarnings, dailyIncentives, salaryPayouts, expenses, selectedMonthKey, todayIst, empId]);

  const monthAttendanceStats = useMemo(() => {
    if (!staff) return { presentDays: 0, workingHoursSummary: '0h 0m' };
    const map = dailyAttendance[String(staff.id)] || {};
    let presentDays = 0;
    let totalMinutes = 0;
    for (const [dt, rec] of Object.entries(map)) {
      if (!dt.startsWith(selectedMonthKey)) continue;
      if (rec.status === 'Present' && (rec.checkInPhoto || rec.checkOutPhoto)) {
        presentDays += 1;
        if (rec.checkInTimestamp && rec.checkOutTimestamp) {
          const mins = Math.max(
            0,
            Math.round(
              (new Date(rec.checkOutTimestamp).getTime() -
                new Date(rec.checkInTimestamp).getTime()) /
                60000
            )
          );
          totalMinutes += mins;
        }
      }
    }
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return {
      presentDays,
      workingHoursSummary: `${hrs}h ${mins}m`,
    };
  }, [staff, dailyAttendance, selectedMonthKey]);

  const openMyPaySlip = (payout?: SalaryPayout) => {
    if (!staff) return;
    setPaySlipModal({
      employeeName: formatEmployeeDisplayName(staff.fullName, staff.nickname),
      staffId: staff.id,
      phone: staff.phone,
      monthKey: payout?.salaryForMonth || selectedMonthKey,
      payoutDate: payout?.date,
      payoutNote: payout?.note,
      baseEarnings: financialStats.monthEarnings,
      incentives: financialStats.monthIncentives,
      deductionsOrExpenses: financialStats.monthExpenses,
      thisPayoutAmount: payout?.amount,
      totalSalaryPaid: financialStats.monthSalaryPaid,
      remainingBalance: financialStats.monthBalance,
      presentDays: monthAttendanceStats.presentDays,
      workingHoursSummary: monthAttendanceStats.workingHoursSummary,
    });
  };

  if (!staff) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="glass-card rounded-3xl max-w-md w-full p-6 text-center space-y-4">
          {dbStatus === 'syncing' || dbStatus === 'checking' ? (
            <>
              <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin mx-auto" />
              <h1 className="font-display text-lg font-extrabold text-[#0F172A]">
                Loading Your WORLDBUILDING Portal...
              </h1>
              <p className="text-xs text-slate-600">
                Fetching Staff ID #{empId} securely from cloud sync.
              </p>
            </>
          ) : (
            <>
              <ShieldAlert className="h-10 w-10 text-rose-500 mx-auto" />
              <h1 className="font-display text-lg font-extrabold text-[#0F172A]">
                Employee ID #{empId} Not Found
              </h1>
              <p className="text-xs text-slate-600">
                Please verify your personal portal link with WORLDBUILDING Admin or tap Sync Now.
              </p>
              <button
                type="button"
                onClick={onSyncNow}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Sync Cloud Data
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-12">
      {/* Clean Light Mode Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display font-black text-base sm:text-lg tracking-tight text-[#0F172A] truncate">
              WORLDBUILDING PAYMENTS
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
              READ-ONLY EMPLOYEE PORTAL &bull; {todayInfo.longFormatted}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                setSoundEnabled(next);
              }}
              title={soundOn ? 'Sound On' : 'Sound Off'}
              className="p-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onSyncNow}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${dbStatus === 'syncing' ? 'animate-spin' : ''}`}
              />
              Sync
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {/* 1. Today's Top Performer Spotlight */}
        {topPerformerToday && topPerformerToday.amount > 0 && (
          <div className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border border-amber-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Award className="h-5 w-5" />
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-amber-950 truncate">
                Today&rsquo;s Top Performer: {topPerformerToday.name} &mdash;{' '}
                {formatINR(topPerformerToday.amount)}
              </div>
            </div>
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
        )}

        {/* 2. Automated Birthday Wishes */}
        {isBirthdayToday && (
          <div className="rounded-2xl p-4 bg-gradient-to-r from-pink-50 via-rose-50 to-violet-50 border border-rose-300 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
              <Cake className="h-5 w-5" />
            </div>
            <div className="text-sm sm:text-base font-extrabold text-rose-900">
              Happy Birthday {staff.fullName}! Warm Wishes from WORLDBUILDING Company 🎂🎉
            </div>
          </div>
        )}

        {/* 3. One-Time Lunch Break Reminder (12:30 PM – 1:00 PM IST) */}
        {lunchBannerVisible && (
          <div className="rounded-2xl p-4 bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Coffee className="h-5 w-5 text-emerald-700 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-emerald-950">
                Lunch Time Reminder! Please have your lunch 🍱
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLunchBannerVisible(false)}
              className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Employee Identity Card */}
        <div className="glass-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <EmployeeBadge
              fullName={staff.fullName}
              nickname={staff.nickname}
              staffId={staff.id}
              staffProfile={staff}
              colorHex={staff.colorHex}
              extraTag={
                <span className="text-[11px] font-semibold text-slate-600">
                  {staff.jobRole || 'Staff'} &bull; {staff.villageCity || 'WORLDBUILDING'}
                </span>
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 border border-slate-200 text-slate-700">
              Read-Only Mode
            </span>
            <select
              value={selectedMonthKey}
              onChange={(e) => setSelectedMonthKey(e.target.value)}
              className="glass-input px-3 py-1.5 rounded-xl text-xs font-bold"
            >
              {MONTHS_2026.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.fullName} 2026
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4. Live Front-Camera Face-Match & GPS Attendance Card */}
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-4 border border-indigo-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                <Camera className="h-5 w-5 text-indigo-600" />
                Live Front-Camera Attendance ({todayInfo.readableDate})
              </h2>
              <p className="text-xs text-slate-600">
                Uses Front Selfie Camera + HR Face Matching + Office GPS Radius verification.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                  isPresentToday
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-rose-50 text-rose-800 border-rose-300'
                }`}
              >
                {isPresentToday ? 'Present' : 'Absent'}
              </span>
              <button
                type="button"
                onClick={() => onToggleBreak(staff.id, !myRadar?.onBreak)}
                className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                  myRadar?.onBreak
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                {myRadar?.onBreak ? 'On Break ✓' : 'Take Break'}
              </button>
            </div>
          </div>

          {dropMessage && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-extrabold flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>{dropMessage}</span>
            </div>
          )}

          {settings.officeLat != null && settings.officeLng != null && (
            <div className="text-[11px] text-slate-600 flex items-center gap-1.5 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
              <MapPin className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
              <span>
                GPS Geofence Enabled: Must be within{' '}
                <strong>{settings.officeRadiusMeters || 100}m</strong> of{' '}
                {settings.officeLocationName || 'WORLDBUILDING Office'} to drop attendance.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCameraMode('check-in')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-xs cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              {todayRecord?.checkInPhoto ? 'Update Check-In (Front Camera)' : 'Check-In Front Camera'}
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('check-out')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Clock className="h-4 w-4" />
              {todayRecord?.checkOutPhoto ? 'Update Check-Out (Front Camera)' : 'Check-Out Front Camera'}
            </button>
          </div>

          {(todayRecord?.checkInPhoto || todayRecord?.checkOutPhoto) && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              {todayRecord.checkInPhoto && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomPhoto({
                      src: todayRecord.checkInPhoto!,
                      title: `${staff.fullName} — Check-In`,
                      subtitle: `${todayIst} • ${todayRecord.checkInTime || ''}`,
                    })
                  }
                  className="p-2.5 rounded-2xl glass-subcard flex items-center gap-3 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <img
                    src={todayRecord.checkInPhoto}
                    alt="Check-In"
                    className="h-12 w-12 rounded-xl object-cover border border-emerald-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                      Check-In <ZoomIn className="h-3 w-3" />
                    </div>
                    <div className="text-xs font-semibold text-[#0F172A] tabular-nums">
                      {todayRecord.checkInTime || 'Verified'}
                    </div>
                  </div>
                </button>
              )}

              {todayRecord.checkOutPhoto && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomPhoto({
                      src: todayRecord.checkOutPhoto!,
                      title: `${staff.fullName} — Check-Out`,
                      subtitle: `${todayIst} • ${todayRecord.checkOutTime || ''}`,
                    })
                  }
                  className="p-2.5 rounded-2xl glass-subcard flex items-center gap-3 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <img
                    src={todayRecord.checkOutPhoto}
                    alt="Check-Out"
                    className="h-12 w-12 rounded-xl object-cover border border-indigo-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-indigo-700 flex items-center gap-1">
                      Check-Out <ZoomIn className="h-3 w-3" />
                    </div>
                    <div className="text-xs font-semibold text-[#0F172A] tabular-nums">
                      {todayRecord.checkOutTime || 'Verified'}
                    </div>
                    {todayRecord.totalDuration && (
                      <div className="text-[11px] font-bold text-slate-600 tabular-nums">
                        Hours: {todayRecord.totalDuration}
                      </div>
                    )}
                  </div>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 5. Role-Specific Portal Content */}
        {isEditorRole ? (
          /* EDITORS-ONLY VIEW (Daily Videos Done, Monthly Total, 2026 Total — zero payment clutter) */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="glass-card rounded-2xl p-4 bg-violet-50/80 border border-violet-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700 flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5" />
                  Videos Done Today ({todayIst})
                </div>
                <div className="text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {videoStats.today}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-sky-50/80 border border-sky-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  {selectedMonthMeta.fullName} 2026 Total Videos
                </div>
                <div className="text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {videoStats.month}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-emerald-50/80 border border-emerald-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Overall 2026 Total Videos
                </div>
                <div className="text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {videoStats.year}
                </div>
              </div>
            </div>

            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-violet-600" />
                  {selectedMonthMeta.fullName} 2026 Video Log — {staff.fullName}
                </span>
              </div>
              {videoStats.recentLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-600">
                  No videos logged for {selectedMonthMeta.fullName} 2026 yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {videoStats.recentLogs.map((row) => (
                    <div key={row.date} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 tabular-nums">{row.date}</span>
                      <span className="font-extrabold text-violet-700 tabular-nums">
                        {row.count} {row.count === 1 ? 'Video' : 'Videos'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* STANDARD EMPLOYEE EARNINGS, INCENTIVES, BALANCE & PAY SLIPS */
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              <div className="glass-card rounded-2xl p-4 bg-emerald-50/70 border border-emerald-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Today&rsquo;s Earning
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.todayEarning)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-sky-50/70 border border-sky-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  {selectedMonthMeta.shortName} Earnings
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.monthEarnings)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-cyan-50/70 border border-cyan-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-800">
                  {selectedMonthMeta.shortName} Incentives Earned
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.monthIncentives)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-rose-50/70 border border-rose-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  {selectedMonthMeta.shortName} Salary Taken
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.monthSalaryPaid)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-amber-50/70 border border-amber-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  {selectedMonthMeta.shortName} Remaining Balance
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.monthBalance)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-indigo-50/70 border border-indigo-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  2026 Total Earned
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.yearEarnings + financialStats.yearIncentives)}
                </div>
              </div>
            </div>

            {/* Active Incentives Earned / Taken Section (explicitly names employee) */}
            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-cyan-50/80 border-b border-cyan-200 flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-extrabold text-cyan-950">
                  Active Incentives Earned / Taken &mdash; {staff.fullName}
                </h3>
                <span className="text-xs font-extrabold text-cyan-800 tabular-nums">
                  Total: {formatINR(financialStats.monthIncentives)}
                </span>
              </div>
              {financialStats.activeIncentiveRows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-600">
                  No incentives recorded for {staff.fullName} in {selectedMonthMeta.fullName} 2026.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {financialStats.activeIncentiveRows.map((row) => (
                    <div key={row.date} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#0F172A]">{staff.fullName}</span>
                        <span className="text-slate-500 ml-2 tabular-nums">{row.date}</span>
                      </div>
                      <span className="font-extrabold text-cyan-700 tabular-nums">
                        {formatINR(row.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pay Slips & Salary History */}
            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">
                  My Salary Payouts &amp; Pay Slips ({selectedMonthMeta.fullName} 2026)
                </h3>
                <button
                  type="button"
                  onClick={() => openMyPaySlip()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Generate {selectedMonthMeta.shortName} Pay Slip
                </button>
              </div>
              {financialStats.monthPayouts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-600">
                  No salary payouts recorded in {selectedMonthMeta.fullName} 2026 yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {financialStats.monthPayouts.map((p) => (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-[#0F172A] tabular-nums">
                          Paid on {p.date} &bull; {formatINR(p.amount)}
                        </div>
                        {p.note && <div className="text-slate-600 mt-0.5">{p.note}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => openMyPaySlip(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold hover:bg-indigo-100 cursor-pointer shrink-0"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Pay Slip
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Locked Front-Camera Full-Screen Biometric + GPS Modal */}
      <LiveCameraModal
        isOpen={Boolean(cameraMode)}
        mode={cameraMode || 'check-in'}
        staffLabel={`ID #${staff.id} — ${formatEmployeeDisplayName(staff.fullName, staff.nickname)}`}
        employeeName={staff.fullName}
        isoDate={todayIst}
        referenceFacePhoto={staff.facePhoto}
        defaultFacingMode="user"
        lockFacingMode={true}
        requireGps={true}
        settings={settings}
        onClose={() => setCameraMode(null)}
        onConfirmCapture={(photoDataUrl, capturedAt, gps) => {
          if (cameraMode === 'check-in') {
            onCheckInCapture(staff.id, todayIst, photoDataUrl, capturedAt, 'Manual Snap', gps);
          } else {
            onCheckOutCapture(staff.id, todayIst, photoDataUrl, capturedAt, 'Manual Snap', gps);
          }
          setDropMessage(`Congratulations! Your attendance is dropped. Thanks, ${staff.fullName}!`);
        }}
      />

      {/* Photo Zoom Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="glass-panel-dark rounded-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-[#0F172A] text-sm">{zoomPhoto.title}</h4>
                <p className="text-xs text-slate-600">{zoomPhoto.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100">
              <img
                src={zoomPhoto.src}
                alt={zoomPhoto.title}
                className="w-full max-h-[70vh] object-contain rounded-xl mx-auto"
              />
            </div>
          </div>
        </div>
      )}

      {/* Pay Slip Generator & Share Modal */}
      <PaySlipModal paySlip={paySlipModal} onClose={() => setPaySlipModal(null)} />
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Cake,
  CalendarDays,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  FileText,
  Film,
  Gift,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { BlindLeadReturnBox } from '../components/BlindLeadReturnBox';
import { DownloadAppButton } from '../components/DownloadAppButton';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { CameraCaptureMode, LiveCameraModal } from '../components/LiveCameraModal';
import { PaySlipModal } from '../components/PaySlipModal';
import { StaffChatWidget } from '../components/StaffChatWidget';
import {
  AppSettings,
  AttendanceCaptureMethod,
  AttendanceGpsPing,
  AttendanceRecord,
  DbSyncStatus,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  EditorSubmittedLead,
  OldEmployeeRecord,
  SalaryPayout,
  SpecialUnder20VideoType,
  StaffChatMessage,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';
import {
  formatReadableDate,
  getDayInfo2026,
  getISTHourMinute,
  getMonthMetaFromIso,
  getTodayIST2026,
  MONTHS_2026,
} from '../utils/calendar2026';
import {
  formatEmployeeDisplayName,
  formatINR,
  getAttendanceDaySummary,
  isAttendanceRecordPresent,
  isEditorStaff,
} from '../utils/format';
import {
  getCurrentPositionPromise,
  isOfficeGeofenceConfigured,
  verifyInsideOfficeRadius,
} from '../utils/gps';
import {
  MotuPatluAnnouncement,
  buildMotuPatluAttendanceAnnouncement,
  speakMotuPatluVoice,
} from '../utils/motuPatluVoice';
import { PaySlipData } from '../utils/payslip';
import { isSoundEnabled, playAlertTone, playSuccessChime, setSoundEnabled } from '../utils/sound';

export interface SpotlightEarner {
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
  dailyVideoDetails: Record<string, Record<string, EditorDailyVideoDetail>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  salaryPayouts: SalaryPayout[];
  oldEmployees: OldEmployeeRecord[];
  staffLiveRadar: Record<string, StaffLiveRadarStatus>;
  settings: AppSettings;
  staffApkMode?: boolean;
  onSwitchStaffId?: () => void;
  submittedLeads?: EditorSubmittedLead[];
  staffMessages?: StaffChatMessage[];
  yesterdayTopPerformer: SpotlightEarner | null;
  todayTopIncentiveEarner: SpotlightEarner | null;
  todayIncentiveEarners: SpotlightEarner[];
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
  onRecordGpsPing: (staffId: number, gps: AttendanceGpsPing) => void;
  onToggleBreak: (staffId: number, onBreak: boolean) => void;
  onSaveEditorVideoBreakdown: (
    target: { editorId?: string; staffId?: number },
    isoDate: string,
    input: {
      visual: number;
      strong: number;
      modelVisual: number;
      specialType?: SpecialUnder20VideoType;
      specialNote?: string;
    }
  ) => void;
  onSubmitEditorLead?: (input: {
    editorId: string;
    editorStaffId: number | null;
    editorName: string;
    date: string;
    companyName: string;
    phone: string;
    address: string;
    category: string;
    rawText?: string;
  }) => { ok: boolean; error?: string };
  onSendStaffChatMessage?: (input: {
    staffId: number;
    sender: 'staff' | 'owner';
    senderName: string;
    text?: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    photoDataUrl?: string;
  }) => { ok: boolean };
  onMarkStaffMessagesReadByStaff?: (staffId: number) => void;
}

function addOneMonthIso2026(isoDate: string): string {
  const parts = isoDate.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '2026-12-31';
  const [yr, mo, dy] = parts;
  const nextMonth = mo >= 12 ? 12 : mo + 1;
  const monthMeta = MONTHS_2026.find((m) => m.monthNumber === nextMonth);
  const maxDay = monthMeta ? monthMeta.daysCount : 31;
  const clampedDay = Math.min(dy, maxDay);
  return `${yr}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export const EmployeePortalView: React.FC<EmployeePortalViewProps> = ({
  empId,
  staff,
  earningsEmployees,
  editors,
  dailyEarnings,
  dailyIncentives,
  dailyVideos,
  dailyVideoDetails,
  dailyAttendance,
  salaryPayouts,
  oldEmployees,
  staffLiveRadar,
  settings,
  staffApkMode = false,
  onSwitchStaffId,
  submittedLeads = [],
  staffMessages = [],
  yesterdayTopPerformer,
  todayTopIncentiveEarner,
  todayIncentiveEarners,
  dbStatus,
  onSyncNow,
  onCheckInCapture,
  onCheckOutCapture,
  onRecordGpsPing,
  onToggleBreak,
  onSaveEditorVideoBreakdown,
  onSubmitEditorLead,
  onSendStaffChatMessage,
  onMarkStaffMessagesReadByStaff,
}) => {
  const todayIst = getTodayIST2026();
  const todayInfo = getDayInfo2026(todayIst);
  const currentMonthMeta = getMonthMetaFromIso(todayIst);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthMeta.key);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [cameraMode, setCameraMode] = useState<CameraCaptureMode | null>(null);
  const [dropMessage, setDropMessage] = useState('');
  const [voiceAnnouncement, setVoiceAnnouncement] = useState<MotuPatluAnnouncement | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; title: string; subtitle: string } | null>(
    null
  );
  const [paySlipModal, setPaySlipModal] = useState<PaySlipData | null>(null);
  const [lunchBannerVisible, setLunchBannerVisible] = useState(false);

  // Live Haversine GPS state measured on portal load & refresh
  const [liveGpsStatus, setLiveGpsStatus] = useState<{
    checking: boolean;
    allowed: boolean;
    distanceMeters: number | null;
    radiusMeters: number;
    message: string;
  }>({
    checking: false,
    allowed: true,
    distanceMeters: null,
    radiusMeters: settings.officeRadiusMeters || 100,
    message: '',
  });

  const autoLaunchedCameraRef = useRef(false);

  const selectedMonthMeta = useMemo(
    () => MONTHS_2026.find((m) => m.key === selectedMonthKey) || currentMonthMeta,
    [selectedMonthKey, currentMonthMeta]
  );

  const isResignedLocked = useMemo(() => {
    if (!staff) return false;
    return (
      staff.status === 'resigned' ||
      oldEmployees.some((o) => o.staffId === staff.id)
    );
  }, [staff, oldEmployees]);

  // Automated Birthday Wishes (IST Day & Month match)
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
            Notification.requestPermission()
              .then((perm) => {
                if (perm === 'granted') {
                  new Notification('WORLDBUILDING Lunch Break', {
                    body: 'Lunch Time Reminder! Please have your lunch 🍱',
                  });
                }
              })
              .catch(() => undefined);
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

  const refreshLiveGpsDistance = useCallback(async () => {
    if (!staff) return;
    const radius = settings.officeRadiusMeters || 100;
    if (!isOfficeGeofenceConfigured(settings)) {
      setLiveGpsStatus({
        checking: false,
        allowed: true,
        distanceMeters: null,
        radiusMeters: radius,
        message: '',
      });
      return;
    }

    setLiveGpsStatus((prev) => ({ ...prev, checking: true, radiusMeters: radius }));
    try {
      const pos = await getCurrentPositionPromise();
      const check = verifyInsideOfficeRadius(pos.lat, pos.lng, settings, pos.accuracy);
      onRecordGpsPing(staff.id, {
        lat: pos.lat,
        lng: pos.lng,
        accuracy: pos.accuracy,
        distanceMeters: check.distanceMeters,
        insideOffice: check.allowed,
        recordedAt: new Date().toISOString(),
      });
      setLiveGpsStatus({
        checking: false,
        allowed: check.allowed,
        distanceMeters: check.distanceMeters,
        radiusMeters: check.radiusMeters,
        message: check.message,
      });
    } catch (err) {
      setLiveGpsStatus({
        checking: false,
        allowed: false,
        distanceMeters: null,
        radiusMeters: radius,
        message:
          err instanceof Error
            ? err.message
            : 'Enable GPS Location permission to verify office distance.',
      });
    }
  }, [staff, settings, onRecordGpsPing]);

  useEffect(() => {
    if (staff && !isResignedLocked) {
      void refreshLiveGpsDistance();
    }
  }, [staff, isResignedLocked, refreshLiveGpsDistance]);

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
    return isEditorStaff(staff) || Boolean(linkedEditor && !linkedEarningsEmp);
  }, [staff, linkedEditor, linkedEarningsEmp]);

  const todayRecord = staff ? dailyAttendance[String(staff.id)]?.[todayIst] : undefined;
  const todayAttendanceSummary = getAttendanceDaySummary(todayRecord);
  const isPresentToday = todayAttendanceSummary.code === 'P';
  const myRadar = staff ? staffLiveRadar[String(staff.id)] : undefined;

  // Auto-launch full-screen Front Camera when ?emp=... opens (blocked if Resigned)
  useEffect(() => {
    if (!staff || isResignedLocked || autoLaunchedCameraRef.current) return;
    if (!staff.facePhoto) return;
    const completedBoth = Boolean(todayRecord?.checkInPhoto && todayRecord?.checkOutPhoto);
    if (completedBoth) {
      autoLaunchedCameraRef.current = true;
      return;
    }
    autoLaunchedCameraRef.current = true;
    const nextMode: CameraCaptureMode =
      todayRecord?.checkInPhoto && !todayRecord?.checkOutPhoto ? 'check-out' : 'check-in';
    setCameraMode(nextMode);
  }, [staff, todayRecord]);

  // Editor Video Metrics (including 3-category breakdown + under-20 special tag)
  const storedTodayVideoDetail = useMemo<EditorDailyVideoDetail | undefined>(() => {
    if (!linkedEditor) return undefined;
    return dailyVideoDetails?.[linkedEditor.id]?.[todayIst];
  }, [linkedEditor, dailyVideoDetails, todayIst]);

  const [videoForm, setVideoForm] = useState<{
    visual: string;
    strong: string;
    modelVisual: string;
    specialType: SpecialUnder20VideoType;
    specialNote: string;
  }>(() => ({
    visual: storedTodayVideoDetail?.visual ? String(storedTodayVideoDetail.visual) : '',
    strong: storedTodayVideoDetail?.strong ? String(storedTodayVideoDetail.strong) : '',
    modelVisual: storedTodayVideoDetail?.modelVisual ? String(storedTodayVideoDetail.modelVisual) : '',
    specialType: storedTodayVideoDetail?.specialType || '',
    specialNote: storedTodayVideoDetail?.specialNote || '',
  }));

  useEffect(() => {
    if (!storedTodayVideoDetail) return;
    setVideoForm({
      visual: storedTodayVideoDetail.visual > 0 ? String(storedTodayVideoDetail.visual) : '',
      strong: storedTodayVideoDetail.strong > 0 ? String(storedTodayVideoDetail.strong) : '',
      modelVisual:
        storedTodayVideoDetail.modelVisual > 0 ? String(storedTodayVideoDetail.modelVisual) : '',
      specialType: storedTodayVideoDetail.specialType || '',
      specialNote: storedTodayVideoDetail.specialNote || '',
    });
  }, [storedTodayVideoDetail?.updatedAt]);

  const handleVideoFieldChange = (
    patch: Partial<{
      visual: string;
      strong: string;
      modelVisual: string;
      specialType: SpecialUnder20VideoType;
      specialNote: string;
    }>
  ) => {
    if (!staff) return;
    const next = { ...videoForm, ...patch };
    setVideoForm(next);
    const visualNum = Math.max(0, parseInt(next.visual.replace(/\D/g, ''), 10) || 0);
    const strongNum = Math.max(0, parseInt(next.strong.replace(/\D/g, ''), 10) || 0);
    const modelVisualNum = Math.max(0, parseInt(next.modelVisual.replace(/\D/g, ''), 10) || 0);
    onSaveEditorVideoBreakdown(
      { editorId: linkedEditor?.id, staffId: staff.id },
      todayIst,
      {
        visual: visualNum,
        strong: strongNum,
        modelVisual: modelVisualNum,
        specialType: next.specialType,
        specialNote: next.specialNote,
      }
    );
  };

  const todayFormTotal =
    (Math.max(0, parseInt(videoForm.visual.replace(/\D/g, ''), 10) || 0) +
      Math.max(0, parseInt(videoForm.strong.replace(/\D/g, ''), 10) || 0) +
      Math.max(0, parseInt(videoForm.modelVisual.replace(/\D/g, ''), 10) || 0)) ||
    (linkedEditor ? Number(dailyVideos[linkedEditor.id]?.[todayIst]) || 0 : 0);

  const videoStats = useMemo(() => {
    if (!linkedEditor) {
      return {
        today: 0,
        month: 0,
        year: 0,
        recentLogs: [] as {
          date: string;
          count: number;
          detail?: EditorDailyVideoDetail;
        }[],
      };
    }
    const map = dailyVideos[linkedEditor.id] || {};
    const detailMap = dailyVideoDetails?.[linkedEditor.id] || {};
    const allDates = new Set([...Object.keys(map), ...Object.keys(detailMap)]);
    let month = 0;
    let year = 0;
    const recentLogs: {
      date: string;
      count: number;
      detail?: EditorDailyVideoDetail;
    }[] = [];
    for (const dt of allDates) {
      const detail = detailMap[dt];
      const count = detail?.total ?? Number(map[dt]) ?? 0;
      if (count <= 0 && !detail?.specialType && !detail?.specialNote) continue;
      year += count;
      if (dt.startsWith(selectedMonthKey)) {
        month += count;
        recentLogs.push({ date: dt, count, detail });
      }
    }
    recentLogs.sort((a, b) => b.date.localeCompare(a.date));
    const todaySaved = detailMap[todayIst]?.total ?? (Number(map[todayIst]) || 0);
    return {
      today: todaySaved,
      month,
      year,
      recentLogs,
    };
  }, [linkedEditor, dailyVideos, dailyVideoDetails, selectedMonthKey, todayIst]);

  // Dual Earnings View: (1) Current Calendar Month Total + (2) Salary-to-Salary Cycle Total (Mid-Month Gap)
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

    const myPayoutsAll = empIdKey
      ? salaryPayouts
          .filter((p) => p.employeeId === empIdKey)
          .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp))
      : [];
    const monthPayouts = myPayoutsAll.filter(
      (p) => (p.salaryForMonth || p.date.slice(0, 7)) === selectedMonthKey
    );

    const monthSalaryPaid = monthPayouts.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const yearSalaryPaid = myPayoutsAll.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const remainingBalance = Math.max(0, yearEarnings + yearIncentives - yearSalaryPaid);

    // Salary-to-Salary Cycle calculation (last payout date -> next cycle date / today)
    const lastPayout = myPayoutsAll[0] || null;
    const cycleStart = lastPayout
      ? lastPayout.date
      : staff?.joiningDate && staff.joiningDate >= '2026-01-01'
        ? staff.joiningDate
        : `${currentMonthMeta.key}-01`;
    const nextCycleDate = lastPayout ? addOneMonthIso2026(lastPayout.date) : todayIst;
    const cycleEnd = nextCycleDate > todayIst ? nextCycleDate : todayIst;

    let cycleEarnings = 0;
    let cycleIncentives = 0;
    for (const [dt, val] of Object.entries(earnMap)) {
      const inCycle = lastPayout ? dt > cycleStart && dt <= cycleEnd : dt >= cycleStart && dt <= cycleEnd;
      if (inCycle) cycleEarnings += Number(val) || 0;
    }
    for (const [dt, val] of Object.entries(incMap)) {
      const inCycle = lastPayout ? dt > cycleStart && dt <= cycleEnd : dt >= cycleStart && dt <= cycleEnd;
      if (inCycle) cycleIncentives += Number(val) || 0;
    }

    const cycleLabel = `${formatReadableDate(cycleStart).replace(' 2026', '')} to ${formatReadableDate(
      cycleEnd
    ).replace(' 2026', '')}`;

    return {
      todayEarning: Number(earnMap[todayIst]) || 0,
      todayIncentive: Number(incMap[todayIst]) || 0,
      monthEarnings,
      monthIncentives,
      monthCombined: monthEarnings + monthIncentives,
      yearEarnings,
      yearIncentives,
      activeIncentiveRows,
      monthPayouts,
      monthSalaryPaid,
      yearSalaryPaid,
      remainingBalance,
      hasPreviousPayout: Boolean(lastPayout),
      cycleLabel,
      cycleEarnings,
      cycleIncentives,
      cycleCombined: cycleEarnings + cycleIncentives,
    };
  }, [
    linkedEarningsEmp,
    dailyEarnings,
    dailyIncentives,
    salaryPayouts,
    selectedMonthKey,
    todayIst,
    staff?.joiningDate,
    currentMonthMeta.key,
  ]);

  const monthAttendanceStats = useMemo(() => {
    if (!staff) return { presentDays: 0, workingHoursSummary: '0h 0m' };
    const map = dailyAttendance[String(staff.id)] || {};
    let presentDays = 0;
    let totalMinutes = 0;
    for (const [dt, rec] of Object.entries(map)) {
      if (!dt.startsWith(selectedMonthKey)) continue;
      if (isAttendanceRecordPresent(rec)) {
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
      thisPayoutAmount: payout?.amount,
      totalSalaryPaid: financialStats.yearSalaryPaid,
      remainingBalance: financialStats.remainingBalance,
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
                Please verify your personal portal link with WORLDBUILDING Admin or tap Sync Cloud Data.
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

  if (staff && isResignedLocked) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 text-[#0F172A]">
        <div className="glass-card rounded-3xl max-w-md w-full p-6 text-center space-y-4 border border-rose-300 bg-rose-50/40">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="font-display text-lg sm:text-xl font-extrabold text-rose-950">
            Access Revoked
          </h1>
          <p className="text-sm font-bold text-rose-900 leading-relaxed">
            Access Revoked: This account is inactive (Resigned / Archived).
          </p>
          <p className="text-xs text-slate-600">
            Live camera attendance, face-matching, and portal records are disabled for archived accounts.
          </p>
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
              {staffApkMode ? 'STAFF-ONLY APK PORTAL' : 'READ-ONLY EMPLOYEE PORTAL'} &bull;{' '}
              {todayInfo.longFormatted}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <DownloadAppButton compact label="MOD APK" />
            {staffApkMode && onSwitchStaffId && (
              <button
                type="button"
                onClick={onSwitchStaffId}
                className="px-2.5 py-1.5 rounded-full bg-white border border-gray-300 text-[#0D0D0D] text-xs font-bold hover:bg-gray-100 cursor-pointer"
              >
                Switch ID
              </button>
            )}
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
        {/* 1. Spotlight Banners (Visible to all employees — zero private salaries leaked) */}
        <div className="space-y-2.5">
          {yesterdayTopPerformer && yesterdayTopPerformer.amount > 0 && (
            <div className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border border-amber-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Award className="h-5 w-5" />
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-950 truncate">
                  Yesterday&rsquo;s Top Performer: {yesterdayTopPerformer.name} &mdash;{' '}
                  {formatINR(yesterdayTopPerformer.amount)}
                </div>
              </div>
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            </div>
          )}

          {todayTopIncentiveEarner && todayTopIncentiveEarner.amount > 0 && (
            <div className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-r from-cyan-50 via-sky-50 to-indigo-50 border border-cyan-300 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-cyan-950 truncate">
                    Top Incentive Earner Today: {todayTopIncentiveEarner.name} &mdash;{' '}
                    {formatINR(todayTopIncentiveEarner.amount)}
                  </div>
                </div>
              </div>
              {todayIncentiveEarners.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pl-12">
                  <span className="text-[11px] font-bold text-cyan-800 mr-1">
                    Active Incentives Today:
                  </span>
                  {todayIncentiveEarners.map((earner) => (
                    <span
                      key={earner.name}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border border-cyan-200 text-cyan-900 tabular-nums"
                    >
                      {earner.name} ({formatINR(earner.amount)})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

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

        {/* 4. Live Front-Camera Face-Match & Exact GPS Distance Card */}
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-4 border border-indigo-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                <Camera className="h-5 w-5 text-indigo-600" />
                Live Front-Camera Attendance ({todayInfo.readableDate})
              </h2>
              <p className="text-xs text-slate-600">
                Front Selfie Camera + Live Face Matching + Live GPS Geofence ({settings.officeRadiusMeters || 100}m radius).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                  isPresentToday
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-rose-50 text-rose-800 border-rose-300'
                }`}
              >
                {todayAttendanceSummary.label}
              </span>
              {todayAttendanceSummary.checkOutPending && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  Check-Out Pending
                </span>
              )}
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

          {/* Side-by-Side Check-In Time, Check-Out Time & Total Hours Worked */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[#F8F9FA] border border-gray-200 text-center">
              <div className="text-[10px] font-bold uppercase text-neutral-500">Check-In Time</div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0D0D0D] tabular-nums mt-0.5">
                {todayRecord?.checkInTime || '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#F8F9FA] border border-gray-200 text-center">
              <div className="text-[10px] font-bold uppercase text-neutral-500">Check-Out Time</div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0D0D0D] tabular-nums mt-0.5">
                {todayRecord?.checkOutTime || 'Pending'}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#F8F9FA] border border-gray-200 text-center">
              <div className="text-[10px] font-bold uppercase text-neutral-500">Hours Worked</div>
              <div className="text-xs sm:text-sm font-extrabold text-[#0D0D0D] tabular-nums mt-0.5">
                {todayRecord?.totalDuration || '—'}
              </div>
            </div>
          </div>

          {dropMessage && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-extrabold flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>{dropMessage}</span>
            </div>
          )}

          {voiceAnnouncement && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border border-amber-300 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  AI Sales Assistant (Motu-Patlu Voice)
                </span>
                <button
                  type="button"
                  onClick={() => speakMotuPatluVoice(voiceAnnouncement.fullSpokenText)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Replay Voice
                </button>
              </div>
              <p className="text-xs font-extrabold text-emerald-900 bg-white/80 px-3 py-1.5 rounded-xl border border-emerald-200">
                {voiceAnnouncement.bonusToast}
              </p>
              <p className="text-xs sm:text-sm font-bold text-[#0F172A] leading-relaxed">
                {voiceAnnouncement.personalDialogue}
              </p>
              {voiceAnnouncement.topPerformerChallenge && (
                <p className="text-xs font-bold text-rose-900 bg-rose-50/80 px-3 py-2 rounded-xl border border-rose-200">
                  {voiceAnnouncement.topPerformerChallenge}
                </p>
              )}
            </div>
          )}

          {/* Live Haversine Distance Status Bar */}
          {isOfficeGeofenceConfigured(settings) && (
            <div
              className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold ${
                liveGpsStatus.checking
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : liveGpsStatus.allowed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span>
                    {liveGpsStatus.checking
                      ? 'Checking live GPS distance from office...'
                      : liveGpsStatus.message ||
                        `Office GPS Geofence Active (${settings.officeRadiusMeters || 100}m allowed)`}
                  </span>
                  {!liveGpsStatus.checking && !liveGpsStatus.allowed && (
                    <div className="text-[11px] font-medium text-rose-800 mt-1">
                      If blocked: tap the Lock / Site Settings icon beside your browser address bar &rarr; Permissions &rarr; Allow Location &amp; Camera, then tap &ldquo;Refresh GPS ↻&rdquo;.
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshLiveGpsDistance()}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[#0F172A] text-[11px] font-bold hover:bg-slate-50 cursor-pointer self-start sm:self-center shrink-0"
              >
                Refresh GPS ↻
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCameraMode('check-in')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-xs cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              {todayRecord?.checkInPhoto
                ? 'Update Check-In (Front Camera)'
                : 'Check-In Front Camera'}
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('check-out')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Clock className="h-4 w-4" />
              {todayRecord?.checkOutPhoto
                ? 'Update Check-Out (Front Camera)'
                : 'Check-Out Front Camera'}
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

        {/* 5. Role-Specific Content */}
        {isEditorRole ? (
          /* EDITORS-ONLY VIEW */
          <div className="space-y-4">
            {/* Post-Attendance Daily Video Logger (Unlocks immediately after Morning Face-Scan Check-In) */}
            {!todayAttendanceSummary.checkedIn ? (
              <div className="glass-card rounded-3xl p-5 border border-slate-200 bg-slate-50/80 flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
                      Today&rsquo;s Edited Videos Log
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-100 text-violet-800 border border-violet-200">
                      Daily Target: Minimum 20 Videos
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Unlocks automatically immediately after you complete today&rsquo;s Front-Camera
                    Face-Scan attendance (<strong>Present</strong>).
                  </p>
                </div>
              </div>
            ) : (
              <div className="glass-card rounded-3xl p-5 border border-violet-200 bg-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                      <Film className="h-5 w-5 text-violet-700" />
                      Today&rsquo;s Edited Videos Log ({todayInfo.readableDate})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Auto-saves immediately to Cloud Sync &amp; Editors Videos 2026.
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                      todayFormTotal >= 20
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    Daily Target: Minimum 20 Videos
                  </span>
                </div>

                {/* 3 Video Categories */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-1.5">
                    <label
                      htmlFor="editor-visual-videos"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-violet-900"
                    >
                      1. Visual Videos
                    </label>
                    <input
                      id="editor-visual-videos"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={videoForm.visual}
                      onChange={(e) =>
                        handleVideoFieldChange({ visual: e.target.value.replace(/\D/g, '') })
                      }
                      placeholder="0"
                      className="glass-input w-full px-3.5 py-2.5 rounded-xl text-base font-extrabold text-[#0F172A] tabular-nums bg-white"
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1.5">
                    <label
                      htmlFor="editor-strong-videos"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-sky-900"
                    >
                      2. Strong Videos
                    </label>
                    <input
                      id="editor-strong-videos"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={videoForm.strong}
                      onChange={(e) =>
                        handleVideoFieldChange({ strong: e.target.value.replace(/\D/g, '') })
                      }
                      placeholder="0"
                      className="glass-input w-full px-3.5 py-2.5 rounded-xl text-base font-extrabold text-[#0F172A] tabular-nums bg-white"
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                    <label
                      htmlFor="editor-model-visual-videos"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-900"
                    >
                      3. Model + Visual Videos
                    </label>
                    <input
                      id="editor-model-visual-videos"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={videoForm.modelVisual}
                      onChange={(e) =>
                        handleVideoFieldChange({ modelVisual: e.target.value.replace(/\D/g, '') })
                      }
                      placeholder="0"
                      className="glass-input w-full px-3.5 py-2.5 rounded-xl text-base font-extrabold text-[#0F172A] tabular-nums bg-white"
                    />
                  </div>
                </div>

                {/* Auto-Calculated Today's Total + Under-20 Special Video Type */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                  <div
                    className={`lg:col-span-4 p-4 rounded-2xl border ${
                      todayFormTotal >= 20
                        ? 'bg-emerald-50 border-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Today&rsquo;s Total Videos
                    </div>
                    <div className="text-3xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                      {todayFormTotal}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-1">
                      {todayFormTotal >= 20
                        ? 'Daily minimum target (20+) achieved ✓'
                        : `${Math.max(0, 20 - todayFormTotal)} more needed for 20 target`}
                    </div>
                  </div>

                  {todayFormTotal < 20 && (
                    <div className="lg:col-span-8 p-4 rounded-2xl bg-amber-50/90 border border-amber-200 space-y-2.5">
                      <div className="text-xs font-extrabold text-amber-950">
                        Special / Long Video Type (Why under 20?)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          ['Death Video', 'Marriage Video', 'Invitation Video', 'Other'] as const
                        ).map((opt) => {
                          const selected = videoForm.specialType === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                handleVideoFieldChange({
                                  specialType: selected ? '' : opt,
                                  specialNote: opt === 'Other' ? videoForm.specialNote : '',
                                })
                              }
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                  : 'bg-white text-slate-800 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {videoForm.specialType === 'Other' && (
                        <input
                          type="text"
                          value={videoForm.specialNote}
                          onChange={(e) =>
                            handleVideoFieldChange({ specialNote: e.target.value })
                          }
                          placeholder="Enter custom reason / long video note..."
                          className="glass-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-white"
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="glass-card rounded-2xl p-4 bg-violet-50/80 border border-violet-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700 flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5" />
                  Today&rsquo;s Total Videos ({todayIst})
                </div>
                <div className="text-3xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {todayFormTotal || videoStats.today}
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
                    <div
                      key={row.date}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-700 tabular-nums">{row.date}</span>
                        {row.detail && (
                          <span className="text-[11px] text-slate-600 tabular-nums">
                            (Visual: {row.detail.visual} &bull; Strong: {row.detail.strong} &bull; Model+Visual: {row.detail.modelVisual})
                          </span>
                        )}
                        {row.detail?.specialType && row.count < 20 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            {row.detail.specialType === 'Other' && row.detail.specialNote
                              ? `Other: ${row.detail.specialNote}`
                              : row.detail.specialType}
                          </span>
                        )}
                      </div>
                      <span className="font-extrabold text-violet-700 tabular-nums">
                        {row.count} {row.count === 1 ? 'Video' : 'Videos'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Editors Blind Google Maps Lead Return Box */}
            {onSubmitEditorLead && (
              <BlindLeadReturnBox
                editorId={linkedEditor?.id || `ed_staff_${staff.id}`}
                editorStaffId={staff.id}
                editorName={formatEmployeeDisplayName(staff.fullName, staff.nickname)}
                submittedTodayCount={
                  submittedLeads.filter(
                    (l) =>
                      l.date === todayIst &&
                      (l.editorStaffId === staff.id ||
                        l.editorId === (linkedEditor?.id || `ed_staff_${staff.id}`))
                  ).length
                }
                onSubmitLead={onSubmitEditorLead}
              />
            )}
          </div>
        ) : (
          /* STANDARD DAILY STAFF: TWO-PAYMENT BREAKDOWN + BALANCES + PAY SLIPS */
          <div className="space-y-4">
            {/* Dual Earnings Cards (Side-by-Side Calendar Month vs Salary-to-Salary Cycle) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="glass-card rounded-2xl p-5 bg-emerald-50/80 border border-emerald-200 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" />
                  1. {selectedMonthMeta.fullName} 2026 Total (Calendar Month)
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tabular-nums">
                  {formatINR(financialStats.monthCombined)}
                </div>
                <div className="text-xs font-semibold text-emerald-800 tabular-nums">
                  Earnings {formatINR(financialStats.monthEarnings)} + Incentives{' '}
                  {formatINR(financialStats.monthIncentives)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 bg-indigo-50/80 border border-indigo-200 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                  <CalendarRange className="h-4 w-4" />
                  2. Salary-to-Salary Cycle ({financialStats.cycleLabel})
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tabular-nums">
                  {formatINR(financialStats.cycleCombined)}
                </div>
                <div className="text-xs font-semibold text-indigo-800 tabular-nums">
                  {financialStats.hasPreviousPayout
                    ? `Mid-month cycle since last salary: Earnings ${formatINR(
                        financialStats.cycleEarnings
                      )} + Inc ${formatINR(financialStats.cycleIncentives)}`
                    : `No previous payout recorded — running cycle earnings`}
                </div>
              </div>
            </div>

            {/* Additional Quick Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="glass-card rounded-2xl p-4 bg-white border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Today&rsquo;s Earning
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.todayEarning)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-cyan-50/70 border border-cyan-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-800">
                  {selectedMonthMeta.shortName} Incentives
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.monthIncentives)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-rose-50/70 border border-rose-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  2026 Salary Taken
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.yearSalaryPaid)}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 bg-amber-50/70 border border-amber-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Remaining Balance Due
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {formatINR(financialStats.remainingBalance)}
                </div>
              </div>
            </div>

            {/* Active Incentives Earned / Taken */}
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
                    <div
                      key={row.date}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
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
                    <div
                      key={p.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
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

        {/* 6. Staff-to-Owner Chat / Doubt Box (ChatGPT / Gemini Multimodal Style) */}
        {onSendStaffChatMessage && onMarkStaffMessagesReadByStaff && (
          <StaffChatWidget
            staffId={staff.id}
            staffName={formatEmployeeDisplayName(staff.fullName, staff.nickname)}
            messages={staffMessages}
            onSendMessage={onSendStaffChatMessage}
            onMarkReadByStaff={onMarkStaffMessagesReadByStaff}
          />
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
          if (isEditorStaff(staff)) {
            playSuccessChime();
            setVoiceAnnouncement(null);
            setDropMessage(`OK, thanks ${staff.fullName}! Your attendance is marked.`);
            return;
          }
          setDropMessage(
            `Congratulations! Your attendance is dropped. Thanks, ${staff.fullName}!`
          );
          const ann = buildMotuPatluAttendanceAnnouncement({
            employeeId: staff.id,
            employeeName: staff.nickname || staff.fullName,
            yesterdayTopName: yesterdayTopPerformer?.name,
            yesterdayTopAmount: yesterdayTopPerformer?.amount,
          });
          setVoiceAnnouncement(ann);
          speakMotuPatluVoice(ann.fullSpokenText);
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

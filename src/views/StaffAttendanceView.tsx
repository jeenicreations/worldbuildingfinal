import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Play,
  Plus,
  ScanFace,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import { DateNav2026 } from '../components/DateNav2026';

const AutoFaceKioskScanner = React.lazy(() =>
  import('../components/AutoFaceKioskScanner').then((m) => ({
    default: m.AutoFaceKioskScanner,
  }))
);
import { EmployeeBadge } from '../components/EmployeeBadge';
import { CameraCaptureMode, LiveCameraModal } from '../components/LiveCameraModal';
import { isVisibleInMonth } from '../store/useAppStore';
import {
  AccessRole,
  AppSettings,
  AttendanceCaptureMethod,
  AttendanceGpsPing,
  AttendanceRecord,
  AttendanceRosterEntry,
  OldEmployeeRecord,
  OwnerLiveAttendanceRecord,
  OwnerProfile,
  StaffProfile,
} from '../types';
import {
  DAYS_BY_MONTH,
  getDayInfo2026,
  getISTHourMinute,
  getMonthMetaFromIso,
  getTodayIST2026,
} from '../utils/calendar2026';
import {
  buildOverdue11AmWhatsAppHref,
  formatEmployeeDisplayName,
  getAttendanceDaySummary,
  isAttendanceRecordPresent,
  isEditorStaff,
} from '../utils/format';
import {
  MotuPatluAnnouncement,
  buildMotuPatluAttendanceAnnouncement,
  speakMotuPatluVoice,
} from '../utils/motuPatluVoice';
import { playSuccessChime } from '../utils/sound';

interface StaffAttendanceViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  attendanceRoster: AttendanceRosterEntry[];
  staffProfiles: StaffProfile[];
  staffById: Map<number, StaffProfile>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  oldEmployees?: OldEmployeeRecord[];
  ownerProfile?: OwnerProfile;
  ownerAttendance?: Record<string, OwnerLiveAttendanceRecord>;
  settings: AppSettings;
  accessRole?: AccessRole;
  yesterdayTopPerformer?: { name: string; amount: number } | null;
  onNavigateToOwnerDetails?: () => void;
  onAddStaffToAttendance: (staffId: number) => { ok: boolean; error?: string };
  onPopulateAllStaffToAttendance?: () => number;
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
  onDeleteAttendanceMark: (staffId: number, isoDate: string) => void;
  onDeleteRosterEntry: (staffId: number) => void;
  onResignAttendance: (staffId: number) => void;
  onOpenStatement: (staff: StaffProfile) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onDownloadPdf: (isoDate: string) => void;
}

interface ZoomPhotoState {
  src: string;
  title: string;
  subtitle: string;
}

function hasLiveCameraProof(rec?: AttendanceRecord): boolean {
  return isAttendanceRecordPresent(rec);
}

export const StaffAttendanceView: React.FC<StaffAttendanceViewProps> = ({
  selectedDate,
  onSelectDate,
  attendanceRoster,
  staffProfiles,
  staffById,
  dailyAttendance,
  oldEmployees = [],
  ownerProfile,
  ownerAttendance = {},
  settings,
  accessRole = 'owner',
  yesterdayTopPerformer,
  onNavigateToOwnerDetails,
  onAddStaffToAttendance,
  onPopulateAllStaffToAttendance,
  onCheckInCapture,
  onCheckOutCapture,
  onDeleteAttendanceMark,
  onDeleteRosterEntry,
  onResignAttendance,
  onOpenStatement,
  onOpenStaffProfile,
  onDownloadPdf,
}) => {
  const [search, setSearch] = useState('');
  const [cameraModeTab, setCameraModeTab] = useState<'manual' | 'kiosk'>('manual');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [staffIdInput, setStaffIdInput] = useState('');
  const [addError, setAddError] = useState('');

  const [cameraTarget, setCameraTarget] = useState<{
    staff: StaffProfile;
    mode: CameraCaptureMode;
  } | null>(null);

  const [zoomPhoto, setZoomPhoto] = useState<ZoomPhotoState | null>(null);
  const [dropMessage, setDropMessage] = useState('');
  const [voiceAnnouncement, setVoiceAnnouncement] = useState<MotuPatluAnnouncement | null>(null);
  const rosterContainerRef = useRef<HTMLDivElement | null>(null);

  const monthMeta = getMonthMetaFromIso(selectedDate);
  const dayInfo = getDayInfo2026(selectedDate);
  const selectedMonthKey = monthMeta.key;
  const todayIst = getTodayIST2026();
  const isOwner = accessRole === 'owner';
  const istNow = getISTHourMinute();
  const isPast11AmToday = selectedDate === todayIst && istNow.hour >= 11;

  const isResignedArchived = (sp: StaffProfile) =>
    sp.status === 'resigned' || oldEmployees.some((o) => o.staffId === sp.id);

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const attMap of Object.values(dailyAttendance)) {
      for (const [dt, rec] of Object.entries(attMap)) {
        if (hasLiveCameraProof(rec)) set.add(dt);
      }
    }
    return set;
  }, [dailyAttendance]);

  const visibleRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendanceRoster
      .filter((entry) => isVisibleInMonth(entry.status, entry.resignedMonth, selectedMonthKey))
      .map((entry) => ({ entry, staff: staffById.get(entry.staffId) }))
      .filter(({ staff }) => Boolean(staff))
      .filter(({ entry, staff }) => {
        if (!q || !staff) return true;
        return (
          String(entry.staffId) === q ||
          `id #${entry.staffId}`.includes(q) ||
          staff.fullName.toLowerCase().includes(q) ||
          staff.nickname.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.entry.staffId - b.entry.staffId);
  }, [attendanceRoster, staffById, selectedMonthKey, search]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const { entry } of visibleRoster) {
      const rec = dailyAttendance[String(entry.staffId)]?.[selectedDate];
      if (hasLiveCameraProof(rec)) {
        present += 1;
      } else {
        absent += 1;
      }
    }
    return { present, absent, total: visibleRoster.length };
  }, [visibleRoster, dailyAttendance, selectedDate]);

  const overdue11AmStaff = useMemo(() => {
    if (!isPast11AmToday) return [];
    return visibleRoster
      .filter(({ entry, staff }) => Boolean(staff && entry.status === 'active' && !isResignedArchived(staff)))
      .filter(({ entry }) => {
        const rec = dailyAttendance[String(entry.staffId)]?.[selectedDate];
        return !getAttendanceDaySummary(rec).checkedIn;
      });
  }, [isPast11AmToday, visibleRoster, dailyAttendance, selectedDate]);

  const availableToAdd = useMemo(() => {
    const existingIds = new Set(
      attendanceRoster.filter((a) => a.status === 'active').map((a) => a.staffId)
    );
    return staffProfiles
      .filter((s) => s.status === 'active' && !existingIds.has(s.id))
      .sort((a, b) => a.id - b.id);
  }, [staffProfiles, attendanceRoster]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    const n = Number(staffIdInput.trim());
    if (!Number.isInteger(n) || n <= 0) {
      setAddError('Enter a valid Staff ID number (1, 2, 3...).');
      return;
    }
    const res = onAddStaffToAttendance(n);
    if (!res.ok) {
      setAddError(res.error || 'Could not add staff to attendance.');
      return;
    }
    setStaffIdInput('');
    setAddModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Attendance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="glass-accent-emerald rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            P (Present — In + Out Scans)
          </div>
          <div className="font-display text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {counts.present}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">{dayInfo.readableDate}</div>
        </div>

        <div className="glass-accent-magenta rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
            A (Absent / Check-Out Pending)
          </div>
          <div className="font-display text-2xl font-extrabold text-rose-950 tabular-nums mt-1">
            {counts.absent}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">Requires Morning In + Evening Out</div>
        </div>

        <div className="glass-accent-gold rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Attendance Roster
          </div>
          <div className="font-display text-2xl font-extrabold text-amber-950 tabular-nums mt-1">
            {counts.total}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            {isOwner ? 'Owner Direct Roster View (No Scan Lock)' : 'Camera Verified Attendance'}
          </div>
        </div>
      </div>

      {/* Linked Owner Live Location (GPS) Status Strip */}
      {(() => {
        const ownerRec = ownerAttendance[selectedDate];
        const gps = ownerRec?.checkOutGps || ownerRec?.checkInGps;
        return (
          <div className="rounded-2xl bg-white border border-gray-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              {ownerProfile?.photo ? (
                <img
                  src={ownerProfile.photo}
                  alt="Owner"
                  className="h-9 w-9 rounded-full object-cover border border-[#0D0D0D] shrink-0"
                />
              ) : (
                <div className="h-9 w-9 rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#0D0D0D]">
                    Owner Live GPS Attendance
                  </span>
                  {ownerRec ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#16A34A] text-white">
                      {ownerRec.status}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-neutral-600">
                      Not Marked
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-neutral-600 tabular-nums truncate">
                  {ownerRec
                    ? `In: ${ownerRec.checkInTime || '—'} • Out: ${ownerRec.checkOutTime || 'Pending'}${
                        gps ? ` • GPS ${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)} (${gps.distanceMeters}m)` : ''
                      }`
                    : ownerProfile?.phone
                    ? `Phone: ${ownerProfile.phone}`
                    : 'Open Owner Details to set photo, phone & mark Live GPS'}
                </div>
              </div>
            </div>

            {onNavigateToOwnerDetails && (
              <button
                type="button"
                onClick={onNavigateToOwnerDetails}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer shrink-0 self-start sm:self-center"
              >
                <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                Owner Details
              </button>
            )}
          </div>
        );
      })()}

      {/* 11:00 AM IST Automatic WhatsApp Absence Enquiry Banner */}
      {isPast11AmToday && overdue11AmStaff.length > 0 && (
        <div className="rounded-3xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                11:00 AM IST Absence Alert: {overdue11AmStaff.length} staff member(s) have not
                checked in yet
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white uppercase">
              Overdue (No Check-In)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {overdue11AmStaff.map(({ staff }) =>
              staff ? (
                <a
                  key={staff.id}
                  href={buildOverdue11AmWhatsAppHref(staff)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Send WhatsApp Enquiry: ID #{staff.id} {staff.nickname || staff.fullName}
                </a>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Owner Direct Start Bar (Owners NEVER see forced face-scan prompt) */}
      <div className="glass-card rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!isOwner && (
            <div className="flex items-center gap-2 p-1 rounded-xl glass-subcard w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setCameraModeTab('manual')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  cameraModeTab === 'manual'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Camera className="h-4 w-4" />
                Manual Snap Mode
              </button>

              <button
                type="button"
                onClick={() => setCameraModeTab('kiosk')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  cameraModeTab === 'kiosk'
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <ScanFace className="h-4 w-4" />
                Scan (CC Camera)
              </button>
            </div>
          )}

          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setCameraModeTab('manual');
                const loadedCount = onPopulateAllStaffToAttendance
                  ? onPopulateAllStaffToAttendance()
                  : counts.total;
                playSuccessChime();
                setDropMessage(
                  `Owner Attendance Ready — ${loadedCount} active staff profile(s) & live attendance roster loaded ✓`
                );
                window.setTimeout(() => {
                  rosterContainerRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }, 60);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-extrabold hover:bg-emerald-700 shadow-xs cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Start (Load Staff &amp; Attendance)
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setAddError('');
            setStaffIdInput('');
            setAddModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-bold hover:bg-amber-700 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Staff by ID to Attendance
        </button>
      </div>

      {/* 2026 Interactive Date Navigation Bar */}
      <DateNav2026
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        loggedDates={loggedDates}
        dotColorClass="bg-emerald-500"
        accentLabel="Present (Camera)"
        restrictMonthStart={accessRole === 'manager' ? `${getMonthMetaFromIso(todayIst).key}-01` : undefined}
        restrictMonthEnd={
          accessRole === 'manager'
            ? `${getMonthMetaFromIso(todayIst).key}-${String(
                getMonthMetaFromIso(todayIst).daysCount
              ).padStart(2, '0')}`
            : undefined
        }
        onDownloadPdf={onDownloadPdf}
      />

      {accessRole === 'manager' && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
              GPS-Tracked Live Attendance (CEO #1 &bull; Manager #2 &bull; Restricted Admin)
            </div>
            <p className="text-[11px] text-emerald-800 font-semibold mt-0.5">
              GPS location is verified against Office Branch 1 or Branch 2 before capturing Morning In / Evening Out.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {([1, 2] as const).map((mgrId) => {
              const mgrStaff = staffById.get(mgrId);
              if (!mgrStaff || mgrStaff.status === 'resigned') return null;
              const rec = dailyAttendance[String(mgrStaff.id)]?.[selectedDate];
              const doneIn = Boolean(rec?.checkInPhoto);
              const doneOut = Boolean(rec?.checkOutPhoto);
              return (
                <button
                  key={mgrStaff.id}
                  type="button"
                  onClick={() =>
                    setCameraTarget({
                      staff: mgrStaff,
                      mode: !doneIn ? 'check-in' : 'check-out',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-[#16A34A] text-white hover:bg-[#15803D] cursor-pointer shadow-xs"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    ID #{mgrStaff.id} ({mgrId === 1 ? 'CEO' : 'Manager'}) •{' '}
                    {!doneIn ? 'GPS Check-In' : !doneOut ? 'GPS Check-Out' : 'Re-Scan GPS'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {dropMessage && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-bold flex items-center justify-between gap-2">
          <span>{dropMessage}</span>
          <button
            type="button"
            onClick={() => setDropMessage('')}
            className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {voiceAnnouncement && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border border-amber-300 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-600" />
              AI Sales Assistant (Motu-Patlu Voice)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakMotuPatluVoice(voiceAnnouncement.fullSpokenText)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Replay
              </button>
              <button
                type="button"
                onClick={() => setVoiceAnnouncement(null)}
                className="p-1 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                <X className="h-4 w-4 text-amber-900" />
              </button>
            </div>
          </div>
          <p className="text-xs font-extrabold text-emerald-900 bg-white/85 px-3 py-1.5 rounded-xl border border-emerald-200">
            {voiceAnnouncement.bonusToast}
          </p>
          <p className="text-xs sm:text-sm font-bold text-[#0F172A] leading-relaxed">
            {voiceAnnouncement.personalDialogue}
          </p>
          {voiceAnnouncement.topPerformerChallenge && (
            <p className="text-xs font-bold text-rose-900 bg-rose-50/85 px-3 py-2 rounded-xl border border-rose-200">
              {voiceAnnouncement.topPerformerChallenge}
            </p>
          )}
        </div>
      )}

      {!isOwner && cameraModeTab === 'kiosk' ? (
        <React.Suspense
          fallback={
            <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-600">
              Loading Auto Face-Scan Kiosk...
            </div>
          }
        >
          <AutoFaceKioskScanner
            selectedDate={selectedDate}
            readableDate={dayInfo.readableDate}
            enrolledRosterStaff={visibleRoster
              .map(({ staff }) => staff)
              .filter((s): s is StaffProfile => Boolean(s && !isResignedArchived(s)))}
            dailyAttendance={dailyAttendance}
            onCheckInCapture={onCheckInCapture}
            onCheckOutCapture={onCheckOutCapture}
            onOpenStaffProfile={onOpenStaffProfile}
          />
        </React.Suspense>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter attendance roster by ID #, Name..."
              className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
            />
          </div>

      {/* Attendance List */}
      <div ref={rosterContainerRef} className="glass-card rounded-2xl overflow-hidden">
        {visibleRoster.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-[#0F172A] font-semibold">
              No staff assigned to Live Camera Attendance for {monthMeta.fullName} 2026.
            </p>
            <p className="text-sm text-slate-600 mt-1">
              Staff Attendance is independent of Daily Earnings. Click &ldquo;Add Staff by ID to Attendance&rdquo;
              to capture live Check-In &amp; Check-Out camera attendance.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {visibleRoster.map(({ entry, staff }) => {
              if (!staff) return null;
              const key = String(staff.id);
              const attMap = dailyAttendance[key] || {};
              const record = attMap[selectedDate];
              const daySummary = getAttendanceDaySummary(record);
              const isPresentToday = daySummary.code === 'P';
              const isOverdue11Am = isPast11AmToday && !daySummary.checkedIn && !isResignedArchived(staff);

              const monthDays = DAYS_BY_MONTH[monthMeta.index];
              const startIso = entry.addedAt ? entry.addedAt.slice(0, 10) : '2026-01-01';
              const endIso = todayIst > selectedDate ? todayIst : selectedDate;
              let mPresent = 0;
              let mAbsent = 0;
              for (const d of monthDays) {
                const rec = attMap[d.isoDate];
                if (hasLiveCameraProof(rec)) {
                  mPresent += 1;
                } else if (d.isoDate >= startIso && d.isoDate <= endIso) {
                  mAbsent += 1;
                }
              }

              return (
                <div key={staff.id} className="px-4 sm:px-5 py-4 hover:bg-slate-50/80 space-y-3 transition-colors">
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    {/* Left: Staff Identity + Default Absent / Camera Present Pill */}
                    <div className="min-w-0 space-y-2">
                      <EmployeeBadge
                        fullName={staff.fullName}
                        nickname={staff.nickname}
                        colorHex={staff.colorHex}
                        staffProfile={staff}
                        phone={staff.phone}
                        onOpenStaffProfile={onOpenStaffProfile}
                        extraTag={
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                                isPresentToday
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {daySummary.label}
                            </span>
                            {daySummary.checkOutPending && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                Check-Out Pending
                              </span>
                            )}
                            {isOverdue11Am && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                                Overdue (No Check-In)
                              </span>
                            )}
                            {record?.checkInTime && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
                                In: {record.checkInTime}
                              </span>
                            )}
                            {record?.checkOutTime && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 tabular-nums">
                                Out: {record.checkOutTime}
                              </span>
                            )}
                            {record?.totalDuration && record.totalDuration !== '—' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 tabular-nums">
                                <Clock className="h-3 w-3" />
                                Hours: {record.totalDuration}
                              </span>
                            )}
                            {entry.status === 'resigned' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                Resigned
                              </span>
                            )}
                          </div>
                        }
                      />

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-600 font-medium">
                          {monthMeta.shortName} 2026:
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold tabular-nums">
                          Present: {mPresent}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 font-semibold tabular-nums">
                          Absent: {mAbsent}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                          {staff.jobRole || 'Staff'} &bull; {staff.villageCity || 'Ongole'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenStaffProfile(staff.id)}
                          className="text-sky-700 hover:underline font-bold cursor-pointer"
                        >
                          View Full Profile
                        </button>
                      </div>
                    </div>

                    {/* Middle: Side-by-Side Check-In & Check-Out Photos or Owner Direct Logs */}
                    {(record?.checkInPhoto ||
                      record?.checkOutPhoto ||
                      record?.checkInMethod === 'Owner Direct' ||
                      record?.checkOutMethod === 'Owner Direct') && (
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {record.checkInPhoto ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomPhoto({
                                src: record.checkInPhoto!,
                                title: `Check-In — ID #${staff.id} ${formatEmployeeDisplayName(
                                  staff.fullName,
                                  staff.nickname
                                )}`,
                                subtitle: `${dayInfo.readableDate} • Check-In: ${
                                  record.checkInTime || '—'
                                } IST`,
                              })
                            }
                            className="group relative flex items-center gap-2 p-1.5 pr-2.5 rounded-xl glass-accent-emerald hover:brightness-98 cursor-pointer text-left"
                          >
                            <div className="relative h-12 w-12 rounded-lg overflow-hidden border border-emerald-300 shrink-0">
                              <img
                                src={record.checkInPhoto}
                                alt="Check-In"
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                                <ZoomIn className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                              </span>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-emerald-800">
                                Check-In
                              </div>
                              <div className="text-xs font-bold text-[#0F172A] tabular-nums">
                                {record.checkInTime || '—'}
                              </div>
                              <div className="text-[9px] text-emerald-700 font-semibold">
                                {record.checkInMethod || 'Manual Snap'}
                              </div>
                            </div>
                          </button>
                        ) : record.checkInMethod === 'Owner Direct' ? (
                          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-left">
                            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                            <div>
                              <div className="text-[10px] font-bold uppercase text-emerald-800">
                                Check-In
                              </div>
                              <div className="text-xs font-bold text-[#0F172A] tabular-nums">
                                {record.checkInTime || '—'}
                              </div>
                              <div className="text-[9px] text-emerald-700 font-semibold">
                                Owner Direct
                              </div>
                            </div>
                          </div>
                        ) : null}

                        {record.checkOutPhoto ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomPhoto({
                                src: record.checkOutPhoto!,
                                title: `Check-Out — ID #${staff.id} ${formatEmployeeDisplayName(
                                  staff.fullName,
                                  staff.nickname
                                )}`,
                                subtitle: `${dayInfo.readableDate} • Check-Out: ${
                                  record.checkOutTime || '—'
                                } IST${
                                  record.totalDuration ? ` • Duration: ${record.totalDuration}` : ''
                                }`,
                              })
                            }
                            className="group relative flex items-center gap-2 p-1.5 pr-2.5 rounded-xl glass-accent-sky hover:brightness-98 cursor-pointer text-left"
                          >
                            <div className="relative h-12 w-12 rounded-lg overflow-hidden border border-sky-300 shrink-0">
                              <img
                                src={record.checkOutPhoto}
                                alt="Check-Out"
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                                <ZoomIn className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                              </span>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-sky-800">
                                Check-Out
                              </div>
                              <div className="text-xs font-bold text-[#0F172A] tabular-nums">
                                {record.checkOutTime || '—'}
                              </div>
                              <div className="text-[9px] text-sky-700 font-semibold">
                                {record.checkOutMethod || 'Manual Snap'}
                              </div>
                            </div>
                          </button>
                        ) : record.checkOutMethod === 'Owner Direct' ? (
                          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-left">
                            <CheckCircle2 className="h-5 w-5 text-sky-700 shrink-0" />
                            <div>
                              <div className="text-[10px] font-bold uppercase text-sky-800">
                                Check-Out
                              </div>
                              <div className="text-xs font-bold text-[#0F172A] tabular-nums">
                                {record.checkOutTime || '—'}
                              </div>
                              <div className="text-[9px] text-sky-700 font-semibold">
                                Owner Direct
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* Right: Owner Direct Controls + Camera Buttons (Disabled for Resigned / Old Employees) */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isResignedArchived(staff) ? (
                        <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
                          Resigned / Inactive (Camera Locked)
                        </span>
                      ) : (
                        <>
                          {accessRole === 'owner' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  playSuccessChime();
                                  onCheckInCapture(
                                    staff.id,
                                    selectedDate,
                                    record?.checkInPhoto || '',
                                    new Date(),
                                    'Owner Direct'
                                  );
                                  setDropMessage(
                                    `Marked Present (Owner Direct) for ID #${staff.id} ${staff.fullName} ✓`
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                {isPresentToday ? 'Update Check-In' : 'Mark Present'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playSuccessChime();
                                  onCheckOutCapture(
                                    staff.id,
                                    selectedDate,
                                    record?.checkOutPhoto || '',
                                    new Date(),
                                    'Owner Direct'
                                  );
                                  setDropMessage(
                                    `Logged Check-Out (Owner Direct) for ID #${staff.id} ${staff.fullName} ✓`
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                Log Check-Out
                              </button>
                            </>
                          )}
                          {isOverdue11Am && (
                            <a
                              href={buildOverdue11AmWhatsAppHref(staff)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Send WhatsApp Enquiry
                            </a>
                          )}

                          {!isOwner && (
                            <>
                              <button
                                type="button"
                                onClick={() => setCameraTarget({ staff, mode: 'check-in' })}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  record?.checkInPhoto
                                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                }`}
                              >
                                <Camera className="h-3.5 w-3.5" />
                                {record?.checkInPhoto ? 'Re-Capture Check-In' : 'Open Check-In Camera'}
                              </button>

                              <button
                                type="button"
                                onClick={() => setCameraTarget({ staff, mode: 'check-out' })}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  record?.checkOutPhoto
                                    ? 'bg-sky-600 text-white border-sky-600 hover:bg-sky-700'
                                    : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                                }`}
                              >
                                <Camera className="h-3.5 w-3.5" />
                                {record?.checkOutPhoto ? 'Re-Capture Check-Out' : 'Open Check-Out Camera'}
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {(isPresentToday || daySummary.checkedIn) && (
                        <button
                          type="button"
                          onClick={() => onDeleteAttendanceMark(staff.id, selectedDate)}
                          title="Delete this date's camera mark (Password Protected)"
                          className="p-2 rounded-xl text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Row footer actions */}
                  <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenStatement(staff)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      2026 Statement
                    </button>

                    <div className="flex items-center gap-1.5">
                      {entry.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onResignAttendance(staff.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 cursor-pointer"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Resign
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRosterEntry(staff.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}

      {/* Live Camera Capture Modal */}
      <LiveCameraModal
        isOpen={Boolean(cameraTarget)}
        mode={cameraTarget?.mode || 'check-in'}
        staffLabel={
          cameraTarget
            ? `ID #${cameraTarget.staff.id} — ${formatEmployeeDisplayName(
                cameraTarget.staff.fullName,
                cameraTarget.staff.nickname
              )}`
            : ''
        }
        employeeName={cameraTarget?.staff.fullName || ''}
        isoDate={selectedDate}
        referenceFacePhoto={cameraTarget?.staff.facePhoto}
        defaultFacingMode="environment"
        lockFacingMode={false}
        requireGps={accessRole === 'manager'}
        settings={settings}
        onClose={() => setCameraTarget(null)}
        onConfirmCapture={(photoDataUrl, capturedAt, gps) => {
          if (!cameraTarget) return;
          const empName = cameraTarget.staff.fullName;
          if (cameraTarget.mode === 'check-in') {
            onCheckInCapture(
              cameraTarget.staff.id,
              selectedDate,
              photoDataUrl,
              capturedAt,
              'Manual Snap',
              gps
            );
          } else {
            onCheckOutCapture(
              cameraTarget.staff.id,
              selectedDate,
              photoDataUrl,
              capturedAt,
              'Manual Snap',
              gps
            );
          }
          if (isEditorStaff(cameraTarget.staff)) {
            playSuccessChime();
            setVoiceAnnouncement(null);
            setDropMessage(`OK, thanks ${empName}! Your attendance is marked.`);
            return;
          }
          setDropMessage(`Congratulations! Your attendance is dropped. Thanks, ${empName}!`);
          const ann = buildMotuPatluAttendanceAnnouncement({
            employeeId: cameraTarget.staff.id,
            employeeName: cameraTarget.staff.nickname || cameraTarget.staff.fullName,
            yesterdayTopName: yesterdayTopPerformer?.name,
            yesterdayTopAmount: yesterdayTopPerformer?.amount,
          });
          setVoiceAnnouncement(ann);
          speakMotuPatluVoice(ann.fullSpokenText);
        }}
      />

      {/* Photo Zoom Lightbox Modal */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="glass-panel-dark rounded-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-bold text-[#0F172A] text-sm truncate">{zoomPhoto.title}</h4>
                <p className="text-xs text-slate-600 truncate">{zoomPhoto.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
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

      {/* Add Staff by ID to Attendance Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-amber-200">
            <div className="px-5 py-4 bg-amber-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Add Staff to Attendance Roster
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {addError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enter Staff ID Number (from Staff Personal Details)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={staffIdInput}
                  onChange={(e) => {
                    setStaffIdInput(e.target.value.replace(/\D/g, ''));
                    setAddError('');
                  }}
                  placeholder="e.g., 1"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  Or quick-select from Staff Personal Details:
                </div>
                {availableToAdd.length === 0 ? (
                  <div className="text-xs text-slate-600 p-3 rounded-xl glass-subcard">
                    All active staff are already in Attendance (or create a staff member in Staff Personal
                    Details first).
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto glass-subcard rounded-xl divide-y divide-slate-200">
                    {availableToAdd.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setStaffIdInput(String(sp.id))}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between cursor-pointer ${
                          staffIdInput === String(sp.id) ? 'bg-amber-50' : 'hover:bg-slate-100'
                        }`}
                      >
                        <span className="font-semibold text-[#0F172A]">
                          ID #{sp.id} — {formatEmployeeDisplayName(sp.fullName, sp.nickname)}
                        </span>
                        <span className="text-slate-600">{sp.jobRole || sp.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 cursor-pointer"
                >
                  Add to Attendance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

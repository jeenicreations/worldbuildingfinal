import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Database,
  Film,
  IndianRupee,
  LayoutGrid,
  Play,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { DateNav2026 } from '../components/DateNav2026';
import {
  AccessRole,
  AttendanceRecord,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  EditorSubmittedLead,
  StaffProfile,
} from '../types';
import {
  DAYS_BY_MONTH,
  formatReadableDate,
  getMonthMetaFromIso,
  getTodayIST2026,
} from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import {
  formatEmployeeDisplayName,
  formatINR,
  getAttendanceDaySummary,
  getInitials,
  isAttendanceRecordPresent,
  isEditorStaff,
} from '../utils/format';
import { playTapSound } from '../utils/sound';
import { OwnerLeadsVaultView } from './OwnerLeadsVaultView';

interface StaffWorkingDataViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  accessRole: AccessRole;
  staffProfiles: StaffProfile[];
  earningsRoster: EarningsEmployee[];
  editorsRoster: EditorProfile[];
  dailyEarnings: Record<string, Record<string, number>>;
  dailyVideos: Record<string, Record<string, number>>;
  dailyVideoDetails: Record<string, Record<string, EditorDailyVideoDetail>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  submittedLeads: EditorSubmittedLead[];
  onSetTelecallerEarning: (staff: StaffProfile, isoDate: string, amount: number) => void;
  onStartStaffData: (staffId: number) => void;
  onDeleteLead?: (lead: EditorSubmittedLead) => void;
  onDownloadPdf?: (isoDate: string) => void;
}

export function getStaffRoleDisplayBadge(staff: StaffProfile): {
  label: string;
  className: string;
} {
  const roleTrim = (staff.jobRole || '').trim();
  if (staff.id === 1 || /\bceo\b/i.test(roleTrim)) {
    return {
      label: 'CEO',
      className: 'bg-[#16A34A] text-white border-[#16A34A]',
    };
  }
  if (staff.id === 2 || /\bmanager\b/i.test(roleTrim)) {
    return {
      label: 'Manager',
      className: 'bg-[#16A34A] text-white border-[#16A34A]',
    };
  }
  if (isEditorStaff(staff)) {
    return {
      label: 'EDITOR',
      className: 'bg-[#DC2626] text-white border-[#DC2626]',
    };
  }
  return {
    label: 'TELECALLER',
    className: 'bg-[#16A34A] text-white border-[#16A34A]',
  };
}

export const StaffWorkingDataView: React.FC<StaffWorkingDataViewProps> = ({
  selectedDate,
  onSelectDate,
  accessRole,
  staffProfiles,
  earningsRoster,
  editorsRoster,
  dailyEarnings,
  dailyVideos,
  dailyVideoDetails,
  dailyAttendance,
  submittedLeads,
  onSetTelecallerEarning,
  onStartStaffData,
  onDeleteLead,
  onDownloadPdf,
}) => {
  const todayIst = getTodayIST2026();
  const currentMonthMeta = getMonthMetaFromIso(todayIst);
  const effectiveDate =
    accessRole === 'manager' && !selectedDate.startsWith(currentMonthMeta.key)
      ? todayIst
      : selectedDate;
  const monthMeta = getMonthMetaFromIso(effectiveDate);
  const monthDays = DAYS_BY_MONTH[monthMeta.index];

  const [selectedStaffForCalendar, setSelectedStaffForCalendar] = useState<StaffProfile | null>(null);
  const [editorsSubTab, setEditorsSubTab] = useState<'videos' | 'google-data'>('videos');
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; title: string } | null>(null);

  const activeStaff = useMemo(
    () => staffProfiles.filter((s) => s.status === 'active').sort((a, b) => a.id - b.id),
    [staffProfiles]
  );

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of activeStaff) {
      const attMap = dailyAttendance[String(s.id)] || {};
      for (const [dt, rec] of Object.entries(attMap)) {
        if (isAttendanceRecordPresent(rec)) set.add(dt);
      }
    }
    return set;
  }, [activeStaff, dailyAttendance]);

  const monthCountsByStaffId = useMemo(() => {
    const out = new Map<number, { presents: number; absents: number }>();
    const cutoffIso =
      monthMeta.key === currentMonthMeta.key
        ? todayIst
        : monthDays[monthDays.length - 1]?.isoDate || effectiveDate;

    for (const s of activeStaff) {
      const attMap = dailyAttendance[String(s.id)] || {};
      const joinIso = s.joiningDate || '2026-01-01';
      let presents = 0;
      let absents = 0;
      for (const d of monthDays) {
        const rec = attMap[d.isoDate];
        if (isAttendanceRecordPresent(rec)) {
          presents += 1;
        } else if (d.isoDate >= joinIso && d.isoDate <= cutoffIso) {
          absents += 1;
        }
      }
      out.set(s.id, { presents, absents });
    }
    return out;
  }, [activeStaff, dailyAttendance, monthDays, monthMeta.key, currentMonthMeta.key, todayIst, effectiveDate]);

  const editorsList = useMemo(
    () => activeStaff.filter((s) => isEditorStaff(s)),
    [activeStaff]
  );

  const telecallersList = useMemo(
    () => activeStaff.filter((s) => !isEditorStaff(s)),
    [activeStaff]
  );

  const getEditorVideoStats = (staff: StaffProfile) => {
    const linkedEd = editorsRoster.find((ed) => ed.staffId === staff.id);
    const edIds = [linkedEd?.id, `ed_staff_${staff.id}`].filter(Boolean) as string[];
    const uniqueEdIds = Array.from(new Set(edIds));
    let visual = 0;
    let strong = 0;
    let modelVisual = 0;
    let total = 0;
    for (const edId of uniqueEdIds) {
      const det = dailyVideoDetails[edId]?.[effectiveDate];
      if (det) {
        visual += det.visual || 0;
        strong += det.strong || 0;
        modelVisual += det.modelVisual || 0;
        total += det.total || dailyVideos[edId]?.[effectiveDate] || 0;
      } else {
        total += dailyVideos[edId]?.[effectiveDate] || 0;
      }
    }
    return { visual, strong, modelVisual, total };
  };

  const getTelecallerEarningEntry = (staff: StaffProfile) => {
    const linkedEmp = earningsRoster.find((e) => e.staffId === staff.id) || null;
    const amount = linkedEmp ? Number(dailyEarnings[linkedEmp.id]?.[effectiveDate]) || 0 : 0;
    return { linkedEmp, amount };
  };

  const telecallerDateTotal = useMemo(() => {
    let sum = 0;
    for (const s of telecallersList) {
      const linkedEmp = earningsRoster.find((e) => e.staffId === s.id);
      if (linkedEmp) {
        sum += Number(dailyEarnings[linkedEmp.id]?.[effectiveDate]) || 0;
      }
    }
    return sum;
  }, [telecallersList, earningsRoster, dailyEarnings, effectiveDate]);

  const activeMonthBounds =
    accessRole === 'manager'
      ? {
          minIso: `${currentMonthMeta.key}-01`,
          maxIso: `${currentMonthMeta.key}-${String(currentMonthMeta.daysCount).padStart(2, '0')}`,
        }
      : undefined;

  if (editorsSubTab === 'google-data') {
    return (
      <div className="space-y-4 pb-28">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-gray-200 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setEditorsSubTab('videos');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-gray-300 bg-white hover:bg-gray-100 text-xs font-extrabold text-[#0D0D0D] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Staff Working Data
          </button>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#DC2626]">
            Editors &rarr; Google Data Leads ({submittedLeads.length})
          </span>
        </div>

        <OwnerLeadsVaultView
          leads={submittedLeads}
          accessRole={accessRole}
          onDeleteLead={onDeleteLead}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28">
      {/* Header */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
            <Users className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              STAFF WORKING DATA
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 mt-0.5">
              Tap any staff square photo to view their monthly Present / Absent calendar &bull; Editors (Red) vs Telecallers (Green) daily output.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            setEditorsSubTab('google-data');
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#DC2626] text-white text-xs sm:text-sm font-extrabold hover:bg-red-700 shadow-xs cursor-pointer shrink-0"
        >
          <Database className="h-4 w-4" />
          Editors &rarr; Google Data Leads ({submittedLeads.length})
        </button>
      </div>

      {/* Date Navigation (369 restricted strictly to Current Active Month) */}
      <DateNav2026
        selectedDate={effectiveDate}
        onSelectDate={onSelectDate}
        loggedDates={loggedDates}
        dotColorClass="bg-[#16A34A]"
        accentLabel="Present"
        restrictMonthStart={activeMonthBounds?.minIso}
        restrictMonthEnd={activeMonthBounds?.maxIso}
        onDownloadPdf={onDownloadPdf}
      />

      {/* Section 1: Square Photo Grid of All Staff Side-by-Side (Click Photo -> Attendance Calendar & P/A Count) */}
      <div className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#0D0D0D]" />
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              ALL STAFF ATTENDANCE CARDS &bull; {monthMeta.fullName} 2026 ({activeStaff.length})
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-neutral-500">
            Click any photo for P / A calendar history
          </span>
        </div>

        {activeStaff.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            No active staff found. Add profiles inside Staff Personal Details.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {activeStaff.map((staff) => {
              const roleBadge = getStaffRoleDisplayBadge(staff);
              const counts = monthCountsByStaffId.get(staff.id) || { presents: 0, absents: 0 };
              const displayName = formatEmployeeDisplayName(staff.fullName, staff.nickname);
              return (
                <div
                  key={staff.id}
                  onClick={() => {
                    playTapSound();
                    setSelectedStaffForCalendar(staff);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedStaffForCalendar(staff);
                    }
                  }}
                  className="group rounded-2xl bg-[#F8F9FA] hover:bg-white border border-gray-200 hover:border-[#0D0D0D] p-2.5 flex flex-col gap-2 transition-all cursor-pointer shadow-xs"
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-gray-200 bg-white">
                    {staff.facePhoto ? (
                      <img
                        src={staff.facePhoto}
                        alt={displayName}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    ) : (
                      <div
                        className="h-full w-full flex items-center justify-center text-xl font-extrabold"
                        style={{ backgroundColor: hexToSoftBg(staff.colorHex, 0.18) }}
                      >
                        {getInitials(staff.fullName, staff.nickname)}
                      </div>
                    )}
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-white/95 border border-gray-200 text-[#0D0D0D] text-[10px] font-extrabold tabular-nums">
                      ID #{staff.id}
                    </span>
                    <span
                      className={`absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider border shadow-xs ${roleBadge.className}`}
                    >
                      {roleBadge.label}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="font-display font-extrabold text-xs text-[#0D0D0D] truncate">
                      {displayName}
                    </div>
                    <div className="text-[10px] font-bold text-neutral-700 bg-white border border-gray-200 rounded-lg px-2 py-1 text-center tabular-nums">
                      This Month Presents: <span className="text-[#16A34A]">{counts.presents}</span> | Absents:{' '}
                      <span className="text-[#DC2626]">{counts.absents}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Color-Coded Role Columns (EDITORS Red #DC2626 vs TELECALLERS Green #16A34A) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* EDITORS COLUMN — Red (#DC2626) + White Text */}
        <div className="rounded-3xl overflow-hidden border-2 border-[#DC2626] shadow-sm bg-[#DC2626] text-white">
          <div className="px-5 py-4 border-b border-white/25 flex flex-wrap items-center justify-between gap-2 bg-[#B91C1C]">
            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-white shrink-0" />
              <div>
                <h3 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-tight">
                  EDITORS ({editorsList.length})
                </h3>
                <p className="text-[11px] text-white/85 font-semibold">
                  Daily Videos Done ({formatReadableDate(effectiveDate)})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setEditorsSubTab('google-data');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-[#DC2626] text-xs font-extrabold hover:bg-red-50 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              Google Data Leads
            </button>
          </div>

          <div className="divide-y divide-white/20">
            {editorsList.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-white/90 font-semibold">
                No active Editors found.
              </div>
            ) : (
              editorsList.map((staff) => {
                const stats = getEditorVideoStats(staff);
                return (
                  <div
                    key={staff.id}
                    className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#DC2626] hover:bg-[#B91C1C]/80 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {staff.facePhoto ? (
                        <img
                          src={staff.facePhoto}
                          alt={staff.fullName}
                          className="h-9 w-9 rounded-xl object-cover border border-white/40 shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center text-xs font-extrabold border border-white/40 shrink-0">
                          {getInitials(staff.fullName, staff.nickname)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-white text-[#DC2626] text-[10px] font-extrabold tabular-nums">
                            ID #{staff.id}
                          </span>
                          <span className="font-display font-extrabold text-xs sm:text-sm truncate">
                            {formatEmployeeDisplayName(staff.fullName, staff.nickname)}
                          </span>
                        </div>
                        <div className="text-[11px] text-white/90 font-semibold tabular-nums mt-0.5">
                          Visual: {stats.visual} &bull; Strong: {stats.strong} &bull; Model+Visual: {stats.modelVisual}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="px-3 py-1 rounded-xl bg-black/25 border border-white/30 text-xs font-extrabold tabular-nums">
                        Total: {stats.total}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartStaffData(staff.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white text-[#DC2626] text-[11px] font-extrabold hover:bg-red-50 cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Start
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* TELECALLERS COLUMN — Green (#16A34A) + White Text */}
        <div className="rounded-3xl overflow-hidden border-2 border-[#16A34A] shadow-sm bg-[#16A34A] text-white">
          <div className="px-5 py-4 border-b border-white/25 flex flex-wrap items-center justify-between gap-2 bg-[#15803D]">
            <div className="flex items-center gap-2">
              <IndianRupee className="h-5 w-5 text-white shrink-0" />
              <div>
                <h3 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-tight">
                  TELECALLERS ({telecallersList.length})
                </h3>
                <p className="text-[11px] text-white/90 font-semibold">
                  Date-Wise Earnings ({formatReadableDate(effectiveDate)}) &bull; Admin Entry Only
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-white text-[#15803D] text-xs font-extrabold tabular-nums">
              {formatINR(telecallerDateTotal)}
            </span>
          </div>

          <div className="divide-y divide-white/20">
            {telecallersList.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-white/90 font-semibold">
                No active Telecallers found.
              </div>
            ) : (
              telecallersList.map((staff) => {
                const { amount } = getTelecallerEarningEntry(staff);
                const roleBadge = getStaffRoleDisplayBadge(staff);
                return (
                  <div
                    key={staff.id}
                    className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#16A34A] hover:bg-[#15803D]/85 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {staff.facePhoto ? (
                        <img
                          src={staff.facePhoto}
                          alt={staff.fullName}
                          className="h-9 w-9 rounded-xl object-cover border border-white/40 shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center text-xs font-extrabold border border-white/40 shrink-0">
                          {getInitials(staff.fullName, staff.nickname)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-white text-[#15803D] text-[10px] font-extrabold tabular-nums">
                            ID #{staff.id}
                          </span>
                          <span className="font-display font-extrabold text-xs sm:text-sm truncate">
                            {formatEmployeeDisplayName(staff.fullName, staff.nickname)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[9px] font-extrabold uppercase">
                            {roleBadge.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#15803D]">
                          ₹
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          value={amount > 0 ? amount : ''}
                          placeholder="0"
                          aria-label={`${staff.fullName} earning on ${effectiveDate}`}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            onSetTelecallerEarning(staff, effectiveDate, val);
                          }}
                          className="w-28 pl-6 pr-2.5 py-1.5 rounded-xl bg-white text-[#0D0D0D] text-xs font-extrabold text-right tabular-nums focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartStaffData(staff.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white text-[#15803D] text-[11px] font-extrabold hover:bg-green-50 cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Start
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Total Bar */}
          <div className="px-5 py-3.5 bg-[#14532D] border-t border-white/25 flex items-center justify-between text-sm font-extrabold">
            <span className="uppercase tracking-wider">
              TOTAL ({formatReadableDate(effectiveDate)})
            </span>
            <span className="font-display text-base sm:text-lg tabular-nums">
              {formatINR(telecallerDateTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* Employee Attendance Calendar & P/A History Modal */}
      {selectedStaffForCalendar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] border border-gray-200 shadow-2xl flex flex-col overflow-hidden text-[#0D0D0D]">
            {(() => {
              const st = selectedStaffForCalendar;
              const counts = monthCountsByStaffId.get(st.id) || { presents: 0, absents: 0 };
              const attMap = dailyAttendance[String(st.id)] || {};
              const roleBadge = getStaffRoleDisplayBadge(st);
              const cutoffIso =
                monthMeta.key === currentMonthMeta.key
                  ? todayIst
                  : monthDays[monthDays.length - 1]?.isoDate || effectiveDate;
              const joinIso = st.joiningDate || '2026-01-01';

              return (
                <>
                  <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-2 bg-white shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setSelectedStaffForCalendar(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-gray-300 bg-white hover:bg-gray-100 text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#0D0D0D] text-white text-[11px] font-extrabold">
                            ID #{st.id}
                          </span>
                          <span className="font-display font-extrabold text-sm sm:text-base truncate">
                            {formatEmployeeDisplayName(st.fullName, st.nickname)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${roleBadge.className}`}
                          >
                            {roleBadge.label}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-neutral-700 mt-0.5 tabular-nums">
                          This Month Presents: <span className="text-[#16A34A]">{counts.presents}</span> | Absents:{' '}
                          <span className="text-[#DC2626]">{counts.absents}</span> ({monthMeta.fullName} 2026)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStaffForCalendar(null);
                          onStartStaffData(st.id);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0D0D0D] text-white text-xs font-extrabold hover:bg-neutral-800 cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Start
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStaffForCalendar(null)}
                        className="p-1.5 rounded-xl text-neutral-500 hover:bg-gray-100 cursor-pointer"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#F8F9FA]">
                    {/* Big P / A Summary Banner */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-[#16A34A] text-white p-4 shadow-xs">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                          This Month Presents
                        </div>
                        <div className="font-display text-3xl font-extrabold tabular-nums mt-1 flex items-center gap-2">
                          <CheckCircle2 className="h-6 w-6" />
                          {counts.presents}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#DC2626] text-white p-4 shadow-xs">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                          This Month Absents
                        </div>
                        <div className="font-display text-3xl font-extrabold tabular-nums mt-1">
                          {counts.absents}
                        </div>
                      </div>
                    </div>

                    {/* Full Month Calendar Grid */}
                    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-neutral-600">
                        <CalendarDays className="h-4 w-4" />
                        {monthMeta.fullName} 2026 Attendance Calendar (P / A)
                      </div>

                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                        {monthDays.map((d) => {
                          const rec = attMap[d.isoDate];
                          const summary = getAttendanceDaySummary(rec);
                          const isFuture = d.isoDate > cutoffIso || d.isoDate < joinIso;
                          const isP = summary.code === 'P';

                          return (
                            <div
                              key={d.isoDate}
                              className={`rounded-xl border p-2 text-center space-y-1 ${
                                isFuture && !isP
                                  ? 'bg-gray-50 border-gray-200 text-neutral-400'
                                  : isP
                                    ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                    : 'bg-red-50 border-red-200 text-[#DC2626]'
                              }`}
                            >
                              <div className="text-[10px] font-bold opacity-85">
                                {d.shortWeekday} {d.day}
                              </div>
                              <div className="font-display text-sm font-extrabold">
                                {isFuture && !isP ? '—' : summary.code}
                              </div>
                              {rec?.checkInTime && (
                                <div className="text-[9px] font-semibold truncate">
                                  {rec.checkInTime}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Detailed Check-In / Check-Out History */}
                    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-600">
                        Detailed Check-In &amp; Check-Out Logs
                      </div>
                      <div className="divide-y divide-gray-200">
                        {monthDays
                          .filter((d) => Boolean(attMap[d.isoDate]))
                          .reverse()
                          .map((d) => {
                            const rec = attMap[d.isoDate]!;
                            const summary = getAttendanceDaySummary(rec);
                            return (
                              <div
                                key={d.isoDate}
                                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div>
                                  <span className="font-bold">{formatReadableDate(d.isoDate)}</span>
                                  <span
                                    className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      summary.code === 'P'
                                        ? 'bg-[#16A34A] text-white'
                                        : 'bg-[#DC2626] text-white'
                                    }`}
                                  >
                                    {summary.label}
                                  </span>
                                  <div className="text-[11px] text-neutral-600 tabular-nums mt-0.5">
                                    In: {rec.checkInTime || '—'} &bull; Out: {rec.checkOutTime || '—'} &bull; Hours:{' '}
                                    {rec.totalDuration || '—'}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {rec.checkInPhoto && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setZoomPhoto({
                                          src: rec.checkInPhoto!,
                                          title: `In • ${formatReadableDate(d.isoDate)}`,
                                        })
                                      }
                                      className="relative cursor-pointer"
                                    >
                                      <img
                                        src={rec.checkInPhoto}
                                        alt="In"
                                        className="h-9 w-9 rounded-lg object-cover border border-emerald-300"
                                      />
                                      <ZoomIn className="h-3 w-3 text-white absolute bottom-0.5 right-0.5 drop-shadow" />
                                    </button>
                                  )}
                                  {rec.checkOutPhoto && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setZoomPhoto({
                                          src: rec.checkOutPhoto!,
                                          title: `Out • ${formatReadableDate(d.isoDate)}`,
                                        })
                                      }
                                      className="relative cursor-pointer"
                                    >
                                      <img
                                        src={rec.checkOutPhoto}
                                        alt="Out"
                                        className="h-9 w-9 rounded-lg object-cover border border-sky-300"
                                      />
                                      <ZoomIn className="h-3 w-3 text-white absolute bottom-0.5 right-0.5 drop-shadow" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <span className="font-bold text-xs sm:text-sm">{zoomPhoto.title}</span>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 bg-black flex justify-center">
              <img src={zoomPhoto.src} alt={zoomPhoto.title} className="max-h-[70vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

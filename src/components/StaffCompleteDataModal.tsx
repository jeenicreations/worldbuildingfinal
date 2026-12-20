import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  Film,
  IndianRupee,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AttendanceRecord,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  OldEmployeeRecord,
  SalaryPayout,
  StaffProfile,
} from '../types';
import {
  MONTHS_2026,
  calculateAgeFromDOB,
  formatReadableDate,
  formatStatementDate,
  getMonthMetaFromIso,
  getTodayIST2026,
} from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import {
  formatAadhaar,
  formatEmployeeDisplayName,
  formatINR,
  getAttendanceDaySummary,
  getInitials,
  isAttendanceRecordPresent,
  isEditorStaff,
} from '../utils/format';
import { getStaffRoleDisplayBadge } from '../views/StaffWorkingDataView';
import { playTapSound } from '../utils/sound';

interface StaffCompleteDataModalProps {
  staff: StaffProfile | null;
  archiveRecord?: OldEmployeeRecord | null;
  earningsEmployees: EarningsEmployee[];
  editors: EditorProfile[];
  dailyEarnings: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  dailyVideos: Record<string, Record<string, number>>;
  dailyVideoDetails: Record<string, Record<string, EditorDailyVideoDetail>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  salaryPayouts: SalaryPayout[];
  selectedDate?: string;
  onClose: () => void;
  onEditHr?: (staff: StaffProfile) => void;
  onOpenStatement?: (staff: StaffProfile) => void;
}

export const StaffCompleteDataModal: React.FC<StaffCompleteDataModalProps> = ({
  staff,
  archiveRecord,
  earningsEmployees,
  editors,
  dailyEarnings,
  dailyIncentives,
  dailyVideos,
  dailyVideoDetails,
  dailyAttendance,
  salaryPayouts,
  selectedDate,
  onClose,
  onEditHr,
  onOpenStatement,
}) => {
  const todayIst = selectedDate || getTodayIST2026();
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    getMonthMetaFromIso(todayIst).key
  );
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; title: string } | null>(null);

  const staffId = staff?.id ?? archiveRecord?.staffId ?? null;
  const fullName = staff?.fullName || archiveRecord?.fullName || '';
  const nickname = staff?.nickname || archiveRecord?.nickname || '';
  const colorHex = staff?.colorHex || archiveRecord?.colorHex || '#0D0D0D';
  const isEditorRole = staff ? isEditorStaff(staff) : archiveRecord?.source === 'editors';
  const roleLabel = isEditorRole
    ? staff?.jobRole?.trim() || 'EDITOR'
    : staff?.jobRole?.trim() || 'TELECALLER';

  const linkedEarningsIds = useMemo(() => {
    const ids = new Set<string>();
    if (staffId !== null) {
      for (const e of earningsEmployees) {
        if (e.staffId === staffId) ids.add(e.id);
      }
    }
    if (archiveRecord && archiveRecord.source === 'earnings') {
      ids.add(archiveRecord.employeeId);
    }
    return Array.from(ids);
  }, [earningsEmployees, staffId, archiveRecord]);

  const linkedEditorIds = useMemo(() => {
    const ids = new Set<string>();
    if (staffId !== null) {
      for (const ed of editors) {
        if (ed.staffId === staffId) ids.add(ed.id);
      }
      ids.add(`ed_staff_${staffId}`);
    }
    if (archiveRecord && archiveRecord.source === 'editors') {
      ids.add(archiveRecord.employeeId);
    }
    return Array.from(ids);
  }, [editors, staffId, archiveRecord]);

  const mergedEarningsMap = useMemo(() => {
    const out: Record<string, number> = {};
    for (const eid of linkedEarningsIds) {
      for (const [dt, val] of Object.entries(dailyEarnings[eid] || {})) {
        out[dt] = (out[dt] || 0) + (Number(val) || 0);
      }
    }
    return out;
  }, [linkedEarningsIds, dailyEarnings]);

  const mergedIncentivesMap = useMemo(() => {
    const out: Record<string, number> = {};
    for (const eid of linkedEarningsIds) {
      for (const [dt, val] of Object.entries(dailyIncentives[eid] || {})) {
        out[dt] = (out[dt] || 0) + (Number(val) || 0);
      }
    }
    return out;
  }, [linkedEarningsIds, dailyIncentives]);

  const mergedVideoTotalsMap = useMemo(() => {
    const out: Record<string, number> = {};
    for (const edId of linkedEditorIds) {
      for (const [dt, val] of Object.entries(dailyVideos[edId] || {})) {
        out[dt] = (out[dt] || 0) + (Number(val) || 0);
      }
    }
    return out;
  }, [linkedEditorIds, dailyVideos]);

  const mergedVideoDetailsMap = useMemo(() => {
    const out: Record<string, EditorDailyVideoDetail> = {};
    for (const edId of linkedEditorIds) {
      for (const [dt, det] of Object.entries(dailyVideoDetails[edId] || {})) {
        const prev = out[dt];
        if (!prev) {
          out[dt] = { ...det };
        } else {
          out[dt] = {
            visual: prev.visual + (det.visual || 0),
            strong: prev.strong + (det.strong || 0),
            modelVisual: prev.modelVisual + (det.modelVisual || 0),
            total: prev.total + (det.total || 0),
            specialType: det.specialType || prev.specialType,
            specialNote: det.specialNote || prev.specialNote,
            updatedAt: Math.max(prev.updatedAt || 0, det.updatedAt || 0),
          };
        }
      }
    }
    return out;
  }, [linkedEditorIds, dailyVideoDetails]);

  const attendanceMap = useMemo(
    () => (staffId !== null ? dailyAttendance[String(staffId)] || {} : {}),
    [dailyAttendance, staffId]
  );

  const staffPayouts = useMemo(
    () =>
      salaryPayouts
        .filter((p) => linkedEarningsIds.includes(p.employeeId))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [salaryPayouts, linkedEarningsIds]
  );

  if (!staff && !archiveRecord) return null;

  const selectedMonthMeta =
    MONTHS_2026.find((m) => m.key === selectedMonthKey) || getMonthMetaFromIso(todayIst);

  const todayEarning = mergedEarningsMap[todayIst] || 0;
  const todayIncentive = mergedIncentivesMap[todayIst] || 0;

  const monthEarning = Object.entries(mergedEarningsMap)
    .filter(([dt]) => dt.startsWith(selectedMonthKey))
    .reduce((s, [, v]) => s + v, 0);
  const monthIncentive = Object.entries(mergedIncentivesMap)
    .filter(([dt]) => dt.startsWith(selectedMonthKey))
    .reduce((s, [, v]) => s + v, 0);
  const monthPayouts = staffPayouts
    .filter((p) => p.date.startsWith(selectedMonthKey))
    .reduce((s, p) => s + p.amount, 0);

  const totalEarnings2026 = Object.values(mergedEarningsMap).reduce((a, b) => a + b, 0);
  const totalIncentives2026 = Object.values(mergedIncentivesMap).reduce((a, b) => a + b, 0);
  const totalSalaryTaken2026 = staffPayouts.reduce((a, p) => a + p.amount, 0);
  const remaining2026 = totalEarnings2026 + totalIncentives2026 - totalSalaryTaken2026;

  // Video breakdowns
  const todayVideoDetail = mergedVideoDetailsMap[todayIst];
  const todayVideosCount =
    todayVideoDetail?.total || mergedVideoTotalsMap[todayIst] || 0;

  let monthVisual = 0;
  let monthStrong = 0;
  let monthModelVisual = 0;
  let monthTotalVideos = 0;
  const monthVideoDates = new Set([
    ...Object.keys(mergedVideoTotalsMap).filter((d) => d.startsWith(selectedMonthKey)),
    ...Object.keys(mergedVideoDetailsMap).filter((d) => d.startsWith(selectedMonthKey)),
  ]);
  for (const dt of monthVideoDates) {
    const det = mergedVideoDetailsMap[dt];
    if (det) {
      monthVisual += det.visual || 0;
      monthStrong += det.strong || 0;
      monthModelVisual += det.modelVisual || 0;
      monthTotalVideos += det.total || mergedVideoTotalsMap[dt] || 0;
    } else {
      monthTotalVideos += mergedVideoTotalsMap[dt] || 0;
    }
  }
  const totalVideos2026 = Object.values(mergedVideoTotalsMap).reduce((a, b) => a + b, 0);

  const attendanceEntries = Object.entries(attendanceMap).sort(([a], [b]) => b.localeCompare(a));
  const monthPresentCount = attendanceEntries.filter(
    ([dt, rec]) => dt.startsWith(selectedMonthKey) && isAttendanceRecordPresent(rec)
  ).length;
  const totalPresent2026 = attendanceEntries.filter(([, rec]) =>
    isAttendanceRecordPresent(rec)
  ).length;

  const cleanPhone = (staff?.phone || '').replace(/\D/g, '').slice(-10);
  const age = staff ? calculateAgeFromDOB(staff.dob) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[92vh] border border-gray-200 shadow-2xl flex flex-col overflow-hidden text-[#0D0D0D]">
        {/* Top Sticky Modal Bar with ← Back + Role Tag */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-gray-300 bg-white hover:bg-gray-100 text-xs font-extrabold text-[#0D0D0D] cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            {staff?.facePhoto ? (
              <img
                src={staff.facePhoto}
                alt={fullName}
                className="h-9 w-9 rounded-xl object-cover border border-gray-300 shrink-0"
              />
            ) : (
              <div
                className="h-9 w-9 rounded-xl flex items-center justify-center text-xs font-extrabold border border-gray-300 shrink-0"
                style={{ backgroundColor: hexToSoftBg(colorHex, 0.2) }}
              >
                {getInitials(fullName, nickname)}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {staffId !== null && (
                  <span className="px-2 py-0.5 rounded-full bg-[#0D0D0D] text-white text-[11px] font-extrabold tabular-nums">
                    ID #{staffId}
                  </span>
                )}
                <h2 className="font-display text-sm sm:text-base font-extrabold truncate">
                  {formatEmployeeDisplayName(fullName, nickname)}
                </h2>
                {(() => {
                  const badge = staff
                    ? getStaffRoleDisplayBadge(staff)
                    : {
                        label: roleLabel,
                        className: isEditorRole
                          ? 'bg-[#DC2626] text-white border-[#DC2626]'
                          : 'bg-[#16A34A] text-white border-[#16A34A]',
                      };
                  return (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  );
                })()}
                {(staff?.status === 'resigned' || archiveRecord) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                    Old / Resigned
                  </span>
                )}
              </div>
              <div className="text-[11px] text-neutral-500 font-semibold">
                Owner Direct Inspection • No Biometric Lock • All Roles Unified View
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {staff && onOpenStatement && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onOpenStatement(staff);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-[#0D0D0D] cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Statement</span>
              </button>
            )}
            {staff && onEditHr && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onEditHr(staff);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Edit Profile</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Staff Data Modal"
              className="p-1.5 rounded-xl text-neutral-500 hover:bg-gray-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-[#F8F9FA]">
          {/* Month Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-gray-200 px-4 py-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-600">
              Viewing Month Breakdown ({selectedMonthMeta.fullName} 2026) &bull; Today: {formatReadableDate(todayIst)}
            </div>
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

          {/* 1. Daily & Monthly Payments + Incentives Summary */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-3">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <IndianRupee className="h-4 w-4 text-emerald-700" />
              Entered Payments, Incentives &amp; Salary Balance
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-[#F8F9FA] border border-gray-200">
                <div className="text-[10px] font-bold uppercase text-neutral-500">Today Earning</div>
                <div className="font-display text-lg font-extrabold tabular-nums mt-0.5">
                  {formatINR(todayEarning)}
                </div>
                <div className="text-[11px] font-semibold text-sky-700 tabular-nums">
                  Incentive: {formatINR(todayIncentive)}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase text-emerald-800">
                  {selectedMonthMeta.shortName} Month Earnings
                </div>
                <div className="font-display text-lg font-extrabold text-emerald-950 tabular-nums mt-0.5">
                  {formatINR(monthEarning)}
                </div>
                <div className="text-[11px] font-semibold text-emerald-800 tabular-nums">
                  Incentive: {formatINR(monthIncentive)}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200">
                <div className="text-[10px] font-bold uppercase text-sky-800">2026 Total Earned</div>
                <div className="font-display text-lg font-extrabold text-sky-950 tabular-nums mt-0.5">
                  {formatINR(totalEarnings2026 + totalIncentives2026)}
                </div>
                <div className="text-[11px] font-semibold text-sky-800 tabular-nums">
                  Pay {formatINR(totalEarnings2026)} + Inc {formatINR(totalIncentives2026)}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                <div className="text-[10px] font-bold uppercase text-amber-900">Balance Due</div>
                <div className="font-display text-lg font-extrabold text-amber-950 tabular-nums mt-0.5">
                  {formatINR(remaining2026)}
                </div>
                <div className="text-[11px] font-semibold text-rose-800 tabular-nums">
                  Taken ({selectedMonthMeta.shortName}: {formatINR(monthPayouts)} / Total: {formatINR(totalSalaryTaken2026)})
                </div>
              </div>
            </div>
          </div>

          {/* 2. Editors Video Breakdown (Visual / Strong / Model + Visual) */}
          {(isEditorRole || totalVideos2026 > 0 || monthTotalVideos > 0) && (
            <div className="bg-white rounded-2xl border border-blue-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-blue-700" />
                  Editors Video Log ({selectedMonthMeta.fullName} &amp; Today)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-50 text-blue-800 border border-blue-200 tabular-nums">
                  Today: {todayVideosCount} &bull; {selectedMonthMeta.shortName}: {monthTotalVideos} &bull; 2026 Total: {totalVideos2026}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-violet-50 border border-violet-200">
                  <div className="text-[10px] font-bold uppercase text-violet-800">Visual Videos</div>
                  <div className="font-display text-xl font-extrabold text-violet-950 tabular-nums mt-0.5">
                    {monthVisual}
                  </div>
                  <div className="text-[11px] text-violet-700 font-semibold tabular-nums">
                    Today: {todayVideoDetail?.visual || 0}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] font-bold uppercase text-sky-800">Strong Videos</div>
                  <div className="font-display text-xl font-extrabold text-sky-950 tabular-nums mt-0.5">
                    {monthStrong}
                  </div>
                  <div className="text-[11px] text-sky-700 font-semibold tabular-nums">
                    Today: {todayVideoDetail?.strong || 0}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">Model + Visual</div>
                  <div className="font-display text-xl font-extrabold text-emerald-950 tabular-nums mt-0.5">
                    {monthModelVisual}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                    Today: {todayVideoDetail?.modelVisual || 0}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F8F9FA] border border-gray-200">
                  <div className="text-[10px] font-bold uppercase text-neutral-600">Special / Shortfall Note</div>
                  <div className="text-xs font-bold text-[#0D0D0D] mt-1">
                    {todayVideoDetail?.specialType || 'Standard / On Target'}
                  </div>
                  {todayVideoDetail?.specialNote && (
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      {todayVideoDetail.specialNote}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. Attendance Logs */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <CalendarCheck className="h-4 w-4 text-emerald-700" />
                Attendance Logs ({selectedMonthMeta.shortName}: {monthPresentCount} Present &bull; 2026 Total: {totalPresent2026} Present)
              </h3>
            </div>

            {attendanceEntries.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center bg-[#F8F9FA] rounded-xl border border-gray-200">
                No camera attendance records logged yet for this staff member in 2026.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-gray-200 max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-gray-100 border-b border-gray-200 text-[10px] uppercase tracking-wider text-neutral-700">
                    <tr>
                      <th className="py-2 px-3 font-bold">Date</th>
                      <th className="py-2 px-3 font-bold">Status</th>
                      <th className="py-2 px-3 font-bold">Check-In</th>
                      <th className="py-2 px-3 font-bold">Check-Out</th>
                      <th className="py-2 px-3 font-bold">Hours</th>
                      <th className="py-2 px-3 font-bold">Proof Photos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {attendanceEntries.slice(0, 45).map(([isoDate, rec]) => {
                      const summary = getAttendanceDaySummary(rec);
                      return (
                        <tr key={isoDate} className="hover:bg-gray-50">
                          <td className="py-2 px-3 font-semibold whitespace-nowrap tabular-nums">
                            {formatStatementDate(isoDate)}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                summary.code === 'P'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {summary.label}
                            </span>
                          </td>
                          <td className="py-2 px-3 tabular-nums">{rec.checkInTime || '—'}</td>
                          <td className="py-2 px-3 tabular-nums">{rec.checkOutTime || '—'}</td>
                          <td className="py-2 px-3 tabular-nums font-semibold">
                            {rec.totalDuration || '—'}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5">
                              {rec.checkInPhoto && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomPhoto({
                                      src: rec.checkInPhoto!,
                                      title: `Check-In • ${formatStatementDate(isoDate)} (${rec.checkInTime || ''})`,
                                    })
                                  }
                                  className="relative group cursor-pointer"
                                >
                                  <img
                                    src={rec.checkInPhoto}
                                    alt="In"
                                    className="h-8 w-8 rounded-lg object-cover border border-emerald-300"
                                  />
                                </button>
                              )}
                              {rec.checkOutPhoto && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomPhoto({
                                      src: rec.checkOutPhoto!,
                                      title: `Check-Out • ${formatStatementDate(isoDate)} (${rec.checkOutTime || ''})`,
                                    })
                                  }
                                  className="relative group cursor-pointer"
                                >
                                  <img
                                    src={rec.checkOutPhoto}
                                    alt="Out"
                                    className="h-8 w-8 rounded-lg object-cover border border-sky-300"
                                  />
                                </button>
                              )}
                              {!rec.checkInPhoto && !rec.checkOutPhoto && (
                                <span className="text-neutral-400">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4. Complete HR Profile & Contact Quick Actions */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <User className="h-4 w-4 text-violet-700" />
                Complete Staff Profile &amp; Identity Records
              </h3>
              {cleanPhone && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={`tel:+91${cleanPhone}`}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Phone className="h-3 w-3" /> Call
                  </a>
                  <a
                    href={`sms:+91${cleanPhone}`}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700"
                  >
                    <MessageSquare className="h-3 w-3" /> SMS
                  </a>
                  <a
                    href={`https://wa.me/91${cleanPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3 w-3" /> WhatsApp
                  </a>
                </div>
              )}
            </div>

            {staff ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500 flex items-center gap-1">
                      <Phone className="h-3 w-3" /> Phone &amp; Email
                    </div>
                    <div className="font-bold mt-1 tabular-nums">{staff.phone || 'Not Set'}</div>
                    <div className="text-neutral-600 truncate flex items-center gap-1 mt-0.5">
                      <Mail className="h-3 w-3 shrink-0" />
                      {staff.email || 'Not Set'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500 flex items-center gap-1">
                      <Smartphone className="h-3 w-3" /> Device &amp; Role
                    </div>
                    <div className="font-bold mt-1">
                      {[staff.mobileDeviceBrand, staff.mobileDeviceModel].filter(Boolean).join(' ') || 'Not Set'}
                    </div>
                    <div className="text-neutral-600 flex items-center gap-1 mt-0.5">
                      <Briefcase className="h-3 w-3 shrink-0" />
                      {roleLabel} &bull; Joined {formatReadableDate(staff.joiningDate)}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500 flex items-center gap-1">
                      <CreditCard className="h-3 w-3" /> Aadhaar &amp; UPI
                    </div>
                    <div className="font-bold mt-1 tabular-nums">
                      {formatAadhaar(staff.aadhaar) || 'Not Set'}
                    </div>
                    <div className="text-neutral-600 truncate mt-0.5">
                      UPI: {staff.upiId || 'Not Set'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500 flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3" /> Caste / Sub-Caste
                    </div>
                    <div className="font-bold mt-1">
                      {staff.caste || 'Not Set'} {staff.subCaste ? `• ${staff.subCaste}` : ''}
                    </div>
                    <div className="text-neutral-600 mt-0.5">
                      DOB: {formatReadableDate(staff.dob)}
                      {age !== null ? ` (${age} yrs)` : ''}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500">
                      Guardian ({staff.guardianRelation || 'Father'})
                    </div>
                    <div className="font-bold mt-1">{staff.guardianName || 'Not Set'}</div>
                    <div className="text-neutral-600 tabular-nums mt-0.5">
                      {staff.fatherPhone || 'Not Set'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200">
                    <div className="text-[10px] font-bold uppercase text-neutral-500 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Address &amp; Education
                    </div>
                    <div className="font-bold mt-1">{staff.villageCity || 'Not Set'}</div>
                    <div className="text-neutral-600 mt-0.5">
                      {[staff.degreeStatus, staff.courseSpecialization, staff.bloodGroup, staff.maritalStatus]
                        .filter(Boolean)
                        .join(' • ') || '—'}
                    </div>
                  </div>
                </div>

                {(staff.aadhaarFrontPhoto || staff.aadhaarBackPhoto) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {staff.aadhaarFrontPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomPhoto({ src: staff.aadhaarFrontPhoto!, title: 'Aadhaar Front' })
                        }
                        className="p-2.5 rounded-xl bg-[#F8F9FA] border border-gray-200 text-left hover:border-gray-300 cursor-pointer"
                      >
                        <div className="text-[10px] font-bold uppercase text-neutral-500 mb-1.5 flex items-center justify-between">
                          <span>Aadhaar Front</span>
                          <ZoomIn className="h-3.5 w-3.5" />
                        </div>
                        <img
                          src={staff.aadhaarFrontPhoto}
                          alt="Aadhaar Front"
                          className="h-28 w-full object-contain rounded-lg bg-white"
                        />
                      </button>
                    )}
                    {staff.aadhaarBackPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomPhoto({ src: staff.aadhaarBackPhoto!, title: 'Aadhaar Back' })
                        }
                        className="p-2.5 rounded-xl bg-[#F8F9FA] border border-gray-200 text-left hover:border-gray-300 cursor-pointer"
                      >
                        <div className="text-[10px] font-bold uppercase text-neutral-500 mb-1.5 flex items-center justify-between">
                          <span>Aadhaar Back</span>
                          <ZoomIn className="h-3.5 w-3.5" />
                        </div>
                        <img
                          src={staff.aadhaarBackPhoto}
                          alt="Aadhaar Back"
                          className="h-28 w-full object-contain rounded-lg bg-white"
                        />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-neutral-600">
                Archived employee record ({archiveRecord?.resignedDate ? `Resigned ${formatReadableDate(archiveRecord.resignedDate)}` : 'Old Archive'}).
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Photo Zoom Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden border border-gray-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <span className="font-bold text-xs sm:text-sm text-[#0D0D0D]">{zoomPhoto.title}</span>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 bg-black flex items-center justify-center">
              <img src={zoomPhoto.src} alt={zoomPhoto.title} className="max-h-[70vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

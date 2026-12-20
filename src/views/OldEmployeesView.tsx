import React, { useMemo, useState } from 'react';
import { Archive, CalendarDays, Play, Trash2, UserMinus } from 'lucide-react';
import { EmployeeBadge } from '../components/EmployeeBadge';
import {
  AttendanceRecord,
  EarningsEmployee,
  EditorProfile,
  OldEmployeeRecord,
  SalaryPayout,
  StaffProfile,
} from '../types';
import { MONTHS_2026, formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';
import { playSuccessChime } from '../utils/sound';

interface OldEmployeesViewProps {
  oldEmployees: OldEmployeeRecord[];
  staffProfiles: StaffProfile[];
  earningsRoster: EarningsEmployee[];
  editorsRoster: EditorProfile[];
  staffById: Map<number, StaffProfile>;
  dailyEarnings: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  dailyVideos: Record<string, Record<string, number>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  salaryPayouts: SalaryPayout[];
  onMoveStaffToOld: (staffId: number, resignedDate: string) => void;
  onMoveEarningsEmpToOld: (employeeId: string, resignedDate: string) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onOpenStatementForArchive: (record: OldEmployeeRecord) => void;
  onStartStaffData?: (staffId: number | null, archiveRecord?: OldEmployeeRecord) => void;
  onDeleteArchiveRecord?: (record: OldEmployeeRecord) => void;
}

export const OldEmployeesView: React.FC<OldEmployeesViewProps> = ({
  oldEmployees,
  staffProfiles,
  earningsRoster,
  editorsRoster,
  staffById,
  dailyEarnings,
  dailyIncentives,
  dailyVideos,
  dailyAttendance,
  salaryPayouts,
  onMoveStaffToOld,
  onMoveEarningsEmpToOld,
  onOpenStaffProfile,
  onOpenStatementForArchive,
  onStartStaffData,
  onDeleteArchiveRecord,
}) => {
  const [transferMode, setTransferMode] = useState<'id' | 'unlinked'>('id');
  const [staffIdInput, setStaffIdInput] = useState('');
  const [selectedUnlinkedEmpId, setSelectedUnlinkedEmpId] = useState('');
  const [transferSuccess, setTransferSuccess] = useState('');

  const activeStaff = useMemo(
    () => staffProfiles.filter((s) => s.status === 'active').sort((a, b) => a.id - b.id),
    [staffProfiles]
  );

  const activeUnlinkedEarnings = useMemo(
    () => earningsRoster.filter((e) => e.status === 'active' && e.staffId === null),
    [earningsRoster]
  );

  const parsedStaffId = staffIdInput.trim() ? Number(staffIdInput.trim()) : null;
  const matchedActiveStaff = useMemo(() => {
    if (parsedStaffId === null || !Number.isInteger(parsedStaffId)) return null;
    const found = staffById.get(parsedStaffId);
    return found && found.status === 'active' ? found : null;
  }, [parsedStaffId, staffById]);

  const previewTotals = useMemo(() => {
    if (transferMode === 'id' && matchedActiveStaff) {
      const sid = matchedActiveStaff.id;
      const linkedE = earningsRoster.filter((e) => e.staffId === sid);
      let earn = 0;
      let inc = 0;
      let taken = 0;
      for (const e of linkedE) {
        earn += Object.values(dailyEarnings[e.id] || {}).reduce((a, b) => a + b, 0);
        inc += Object.values(dailyIncentives[e.id] || {}).reduce((a, b) => a + b, 0);
        taken += salaryPayouts
          .filter((p) => p.employeeId === e.id)
          .reduce((a, p) => a + p.amount, 0);
      }
      const linkedEds = editorsRoster.filter((ed) => ed.staffId === sid);
      let videos = 0;
      for (const ed of linkedEds) {
        videos += Object.values(dailyVideos[ed.id] || {}).reduce((a, b) => a + b, 0);
      }
      const presentDays = Object.values(dailyAttendance[String(sid)] || {}).filter(
        (r) => r.status === 'Present'
      ).length;
      return { earn, inc, taken, remaining: earn + inc - taken, videos, presentDays };
    }

    if (transferMode === 'unlinked' && selectedUnlinkedEmpId) {
      const earn = Object.values(dailyEarnings[selectedUnlinkedEmpId] || {}).reduce(
        (a, b) => a + b,
        0
      );
      const inc = Object.values(dailyIncentives[selectedUnlinkedEmpId] || {}).reduce(
        (a, b) => a + b,
        0
      );
      const taken = salaryPayouts
        .filter((p) => p.employeeId === selectedUnlinkedEmpId)
        .reduce((a, p) => a + p.amount, 0);
      return { earn, inc, taken, remaining: earn + inc - taken, videos: 0, presentDays: 0 };
    }
    return null;
  }, [
    transferMode,
    matchedActiveStaff,
    selectedUnlinkedEmpId,
    earningsRoster,
    editorsRoster,
    dailyEarnings,
    dailyIncentives,
    dailyVideos,
    dailyAttendance,
    salaryPayouts,
  ]);

  const handleConfirmTransfer = () => {
    const todayIso = getTodayIST2026();
    if (transferMode === 'id' && matchedActiveStaff) {
      onMoveStaffToOld(matchedActiveStaff.id, todayIso);
      playSuccessChime();
      setTransferSuccess(
        `Moved ID #${matchedActiveStaff.id} (${formatEmployeeDisplayName(
          matchedActiveStaff.fullName,
          matchedActiveStaff.nickname
        )}) to Old Employees (${formatReadableDate(todayIso)}).`
      );
      setStaffIdInput('');
    } else if (transferMode === 'unlinked' && selectedUnlinkedEmpId) {
      const emp = earningsRoster.find((e) => e.id === selectedUnlinkedEmpId);
      onMoveEarningsEmpToOld(selectedUnlinkedEmpId, todayIso);
      playSuccessChime();
      setTransferSuccess(
        `Moved ${
          emp ? formatEmployeeDisplayName(emp.fullName, emp.nickname) : 'employee'
        } to Old Employees (${formatReadableDate(todayIso)}).`
      );
      setSelectedUnlinkedEmpId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-accent-teal rounded-2xl p-5 flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-teal-100 border border-teal-200 text-teal-800 flex items-center justify-center shrink-0">
          <Archive className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-teal-950">
            OLD EMPLOYEES ARCHIVE (2026)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Month-locked archive: Resigned employees keep all historical totals intact in their
            resignation month and prior months, and automatically clear from active rosters starting the
            month after resignation.
          </p>
        </div>
      </div>

      {/* Streamlined "+ Move Active Staff to Old Employees" Transfer Panel */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center">
              <UserMinus className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                + Move Active Staff to Old Employees
              </h3>
              <p className="text-xs text-slate-600">
                Enter or pick an active Staff ID (1, 2, 3…) to preview their 2026 totals and transfer them
                instantly.
              </p>
            </div>
          </div>

          {activeUnlinkedEarnings.length > 0 && (
            <div className="flex items-center gap-1 glass-subcard p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTransferMode('id')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  transferMode === 'id'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700'
                }`}
              >
                By Staff ID
              </button>
              <button
                type="button"
                onClick={() => setTransferMode('unlinked')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  transferMode === 'unlinked'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700'
                }`}
              >
                Unlinked Roster ({activeUnlinkedEarnings.length})
              </button>
            </div>
          )}
        </div>

        {transferSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            {transferSuccess}
          </div>
        )}

        {transferMode === 'id' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Enter Active Staff ID Number
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={staffIdInput}
                onChange={(e) => {
                  setStaffIdInput(e.target.value.replace(/\D/g, ''));
                  setTransferSuccess('');
                }}
                placeholder="e.g., 1"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Or Pick Active Staff
              </label>
              <select
                value={matchedActiveStaff ? String(matchedActiveStaff.id) : ''}
                onChange={(e) => {
                  setStaffIdInput(e.target.value);
                  setTransferSuccess('');
                }}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
              >
                <option value="">Select active staff member...</option>
                {activeStaff.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    ID #{sp.id} — {formatEmployeeDisplayName(sp.fullName, sp.nickname)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Unlinked Active Employee
            </label>
            <select
              value={selectedUnlinkedEmpId}
              onChange={(e) => {
                setSelectedUnlinkedEmpId(e.target.value);
                setTransferSuccess('');
              }}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            >
              <option value="">Choose employee...</option>
              {activeUnlinkedEarnings.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {formatEmployeeDisplayName(emp.fullName, emp.nickname)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Instant Preview Card */}
        {previewTotals && (matchedActiveStaff || selectedUnlinkedEmpId) && (
          <div className="p-4 rounded-2xl glass-accent-teal space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {matchedActiveStaff ? (
                <EmployeeBadge
                  fullName={matchedActiveStaff.fullName}
                  nickname={matchedActiveStaff.nickname}
                  colorHex={matchedActiveStaff.colorHex}
                  staffProfile={matchedActiveStaff}
                  phone={matchedActiveStaff.phone}
                  size="sm"
                />
              ) : (
                (() => {
                  const emp = earningsRoster.find((e) => e.id === selectedUnlinkedEmpId);
                  return emp ? (
                    <EmployeeBadge
                      fullName={emp.fullName}
                      nickname={emp.nickname}
                      colorHex={emp.colorHex}
                      size="sm"
                    />
                  ) : null;
                })()
              )}

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {matchedActiveStaff && onStartStaffData && (
                  <button
                    type="button"
                    onClick={() => onStartStaffData(matchedActiveStaff.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start
                  </button>
                )}

                <button
                  type="button"
                  data-sound="custom"
                  onClick={handleConfirmTransfer}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 cursor-pointer shrink-0"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  Confirm Move to Old
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Earnings</div>
                <div className="font-bold text-[#0F172A] tabular-nums">
                  {formatINR(previewTotals.earn)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <div className="text-[10px] font-semibold text-sky-700 uppercase">Incentives</div>
                <div className="font-bold text-sky-800 tabular-nums">
                  {formatINR(previewTotals.inc)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <div className="text-[10px] font-semibold text-emerald-700 uppercase">Balance Due</div>
                <div className="font-bold text-emerald-800 tabular-nums">
                  {formatINR(previewTotals.remaining)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <div className="text-[10px] font-semibold text-sky-700 uppercase">Videos</div>
                <div className="font-bold text-sky-800 tabular-nums">{previewTotals.videos}</div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <div className="text-[10px] font-semibold text-amber-700 uppercase">Present Days</div>
                <div className="font-bold text-amber-800 tabular-nums">
                  {previewTotals.presentDays}
                </div>
              </div>
            </div>
          </div>
        )}

        {transferMode === 'id' && staffIdInput.trim() && !matchedActiveStaff && (
          <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            No active staff member found with ID #{staffIdInput.trim()}.
          </div>
        )}
      </div>

      {/* Archived Cards */}
      {oldEmployees.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="text-[#0F172A] font-semibold">No resigned employees in the archive.</p>
          <p className="text-sm text-slate-600 mt-1">
            Use the &ldquo;+ Move Active Staff to Old Employees&rdquo; panel above or the
            &ldquo;Resign&rdquo; button on any employee when they leave.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {oldEmployees.map((rec) => {
            const linked = rec.staffId !== null ? staffById.get(rec.staffId) || null : null;
            const monthIdx = Number(rec.resignedMonth.slice(5, 7)) - 1;
            const monthLabel = MONTHS_2026[monthIdx]?.fullName || rec.resignedMonth;

            const isEarnings = rec.source === 'earnings';
            const liveEarnings = isEarnings
              ? Object.values(dailyEarnings[rec.employeeId] || {}).reduce((a, b) => a + b, 0)
              : rec.finalTotals.earnings2026;
            const liveIncentives = isEarnings
              ? Object.values(dailyIncentives[rec.employeeId] || {}).reduce((a, b) => a + b, 0)
              : rec.finalTotals.incentives2026;
            const liveCombined = liveEarnings + liveIncentives;
            const liveTaken = isEarnings
              ? salaryPayouts
                  .filter((p) => p.employeeId === rec.employeeId)
                  .reduce((a, p) => a + p.amount, 0)
              : rec.finalTotals.salaryTaken2026;
            const liveRemaining = liveCombined - liveTaken;

            const liveVideos =
              rec.source === 'editors'
                ? Object.values(dailyVideos[rec.employeeId] || {}).reduce((a, b) => a + b, 0)
                : rec.finalTotals.videos2026 || 0;

            return (
              <div key={rec.archiveId} className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <EmployeeBadge
                    fullName={rec.fullName}
                    nickname={rec.nickname}
                    colorHex={linked?.colorHex || rec.colorHex}
                    staffProfile={linked}
                    staffId={rec.staffId}
                    onOpenStaffProfile={onOpenStaffProfile}
                    extraTag={
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-teal-50 text-teal-800 border border-teal-200">
                        {rec.source}
                      </span>
                    }
                  />
                </div>

                <div className="p-3 rounded-xl glass-subcard text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-600">Resigned Date:</span>{' '}
                    <span className="font-bold text-[#0F172A]">
                      {formatReadableDate(rec.resignedDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-600">Locked Through:</span>{' '}
                    <span className="font-bold text-emerald-800">{monthLabel} 2026</span>
                  </div>
                </div>

                {rec.source === 'earnings' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="p-2.5 rounded-xl glass-subcard">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Earnings</div>
                      <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                        {formatINR(liveEarnings)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl glass-accent-cyan">
                      <div className="text-[10px] font-semibold text-sky-800 uppercase">Incentives</div>
                      <div className="text-sm font-bold text-sky-900 tabular-nums">
                        {formatINR(liveIncentives)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl glass-accent-magenta">
                      <div className="text-[10px] font-semibold text-rose-800 uppercase">Taken</div>
                      <div className="text-sm font-bold text-rose-900 tabular-nums">
                        {formatINR(liveTaken)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl glass-accent-emerald">
                      <div className="text-[10px] font-semibold text-emerald-800 uppercase">Balance</div>
                      <div className="text-sm font-extrabold text-emerald-900 tabular-nums">
                        {formatINR(liveRemaining)}
                      </div>
                    </div>
                  </div>
                )}

                {rec.source === 'editors' && (
                  <div className="p-3 rounded-xl glass-accent-sky text-center">
                    <div className="text-[10px] font-semibold text-sky-800 uppercase">
                      2026 Total Videos Edited
                    </div>
                    <div className="font-display text-lg font-extrabold text-sky-950 tabular-nums">
                      {liveVideos}
                    </div>
                  </div>
                )}

                {rec.source === 'attendance' && rec.finalTotals.attendanceCounts && (
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2.5 rounded-xl glass-accent-emerald">
                      <div className="text-[10px] font-semibold text-emerald-800 uppercase">Present</div>
                      <div className="text-sm font-bold text-emerald-900 tabular-nums">
                        {rec.finalTotals.attendanceCounts.present}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl glass-accent-magenta">
                      <div className="text-[10px] font-semibold text-rose-800 uppercase">Absent</div>
                      <div className="text-sm font-bold text-rose-900 tabular-nums">
                        {rec.finalTotals.attendanceCounts.absent}
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                  {onStartStaffData && (
                    <button
                      type="button"
                      onClick={() => onStartStaffData(rec.staffId, rec)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Start
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenStatementForArchive(rec)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    View 2026 Date Statement
                  </button>
                  {onDeleteArchiveRecord && (
                    <button
                      type="button"
                      onClick={() => onDeleteArchiveRecord(rec)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

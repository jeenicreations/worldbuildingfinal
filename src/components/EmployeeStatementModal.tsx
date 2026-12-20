import React, { useMemo } from 'react';
import { ArrowLeft, CalendarDays, X } from 'lucide-react';
import { playTapSound } from '../utils/sound';
import {
  AttendanceRecord,
  EarningsEmployee,
  EditorProfile,
  SalaryPayout,
  StaffProfile,
} from '../types';
import { formatStatementDate } from '../utils/calendar2026';
import { formatINR } from '../utils/format';
import { EmployeeBadge } from './EmployeeBadge';

interface StatementRow {
  isoDate: string;
  earning: number;
  incentive: number;
  videosDone: number;
  salaryTaken: number;
  payoutNotes: string[];
  attendance?: AttendanceRecord;
}

interface EmployeeStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee?: EarningsEmployee | null;
  editor?: EditorProfile | null;
  staffProfile?: StaffProfile | null;
  dailyEarningsMap: Record<string, number>;
  dailyIncentivesMap: Record<string, number>;
  dailyVideosMap?: Record<string, number>;
  dailyAttendanceMap: Record<string, AttendanceRecord>;
  payouts: SalaryPayout[];
  onOpenStaffProfile?: (staffId: number) => void;
}

export const EmployeeStatementModal: React.FC<EmployeeStatementModalProps> = ({
  isOpen,
  onClose,
  employee,
  editor,
  staffProfile,
  dailyEarningsMap,
  dailyIncentivesMap,
  dailyVideosMap = {},
  dailyAttendanceMap,
  payouts,
  onOpenStaffProfile,
}) => {
  const rows = useMemo<StatementRow[]>(() => {
    const dates = new Set<string>([
      ...Object.keys(dailyEarningsMap),
      ...Object.keys(dailyIncentivesMap),
      ...Object.keys(dailyVideosMap),
      ...Object.keys(dailyAttendanceMap),
      ...payouts.map((p) => p.date),
    ]);

    const sortedDates = Array.from(dates).sort((a, b) => b.localeCompare(a));

    return sortedDates
      .map((isoDate) => {
        const earning = dailyEarningsMap[isoDate] || 0;
        const incentive = dailyIncentivesMap[isoDate] || 0;
        const videosDone = dailyVideosMap[isoDate] || 0;
        const dayPayouts = payouts.filter((p) => p.date === isoDate);
        const salaryTaken = dayPayouts.reduce((s, p) => s + p.amount, 0);
        const payoutNotes = dayPayouts.map((p) => p.note).filter(Boolean);
        const attendance = dailyAttendanceMap[isoDate];
        return { isoDate, earning, incentive, videosDone, salaryTaken, payoutNotes, attendance };
      })
      .filter(
        (r) =>
          r.earning > 0 ||
          r.incentive > 0 ||
          r.videosDone > 0 ||
          r.salaryTaken > 0 ||
          Boolean(r.attendance)
      );
  }, [dailyEarningsMap, dailyIncentivesMap, dailyVideosMap, dailyAttendanceMap, payouts]);

  if (!isOpen || (!employee && !editor && !staffProfile)) return null;

  const fullName = employee?.fullName || editor?.fullName || staffProfile?.fullName || '';
  const nickname = employee?.nickname || editor?.nickname || staffProfile?.nickname || '';
  const colorHex =
    staffProfile?.colorHex || employee?.colorHex || editor?.colorHex || '#38BDF8';
  const phone = employee?.phone || editor?.phone || staffProfile?.phone || '';
  const totalVideos = rows.reduce((s, r) => s + r.videosDone, 0);

  const totalEarnings = rows.reduce((s, r) => s + r.earning, 0);
  const totalIncentives = rows.reduce((s, r) => s + r.incentive, 0);
  const combinedEarned = totalEarnings + totalIncentives;
  const totalSalaryTaken = rows.reduce((s, r) => s + r.salaryTaken, 0);
  const remaining = combinedEarned - totalSalaryTaken;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-700 uppercase tracking-wider mb-1.5 font-display">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                }}
                aria-label="Back"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-100 cursor-pointer normal-case"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
              <CalendarDays className="h-3.5 w-3.5" />
              2026 Date-by-Date Statement
            </div>
            <EmployeeBadge
              fullName={fullName}
              nickname={nickname}
              colorHex={colorHex}
              staffProfile={staffProfile}
              staffId={employee?.staffId ?? editor?.staffId ?? staffProfile?.id ?? null}
              phone={phone}
              onOpenStaffProfile={onOpenStaffProfile}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 px-6 py-4 bg-slate-50/70 border-b border-slate-200">
          <div className="p-3 rounded-xl glass-subcard">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Daily Earnings</div>
            <div className="text-base font-bold text-[#0F172A] tabular-nums mt-0.5">
              {formatINR(totalEarnings)}
            </div>
          </div>
          <div className="p-3 rounded-xl glass-accent-cyan">
            <div className="text-[11px] font-semibold text-sky-800 uppercase">Incentives</div>
            <div className="text-base font-bold text-sky-900 tabular-nums mt-0.5">
              {formatINR(totalIncentives)}
            </div>
          </div>
          <div className="p-3 rounded-xl glass-accent-sky">
            <div className="text-[11px] font-semibold text-sky-800 uppercase">Videos Done</div>
            <div className="text-base font-bold text-sky-900 tabular-nums mt-0.5">
              {totalVideos}
            </div>
          </div>
          <div className="p-3 rounded-xl glass-accent-emerald">
            <div className="text-[11px] font-semibold text-emerald-800 uppercase">Combined</div>
            <div className="text-base font-bold text-emerald-900 tabular-nums mt-0.5">
              {formatINR(combinedEarned)}
            </div>
          </div>
          <div className="p-3 rounded-xl glass-accent-magenta">
            <div className="text-[11px] font-semibold text-rose-800 uppercase">Salary Taken</div>
            <div className="text-base font-bold text-rose-900 tabular-nums mt-0.5">
              {formatINR(totalSalaryTaken)}
            </div>
          </div>
          <div className="p-3 rounded-xl glass-accent-gold">
            <div className="text-[11px] font-semibold text-amber-800 uppercase">Balance Due</div>
            <div className="text-base font-bold text-amber-900 tabular-nums mt-0.5">
              {formatINR(remaining)}
            </div>
          </div>
        </div>

        {/* Date-by-date table */}
        <div className="flex-1 overflow-y-auto px-6 py-4 bg-white">
          {rows.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm">
              No 2026 earnings, incentives, videos, salary payouts, or attendance logged yet for this person.
            </div>
          ) : (
            <div className="overflow-x-auto glass-subcard rounded-2xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-700">
                    <th className="py-2.5 px-3 font-semibold">Date (2026)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Earning</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Incentive</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Videos</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Salary Taken</th>
                    <th className="py-2.5 px-3 font-semibold">Attendance</th>
                    <th className="py-2.5 px-3 font-semibold">Payout Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rows.map((r) => (
                    <tr key={r.isoDate} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-[#0F172A] whitespace-nowrap">
                        <div>{formatStatementDate(r.isoDate)}</div>
                        <div className="text-[11px] font-mono text-slate-500">{r.isoDate}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-[#0F172A]">
                        {r.earning > 0 ? formatINR(r.earning) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-sky-700">
                        {r.incentive > 0 ? formatINR(r.incentive) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-sky-700">
                        {r.videosDone > 0 ? r.videosDone : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-rose-700">
                        {r.salaryTaken > 0 ? formatINR(r.salaryTaken) : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {r.attendance ? (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${
                                r.attendance.status === 'Present'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {r.attendance.status}
                            </span>
                            {(r.attendance.checkInTime || r.attendance.checkOutTime) && (
                              <div className="text-[11px] text-slate-600 tabular-nums">
                                {r.attendance.checkInTime
                                  ? `In: ${r.attendance.checkInTime}${
                                      r.attendance.checkInMethod ? ` (${r.attendance.checkInMethod})` : ''
                                    }`
                                  : ''}
                                {r.attendance.checkInTime && r.attendance.checkOutTime ? ' • ' : ''}
                                {r.attendance.checkOutTime
                                  ? `Out: ${r.attendance.checkOutTime}${
                                      r.attendance.checkOutMethod ? ` (${r.attendance.checkOutMethod})` : ''
                                    }`
                                  : ''}
                                {r.attendance.totalDuration && r.attendance.totalDuration !== '—'
                                  ? ` (${r.attendance.totalDuration})`
                                  : ''}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700">
                        {r.payoutNotes.length > 0 ? r.payoutNotes.join('; ') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

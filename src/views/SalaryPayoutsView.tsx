import React, { useMemo, useState } from 'react';
import { Plus, Receipt, Search, Trash2, Wallet } from 'lucide-react';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { PaySlipModal } from '../components/PaySlipModal';
import {
  AttendanceRecord,
  EarningsEmployee,
  ExpenseRecord,
  SalaryPayout,
  StaffProfile,
} from '../types';
import {
  MONTHS_2026,
  computeWorkingDuration,
  formatDateTimeIST,
  formatReadableDate,
  getTodayIST2026,
} from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';
import { PaySlipData } from '../utils/payslip';

interface SalaryPayoutsViewProps {
  earningsRoster: EarningsEmployee[];
  staffById: Map<number, StaffProfile>;
  dailyEarnings: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  expenses: ExpenseRecord[];
  salaryPayouts: SalaryPayout[];
  onOpenTakeSalary: (emp?: EarningsEmployee) => void;
  onDeletePayout: (payout: SalaryPayout) => void;
  onOpenStaffProfile: (staffId: number) => void;
}

export const SalaryPayoutsView: React.FC<SalaryPayoutsViewProps> = ({
  earningsRoster,
  staffById,
  dailyEarnings,
  dailyIncentives,
  dailyAttendance,
  expenses,
  salaryPayouts,
  onOpenTakeSalary,
  onDeletePayout,
  onOpenStaffProfile,
}) => {
  const [search, setSearch] = useState('');
  const [activePaySlip, setActivePaySlip] = useState<PaySlipData | null>(null);

  const buildPaySlipForEmployee = (
    emp: EarningsEmployee,
    monthKey: string,
    payout?: SalaryPayout
  ): PaySlipData => {
    const linked = emp.staffId !== null ? staffById.get(emp.staffId) : undefined;
    const baseEarnings = Object.entries(dailyEarnings[emp.id] || {})
      .filter(([dt]) => dt.startsWith(monthKey))
      .reduce((a, [, b]) => a + b, 0);
    const incentives = Object.entries(dailyIncentives[emp.id] || {})
      .filter(([dt]) => dt.startsWith(monthKey))
      .reduce((a, [, b]) => a + b, 0);

    const deductionsOrExpenses = expenses
      .filter(
        (x) =>
          x.date.startsWith(monthKey) &&
          (x.employeeId === emp.id || (emp.staffId !== null && x.staffId === emp.staffId))
      )
      .reduce((a, b) => a + b.amount, 0);

    const allEarn2026 = Object.values(dailyEarnings[emp.id] || {}).reduce((a, b) => a + b, 0);
    const allInc2026 = Object.values(dailyIncentives[emp.id] || {}).reduce((a, b) => a + b, 0);
    const totalSalaryPaid = salaryPayouts
      .filter((p) => p.employeeId === emp.id)
      .reduce((a, p) => a + p.amount, 0);

    let presentDays = 0;
    let totalMinutes = 0;
    if (emp.staffId !== null) {
      const attMap = dailyAttendance[String(emp.staffId)] || {};
      for (const [dt, rec] of Object.entries(attMap)) {
        if (!dt.startsWith(monthKey)) continue;
        if (rec.status === 'Present' && (rec.checkInPhoto || rec.checkOutPhoto)) {
          presentDays += 1;
        }
        if (rec.checkInTimestamp && rec.checkOutTimestamp) {
          totalMinutes += computeWorkingDuration(rec.checkInTimestamp, rec.checkOutTimestamp).totalMinutes;
        }
      }
    }
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const workingHoursSummary =
      totalMinutes > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${presentDays} Days`;

    return {
      employeeName: formatEmployeeDisplayName(emp.fullName, emp.nickname),
      staffId: emp.staffId,
      phone: emp.phone || linked?.phone,
      monthKey,
      payoutDate: payout?.date,
      payoutNote: payout?.note,
      baseEarnings,
      incentives,
      deductionsOrExpenses,
      thisPayoutAmount: payout?.amount,
      totalSalaryPaid,
      remainingBalance: allEarn2026 + allInc2026 - totalSalaryPaid,
      presentDays,
      workingHoursSummary,
    };
  };

  const empMap = useMemo(
    () => new Map(earningsRoster.map((e) => [e.id, e])),
    [earningsRoster]
  );

  const employeeLedgers = useMemo(() => {
    return earningsRoster.map((emp) => {
      const earnings2026 = Object.values(dailyEarnings[emp.id] || {}).reduce((a, b) => a + b, 0);
      const incentives2026 = Object.values(dailyIncentives[emp.id] || {}).reduce((a, b) => a + b, 0);
      const combined = earnings2026 + incentives2026;
      const taken = salaryPayouts
        .filter((p) => p.employeeId === emp.id)
        .reduce((a, p) => a + p.amount, 0);
      return {
        emp,
        earnings2026,
        incentives2026,
        combined,
        taken,
        remaining: combined - taken,
      };
    });
  }, [earningsRoster, dailyEarnings, dailyIncentives, salaryPayouts]);

  const filteredPayouts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salaryPayouts.filter((p) => {
      if (!q) return true;
      const emp = empMap.get(p.employeeId);
      return (
        p.date.includes(q) ||
        formatReadableDate(p.date).toLowerCase().includes(q) ||
        p.note.toLowerCase().includes(q) ||
        (emp &&
          (emp.fullName.toLowerCase().includes(q) ||
            emp.nickname.toLowerCase().includes(q) ||
            (emp.staffId && String(emp.staffId) === q)))
      );
    });
  }, [salaryPayouts, empMap, search]);

  const totals = useMemo(() => {
    const combined = employeeLedgers.reduce((s, r) => s + r.combined, 0);
    const taken = employeeLedgers.reduce((s, r) => s + r.taken, 0);
    return { combined, taken, remaining: combined - taken };
  }, [employeeLedgers]);

  return (
    <div className="space-y-6">
      {/* Header & Top Totals */}
      <div className="glass-accent-magenta rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-rose-950">
            SALARY TAKEN / PAYOUTS LOG (2026)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Daily Earnings (2026) + Incentives (2026) = Combined Total Earned • Tracks every withdrawal,
            month-wise cycle, and running balance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenTakeSalary()}
          disabled={earningsRoster.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Record Salary Payout
        </button>
      </div>

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-accent-gold rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Combined Total Earned (2026)
          </div>
          <div className="font-display text-2xl font-extrabold text-amber-950 tabular-nums mt-1">
            {formatINR(totals.combined)}
          </div>
        </div>
        <div className="glass-accent-magenta rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
            Total Salary Taken
          </div>
          <div className="font-display text-2xl font-extrabold text-rose-950 tabular-nums mt-1">
            {formatINR(totals.taken)}
          </div>
        </div>
        <div className="glass-accent-emerald rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Remaining Balance Due
          </div>
          <div className="font-display text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {formatINR(totals.remaining)}
          </div>
        </div>
      </div>

      {/* Per-Employee Balance Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 font-display font-bold text-sm text-[#0F172A]">
          Employee Balance Summary (2026)
        </div>
        {employeeLedgers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No employees added yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-700 bg-slate-50/70">
                  <th className="py-2.5 px-4 font-semibold">Employee</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Daily Earnings</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Incentives</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Combined Earned</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Salary Taken</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Remaining Due</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {employeeLedgers.map((row) => {
                  const linked =
                    row.emp.staffId !== null ? staffById.get(row.emp.staffId) || null : null;
                  return (
                    <tr key={row.emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <EmployeeBadge
                          fullName={row.emp.fullName}
                          nickname={row.emp.nickname}
                          colorHex={linked?.colorHex || row.emp.colorHex}
                          staffProfile={linked}
                          staffId={row.emp.staffId}
                          onOpenStaffProfile={onOpenStaffProfile}
                          size="sm"
                        />
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#0F172A] font-medium">
                        {formatINR(row.earnings2026)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-sky-700 font-medium">
                        {formatINR(row.incentives2026)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#0F172A] font-bold">
                        {formatINR(row.combined)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-rose-700 font-bold">
                        {formatINR(row.taken)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-extrabold">
                        {formatINR(row.remaining)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setActivePaySlip(
                                buildPaySlipForEmployee(row.emp, getTodayIST2026().slice(0, 7))
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                          >
                            <Receipt className="h-3 w-3" /> Pay Slip
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenTakeSalary(row.emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                          >
                            <Wallet className="h-3 w-3" />+ Pay
                          </button>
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

      {/* Chronological Payouts Log */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            Chronological Payout History ({filteredPayouts.length})
          </h3>
          <div className="relative max-w-xs w-full">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search payouts by name, date, note..."
              className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="glass-card rounded-2xl overflow-hidden">
          {filteredPayouts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No salary payouts recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredPayouts.map((p) => {
                const emp = empMap.get(p.employeeId);
                const linked = emp?.staffId != null ? staffById.get(emp.staffId) || null : null;
                return (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80"
                  >
                    <div className="min-w-0">
                      {emp ? (
                        <EmployeeBadge
                          fullName={emp.fullName}
                          nickname={emp.nickname}
                          colorHex={linked?.colorHex || emp.colorHex}
                          staffProfile={linked}
                          staffId={emp.staffId}
                          onOpenStaffProfile={onOpenStaffProfile}
                          size="sm"
                        />
                      ) : (
                        <span className="text-sm font-semibold text-[#0F172A]">{p.employeeId}</span>
                      )}
                      <div className="mt-1.5 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                        {(() => {
                          const mKey = p.salaryForMonth || p.date.slice(0, 7);
                          const mMeta = MONTHS_2026.find((m) => m.key === mKey);
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                              For: {mMeta ? `${mMeta.shortName} 2026` : mKey}
                            </span>
                          );
                        })()}
                        <span className="font-semibold text-[#0F172A]">
                          {formatReadableDate(p.date)}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">({p.date})</span>
                        {p.note && <span className="text-sky-800">• {p.note}</span>}
                        <span className="text-slate-500">• Logged {formatDateTimeIST(p.timestamp)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <span className="font-display text-base font-extrabold text-rose-700 tabular-nums">
                        {formatINR(p.amount)}
                      </span>
                      {emp && (
                        <button
                          type="button"
                          onClick={() =>
                            setActivePaySlip(
                              buildPaySlipForEmployee(
                                emp,
                                p.salaryForMonth || p.date.slice(0, 7),
                                p
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Generate Pay Slip
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeletePayout(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <PaySlipModal paySlip={activePaySlip} onClose={() => setActivePaySlip(null)} />
    </div>
  );
};

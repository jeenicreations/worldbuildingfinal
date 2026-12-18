import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Link2,
  Plus,
  Search,
  Trash2,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DateNav2026 } from '../components/DateNav2026';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { isVisibleInMonth } from '../store/useAppStore';
import { AccessRole, EarningsEmployee, SalaryPayout, StaffProfile } from '../types';
import { getCurrentWeekBoundsIST, getDayInfo2026, getMonthMetaFromIso, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';

interface DailyEarningsViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  earningsRoster: EarningsEmployee[];
  staffById: Map<number, StaffProfile>;
  staffProfiles: StaffProfile[];
  dailyEarnings: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  salaryPayouts: SalaryPayout[];
  oldEmployeesCount: number;
  accessRole?: AccessRole;
  onAddEmployee: (input: {
    fullName: string;
    nickname: string;
    staffId: number | null;
    phone?: string;
  }) => { ok: boolean; error?: string };
  onLinkStaffId: (employeeId: string, staffId: number | null) => { ok: boolean; error?: string };
  onSetDailyEarning: (employeeId: string, isoDate: string, amount: number) => void;
  onDeleteDailyEarning: (employeeId: string, isoDate: string) => void;
  onDeleteEmployee: (emp: EarningsEmployee) => void;
  onResignEmployee: (emp: EarningsEmployee) => void;
  onOpenTakeSalary: (emp: EarningsEmployee) => void;
  onOpenStatement: (emp: EarningsEmployee) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onDownloadPdf: (isoDate: string) => void;
}

export const DailyEarningsView: React.FC<DailyEarningsViewProps> = ({
  selectedDate,
  onSelectDate,
  earningsRoster,
  staffById,
  staffProfiles,
  dailyEarnings,
  dailyIncentives,
  salaryPayouts,
  oldEmployeesCount,
  accessRole = 'owner',
  onAddEmployee,
  onLinkStaffId,
  onSetDailyEarning,
  onDeleteDailyEarning,
  onDeleteEmployee,
  onResignEmployee,
  onOpenTakeSalary,
  onOpenStatement,
  onOpenStaffProfile,
  onDownloadPdf,
}) => {
  const [search, setSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [staffIdInput, setStaffIdInput] = useState('');
  const [addError, setAddError] = useState('');

  const [linkingEmp, setLinkingEmp] = useState<EarningsEmployee | null>(null);
  const [linkStaffIdInput, setLinkStaffIdInput] = useState('');
  const [linkError, setLinkError] = useState('');

  const monthMeta = getMonthMetaFromIso(selectedDate);
  const dayInfo = getDayInfo2026(selectedDate);
  const selectedMonthKey = monthMeta.key;
  const hideMonthlyAndYearly = accessRole === 'manager';
  const todayIst = getTodayIST2026();
  const weekBounds = useMemo(() => getCurrentWeekBoundsIST(todayIst), [todayIst]);

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const empMap of Object.values(dailyEarnings)) {
      for (const [dt, amt] of Object.entries(empMap)) {
        if (amt > 0) set.add(dt);
      }
    }
    return set;
  }, [dailyEarnings]);

  const visibleRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return earningsRoster
      .filter((emp) => isVisibleInMonth(emp.status, emp.resignedMonth, selectedMonthKey))
      .filter((emp) => {
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          emp.nickname.toLowerCase().includes(q) ||
          (emp.staffId && `id #${emp.staffId}`.includes(q)) ||
          (emp.staffId && String(emp.staffId) === q) ||
          emp.phone.includes(q)
        );
      });
  }, [earningsRoster, selectedMonthKey, search]);

  const summary = useMemo(() => {
    let grandEarnings2026 = 0;
    let grandIncentives2026 = 0;
    let monthTotal = 0;
    let dateTotal = 0;
    let todayTotal = 0;
    let weekTotal = 0;

    for (const emp of earningsRoster) {
      const eMap = dailyEarnings[emp.id] || {};
      const iMap = dailyIncentives[emp.id] || {};

      for (const [dt, val] of Object.entries(eMap)) {
        grandEarnings2026 += val;
        if (dt.startsWith(selectedMonthKey)) monthTotal += val;
        if (dt === selectedDate) dateTotal += val;
        if (dt === todayIst) todayTotal += val;
        if (dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso) weekTotal += val;
      }
      for (const [dt, val] of Object.entries(iMap)) {
        grandIncentives2026 += val;
        if (dt.startsWith(selectedMonthKey)) monthTotal += val;
        if (dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso) weekTotal += val;
      }
    }

    const grandCombinedEarned = grandEarnings2026 + grandIncentives2026;
    const totalSalaryPaid = salaryPayouts.reduce((s, p) => s + p.amount, 0);
    const remainingBalanceDue = grandCombinedEarned - totalSalaryPaid;
    const activeCount = earningsRoster.filter((e) => e.status === 'active').length;

    return {
      grandCombinedEarned,
      grandEarnings2026,
      grandIncentives2026,
      monthTotal,
      dateTotal,
      todayTotal,
      weekTotal,
      totalSalaryPaid,
      remainingBalanceDue,
      activeCount,
    };
  }, [
    earningsRoster,
    dailyEarnings,
    dailyIncentives,
    salaryPayouts,
    selectedMonthKey,
    selectedDate,
    todayIst,
    weekBounds.weekStartIso,
    weekBounds.weekEndIso,
  ]);

  const parsedAddStaffId = staffIdInput.trim() ? Number(staffIdInput.trim()) : null;
  const matchedAddStaff =
    parsedAddStaffId !== null && Number.isInteger(parsedAddStaffId) && parsedAddStaffId > 0
      ? staffById.get(parsedAddStaffId) || null
      : null;

  const handleStaffIdChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    setStaffIdInput(clean);
    setAddError('');
    if (clean) {
      const idNum = Number(clean);
      const found = staffById.get(idNum);
      if (found) {
        if (!fullName.trim()) setFullName(found.fullName);
        if (!nickname.trim()) setNickname(found.nickname);
      }
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (!fullName.trim() || !nickname.trim()) {
      setAddError('Employee Full Name and Nickname are required.');
      return;
    }

    let staffIdVal: number | null = null;
    if (staffIdInput.trim()) {
      const n = Number(staffIdInput.trim());
      if (!Number.isInteger(n) || n <= 0) {
        setAddError('Staff ID Number must be a positive integer (1, 2, 3...) or left blank.');
        return;
      }
      staffIdVal = n;
    }

    const res = onAddEmployee({
      fullName: fullName.trim(),
      nickname: nickname.trim(),
      staffId: staffIdVal,
    });
    if (!res.ok) {
      setAddError(res.error || 'Could not add employee.');
      return;
    }
    setFullName('');
    setNickname('');
    setStaffIdInput('');
    setAddModalOpen(false);
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingEmp) return;
    setLinkError('');
    const trimmed = linkStaffIdInput.trim();
    const staffIdVal = trimmed ? Number(trimmed) : null;
    if (trimmed && (!Number.isInteger(staffIdVal) || (staffIdVal ?? 0) <= 0)) {
      setLinkError('Enter a valid Staff ID number or leave empty to unlink.');
      return;
    }
    const res = onLinkStaffId(linkingEmp.id, staffIdVal);
    if (!res.ok) {
      setLinkError(res.error || 'Could not link Staff ID.');
      return;
    }
    setLinkingEmp(null);
    setLinkStaffIdInput('');
  };

  return (
    <div className="space-y-5">
      {/* Top Summary Cards */}
      <div
        className={`grid grid-cols-1 ${
          hideMonthlyAndYearly ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-5'
        } gap-3.5`}
      >
        {!hideMonthlyAndYearly && (
          <>
            <div className="glass-accent-gold rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Grand Total Earned (2026)
              </div>
              <div className="font-display text-xl sm:text-2xl font-extrabold text-amber-950 tabular-nums mt-1">
                {formatINR(summary.grandCombinedEarned)}
              </div>
              <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                Earnings {formatINR(summary.grandEarnings2026)} + Inc {formatINR(summary.grandIncentives2026)}
              </div>
            </div>

            <div className="glass-accent-cyan rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
                {monthMeta.shortName} 2026 Total
              </div>
              <div className="font-display text-xl sm:text-2xl font-extrabold text-sky-950 tabular-nums mt-1">
                {formatINR(summary.monthTotal)}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                {monthMeta.fullName} ({monthMeta.daysCount} Days)
              </div>
            </div>
          </>
        )}

        <div className="glass-accent-emerald rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Selected Date Total
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {formatINR(summary.dateTotal)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1 truncate">
            {dayInfo.fullWeekday}, {dayInfo.readableDate}
          </div>
        </div>

        {hideMonthlyAndYearly && (
          <div className="glass-accent-cyan rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
              Current Week Total (Mon–Sun)
            </div>
            <div className="font-display text-xl sm:text-2xl font-extrabold text-sky-950 tabular-nums mt-1">
              {formatINR(summary.weekTotal)}
            </div>
            <div className="text-[11px] text-slate-600 mt-1 truncate">{weekBounds.label}</div>
          </div>
        )}

        {!hideMonthlyAndYearly && (
          <div className="glass-accent-magenta rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
              Salary Paid vs. Balance Due
            </div>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <span className="font-display text-base sm:text-lg font-extrabold text-rose-900 tabular-nums">
                {formatINR(summary.totalSalaryPaid)}
              </span>
              <span className="text-xs text-slate-400">/</span>
              <span className="font-display text-base sm:text-lg font-extrabold text-emerald-800 tabular-nums">
                {formatINR(summary.remainingBalanceDue)}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 mt-1">Paid Out • Remaining Due</div>
          </div>
        )}

        <div className="glass-accent-violet rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-violet-800 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Active Employees
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold text-violet-950 tabular-nums mt-1">
            {summary.activeCount}
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            {oldEmployeesCount} Old / Resigned Archived
          </div>
        </div>
      </div>

      {/* Full 2026 Interactive Date Navigation Bar */}
      <DateNav2026
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        loggedDates={loggedDates}
        dotColorClass="bg-emerald-500"
        accentLabel="Earnings Logged"
        restrictWeekStart={hideMonthlyAndYearly ? weekBounds.weekStartIso : undefined}
        restrictWeekEnd={hideMonthlyAndYearly ? weekBounds.weekEndIso : undefined}
        onDownloadPdf={onDownloadPdf}
      />

      {/* Toolbar: Search + Add Employee */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter employees by name, nickname, ID #..."
            className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setAddError('');
            setAddModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Employee to Daily Earnings
        </button>
      </div>

      {/* Side-by-Side Daily Earnings Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {visibleRoster.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-[#0F172A] font-semibold">
              No employees in Daily Earnings for {monthMeta.fullName} 2026.
            </p>
            <p className="text-sm text-slate-600 mt-1">
              Click &ldquo;Add Employee to Daily Earnings&rdquo; to add someone (with or without a Staff ID).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {/* Desktop Column Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <div className={hideMonthlyAndYearly ? 'col-span-5' : 'col-span-4'}>
                Employee (Photo • ID • Label • Phone)
              </div>
              <div className={hideMonthlyAndYearly ? 'col-span-4' : 'col-span-2'}>
                {dayInfo.readableDate} Earning (₹)
              </div>
              {hideMonthlyAndYearly ? (
                <div className="col-span-3 text-right">Current Week (Mon–Sun)</div>
              ) : (
                <>
                  <div className="col-span-2 text-right">{monthMeta.shortName} 2026 Earned</div>
                  <div className="col-span-2 text-right">2026 Earnings + Inc</div>
                  <div className="col-span-2 text-right">Salary &amp; Balance Due</div>
                </>
              )}
            </div>

            {visibleRoster.map((emp) => {
              const linkedStaff = emp.staffId !== null ? staffById.get(emp.staffId) || null : null;
              const effectiveColor = linkedStaff?.colorHex || emp.colorHex;
              const effectivePhone = emp.phone || linkedStaff?.phone || '';

              const eMap = dailyEarnings[emp.id] || {};
              const iMap = dailyIncentives[emp.id] || {};

              const dateEarning = eMap[selectedDate] || 0;
              const monthEarnings = Object.entries(eMap)
                .filter(([dt]) => dt.startsWith(selectedMonthKey))
                .reduce((s, [, v]) => s + v, 0);
              const monthIncentives = Object.entries(iMap)
                .filter(([dt]) => dt.startsWith(selectedMonthKey))
                .reduce((s, [, v]) => s + v, 0);

              const totalEarnings2026 = Object.values(eMap).reduce((s, v) => s + v, 0);
              const totalIncentives2026 = Object.values(iMap).reduce((s, v) => s + v, 0);
              const combined2026 = totalEarnings2026 + totalIncentives2026;
              const weekEmpTotal =
                Object.entries(eMap)
                  .filter(([dt]) => dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso)
                  .reduce((s, [, v]) => s + v, 0) +
                Object.entries(iMap)
                  .filter(([dt]) => dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso)
                  .reduce((s, [, v]) => s + v, 0);

              const salaryTaken = salaryPayouts
                .filter((p) => p.employeeId === emp.id)
                .reduce((s, p) => s + p.amount, 0);
              const remainingBalance = combined2026 - salaryTaken;

              return (
                <div
                  key={emp.id}
                  className="px-4 sm:px-5 py-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    {/* Left: Face Photo + ID # + Unique Color Pill + Phone */}
                    <div className={`${hideMonthlyAndYearly ? 'lg:col-span-5' : 'lg:col-span-4'} min-w-0`}>
                      <EmployeeBadge
                        fullName={emp.fullName}
                        nickname={emp.nickname}
                        colorHex={effectiveColor}
                        staffProfile={linkedStaff}
                        staffId={emp.staffId}
                        phone={effectivePhone}
                        onOpenStaffProfile={onOpenStaffProfile}
                        extraTag={
                          emp.status === 'resigned' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                              Resigned
                            </span>
                          ) : undefined
                        }
                      />
                    </div>

                    {/* 1. Selected Date Earning Input (Zero-Click Auto-Save) */}
                    <div className={hideMonthlyAndYearly ? 'lg:col-span-4' : 'lg:col-span-2'}>
                      <label className="lg:hidden block text-[11px] font-semibold text-slate-600 mb-1">
                        {dayInfo.readableDate} Earning (₹)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-700 text-sm font-bold">
                            ₹
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={1}
                            value={dateEarning === 0 ? '' : dateEarning}
                            onChange={(e) => {
                              const raw = e.target.value;
                              onSetDailyEarning(emp.id, selectedDate, raw === '' ? 0 : Number(raw));
                            }}
                            placeholder="0"
                            className="glass-input w-full pl-7 pr-2.5 py-2 rounded-xl text-sm font-bold text-[#0F172A] tabular-nums"
                          />
                        </div>
                        {dateEarning > 0 && (
                          <button
                            type="button"
                            onClick={() => onDeleteDailyEarning(emp.id, selectedDate)}
                            title="Delete this date's earning (Password Protected)"
                            className="p-2 rounded-xl text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {hideMonthlyAndYearly ? (
                      <div className="lg:col-span-3 lg:text-right flex lg:block items-center justify-between">
                        <span className="lg:hidden text-xs font-semibold text-slate-600">
                          Current Week (Mon–Sun)
                        </span>
                        <span className="text-sm font-extrabold text-sky-800 tabular-nums">
                          {formatINR(weekEmpTotal)}
                        </span>
                      </div>
                    ) : (
                      <>
                        {/* 2. Selected Month Earned */}
                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            {monthMeta.shortName} 2026 Earned
                          </span>
                          <div>
                            <div className="text-sm font-bold text-sky-800 tabular-nums">
                              {formatINR(monthEarnings + monthIncentives)}
                            </div>
                            {monthIncentives > 0 && (
                              <div className="text-[11px] text-sky-700 tabular-nums">
                                incl. {formatINR(monthIncentives)} inc
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 3. 2026 Earnings + Incentives Total */}
                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            2026 Total (Earn + Inc)
                          </span>
                          <div>
                            <div className="text-sm font-extrabold text-emerald-800 tabular-nums">
                              {formatINR(combined2026)}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {formatINR(totalEarnings2026)} + {formatINR(totalIncentives2026)}
                            </div>
                          </div>
                        </div>

                        {/* 4. Salary Taken & Remaining Balance + Quick + Take Salary */}
                        <div className="lg:col-span-2 lg:text-right flex flex-wrap lg:flex-col items-center lg:items-end justify-between gap-1.5">
                          <div className="text-left lg:text-right">
                            <div className="text-xs text-rose-700 font-semibold tabular-nums">
                              Taken: {formatINR(salaryTaken)}
                            </div>
                            <div
                              className={`text-sm font-extrabold tabular-nums ${
                                remainingBalance < 0 ? 'text-rose-700' : 'text-amber-800'
                              }`}
                            >
                              Due: {formatINR(remainingBalance)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenTakeSalary(emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                          >
                            <Wallet className="h-3 w-3" />
                            + Take Salary
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Subtle Row Action Bar */}
                  <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStatement(emp)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        View Date History
                      </button>

                      {emp.staffId === null ? (
                        <button
                          type="button"
                          onClick={() => {
                            setLinkingEmp(emp);
                            setLinkStaffIdInput('');
                            setLinkError('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200 hover:bg-violet-100 cursor-pointer"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          Link Staff ID (Photo)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setLinkingEmp(emp);
                            setLinkStaffIdInput(String(emp.staffId));
                            setLinkError('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 cursor-pointer"
                        >
                          <Link2 className="h-3 w-3" />
                          ID #{emp.staffId} Linked
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {emp.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onResignEmployee(emp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 cursor-pointer"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Resign
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEmployee(emp)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Employee Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-emerald-200">
            <div className="px-5 py-4 bg-emerald-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Add Employee to Daily Earnings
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
                  1. Employee Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Anjali Sharma"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  2. Nickname *
                </label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g., Anju"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  3. Staff ID Number (Optional)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={staffIdInput}
                  onChange={(e) => handleStaffIdChange(e.target.value)}
                  placeholder="Enter ID (e.g., 1) to auto-link Face Photo, or leave blank"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Leave blank to add without a photo (uses unique color avatar). Link an ID anytime later.
                </p>
              </div>

              {staffIdInput.trim() && (
                <div className="p-3 rounded-xl glass-subcard">
                  {matchedAddStaff ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-emerald-800 uppercase">
                        ✓ HR Record Found — Photo Auto-Linked
                      </div>
                      <EmployeeBadge
                        fullName={matchedAddStaff.fullName}
                        nickname={matchedAddStaff.nickname}
                        colorHex={matchedAddStaff.colorHex}
                        staffProfile={matchedAddStaff}
                        phone={matchedAddStaff.phone}
                        size="sm"
                      />
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-amber-800">
                      No staff member found with ID #{staffIdInput.trim()} in Staff Personal Details.
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                >
                  Add to Daily Earnings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link / Update Staff ID Modal */}
      {linkingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-violet-200">
            <div className="px-5 py-4 bg-violet-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base truncate">
                Link Staff ID — {formatEmployeeDisplayName(linkingEmp.fullName, linkingEmp.nickname)}
              </h3>
              <button
                type="button"
                onClick={() => setLinkingEmp(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLinkSubmit} className="p-5 space-y-4">
              {linkError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {linkError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Staff ID Number (leave blank to unlink)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={linkStaffIdInput}
                  onChange={(e) => setLinkStaffIdInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 1"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              {staffProfiles.length > 0 && (
                <div className="max-h-40 overflow-y-auto glass-subcard rounded-xl divide-y divide-slate-200">
                  {staffProfiles.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setLinkStaffIdInput(String(sp.id))}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#0F172A]">
                        ID #{sp.id} — {formatEmployeeDisplayName(sp.fullName, sp.nickname)}
                      </span>
                      <span className="text-slate-600">{sp.phone}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLinkingEmp(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
                >
                  Save Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

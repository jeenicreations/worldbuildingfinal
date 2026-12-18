import React, { useMemo, useState } from 'react';
import { Award, CalendarDays, Coins, Gift, Search, Trash2 } from 'lucide-react';
import { DateNav2026 } from '../components/DateNav2026';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { isVisibleInMonth } from '../store/useAppStore';
import { AccessRole, EarningsEmployee, StaffProfile } from '../types';
import { getCurrentWeekBoundsIST, getDayInfo2026, getMonthMetaFromIso, getTodayIST2026 } from '../utils/calendar2026';
import { formatINR } from '../utils/format';

interface DailyIncentivesViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  earningsRoster: EarningsEmployee[];
  staffById: Map<number, StaffProfile>;
  dailyIncentives: Record<string, Record<string, number>>;
  accessRole?: AccessRole;
  onSetDailyIncentive: (employeeId: string, isoDate: string, amount: number) => void;
  onDeleteDailyIncentive: (employeeId: string, isoDate: string) => void;
  onOpenStatement: (emp: EarningsEmployee) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onDownloadPdf: (isoDate: string) => void;
}

export const DailyIncentivesView: React.FC<DailyIncentivesViewProps> = ({
  selectedDate,
  onSelectDate,
  earningsRoster,
  staffById,
  dailyIncentives,
  accessRole = 'owner',
  onSetDailyIncentive,
  onDeleteDailyIncentive,
  onOpenStatement,
  onOpenStaffProfile,
  onDownloadPdf,
}) => {
  const [search, setSearch] = useState('');
  const monthMeta = getMonthMetaFromIso(selectedDate);
  const dayInfo = getDayInfo2026(selectedDate);
  const selectedMonthKey = monthMeta.key;
  const hideMonthlyAndYearly = accessRole === 'manager';
  const todayIst = getTodayIST2026();
  const weekBounds = useMemo(() => getCurrentWeekBoundsIST(todayIst), [todayIst]);

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const empMap of Object.values(dailyIncentives)) {
      for (const [dt, amt] of Object.entries(empMap)) {
        if (amt > 0) set.add(dt);
      }
    }
    return set;
  }, [dailyIncentives]);

  const visibleRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return earningsRoster
      .filter((emp) => isVisibleInMonth(emp.status, emp.resignedMonth, selectedMonthKey))
      .filter((emp) => {
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          emp.nickname.toLowerCase().includes(q) ||
          (emp.staffId && String(emp.staffId) === q)
        );
      });
  }, [earningsRoster, selectedMonthKey, search]);

  const summary = useMemo(() => {
    let dateTotal = 0;
    let monthTotal = 0;
    let total2026 = 0;
    let weekTotal = 0;
    for (const emp of earningsRoster) {
      const iMap = dailyIncentives[emp.id] || {};
      for (const [dt, amt] of Object.entries(iMap)) {
        total2026 += amt;
        if (dt.startsWith(selectedMonthKey)) monthTotal += amt;
        if (dt === selectedDate) dateTotal += amt;
        if (dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso) weekTotal += amt;
      }
    }
    return { dateTotal, monthTotal, total2026, weekTotal };
  }, [
    earningsRoster,
    dailyIncentives,
    selectedMonthKey,
    selectedDate,
    weekBounds.weekStartIso,
    weekBounds.weekEndIso,
  ]);

  const leaderboard = useMemo(() => {
    return earningsRoster
      .filter((emp) => emp.status === 'active')
      .map((emp) => {
        const iMap = dailyIncentives[emp.id] || {};
        const coins = Object.entries(iMap).reduce((sum, [dt, amt]) => {
          if (hideMonthlyAndYearly) {
            return dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso ? sum + amt : sum;
          }
          return dt.startsWith(selectedMonthKey) ? sum + amt : sum;
        }, 0);
        return { emp, coins };
      })
      .filter((r) => r.coins > 0)
      .sort((a, b) => b.coins - a.coins)
      .slice(0, 5);
  }, [
    earningsRoster,
    dailyIncentives,
    hideMonthlyAndYearly,
    selectedMonthKey,
    weekBounds.weekStartIso,
    weekBounds.weekEndIso,
  ]);

  return (
    <div className="space-y-5">
      {/* CRED-Inspired Gold Coins & Top Performer Leaderboard */}
      <div className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-[#FEF3C7] border border-[#D4AF37] text-[#B45309] flex items-center justify-center">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#0D0D0D] uppercase tracking-tight">
                REWARDS, COINS &amp; TOP PERFORMER LEADERBOARD
              </h3>
              <p className="text-[11px] text-neutral-500 font-semibold">
                {hideMonthlyAndYearly
                  ? `Active Week Pool (${weekBounds.label})`
                  : `${monthMeta.fullName} 2026 Reward Leaderboard`}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#D4AF37] text-[#78350F] text-xs font-extrabold tabular-nums">
            <Coins className="h-3.5 w-3.5 text-[#B45309]" />
            {(hideMonthlyAndYearly ? summary.weekTotal : summary.monthTotal).toLocaleString('en-IN')} coins
          </span>
        </div>

        {leaderboard.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {leaderboard.map(({ emp, coins }, idx) => (
              <div
                key={emp.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F8F9FA] border border-gray-200 text-xs font-bold text-[#0D0D0D]"
              >
                <span className="h-5 w-5 rounded-full bg-[#0D0D0D] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {idx + 1}
                </span>
                <span>{emp.nickname || emp.fullName}</span>
                <span className="text-[#B45309] font-extrabold tabular-nums">
                  {coins.toLocaleString('en-IN')} coins
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Header & Summary Cards */}
      <div className={`grid grid-cols-1 ${hideMonthlyAndYearly ? 'sm:grid-cols-2 max-w-2xl' : 'sm:grid-cols-3'} gap-4`}>
        <div className="glass-accent-cyan rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
            <Gift className="h-3.5 w-3.5" /> Selected Date Incentives
          </div>
          <div className="font-display text-2xl font-extrabold text-sky-950 tabular-nums mt-1">
            {formatINR(summary.dateTotal)}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">{dayInfo.readableDate}</div>
        </div>

        {hideMonthlyAndYearly ? (
          <div className="glass-accent-emerald rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Current Week Incentives (Mon–Sun)
            </div>
            <div className="font-display text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
              {formatINR(summary.weekTotal)}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">{weekBounds.label}</div>
          </div>
        ) : (
          <>
            <div className="glass-accent-violet rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-violet-800">
                {monthMeta.shortName} 2026 Incentives
              </div>
              <div className="font-display text-2xl font-extrabold text-violet-950 tabular-nums mt-1">
                {formatINR(summary.monthTotal)}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">{monthMeta.fullName} Total</div>
            </div>

            <div className="glass-accent-emerald rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Overall 2026 Incentives
              </div>
              <div className="font-display text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {formatINR(summary.total2026)}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">Added automatically to Total Earned</div>
            </div>
          </>
        )}
      </div>

      {/* 2026 Calendar Date Navigator */}
      <DateNav2026
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        loggedDates={loggedDates}
        dotColorClass="bg-sky-500"
        accentLabel="Incentive Logged"
        restrictWeekStart={hideMonthlyAndYearly ? weekBounds.weekStartIso : undefined}
        restrictWeekEnd={hideMonthlyAndYearly ? weekBounds.weekEndIso : undefined}
        onDownloadPdf={onDownloadPdf}
      />

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee in Daily Incentives..."
          className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
        />
      </div>

      {/* Side-by-Side Zero-Click Auto-Save Rows */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {visibleRoster.length === 0 ? (
          <div className="p-12 text-center text-slate-600 text-sm">
            No employees in Daily Earnings roster for {monthMeta.fullName} 2026. Add employees on the
            Daily Earnings Dashboard to track their daily incentives here.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <div className={hideMonthlyAndYearly ? 'col-span-7' : 'col-span-5'}>Employee</div>
              <div className={hideMonthlyAndYearly ? 'col-span-5' : 'col-span-3'}>{dayInfo.readableDate} Incentive (₹)</div>
              {!hideMonthlyAndYearly && (
                <>
                  <div className="col-span-2 text-right">{monthMeta.shortName} 2026 Total</div>
                  <div className="col-span-2 text-right">2026 Total Incentives</div>
                </>
              )}
            </div>

            {visibleRoster.map((emp) => {
              const linkedStaff = emp.staffId !== null ? staffById.get(emp.staffId) || null : null;
              const effectiveColor = linkedStaff?.colorHex || emp.colorHex;
              const iMap = dailyIncentives[emp.id] || {};
              const dateVal = iMap[selectedDate] || 0;
              const monthTotal = Object.entries(iMap)
                .filter(([dt]) => dt.startsWith(selectedMonthKey))
                .reduce((s, [, v]) => s + v, 0);
              const yearTotal = Object.values(iMap).reduce((s, v) => s + v, 0);

              return (
                <div key={emp.id} className="px-4 sm:px-5 py-4 hover:bg-slate-50/80 transition-colors">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className={`${hideMonthlyAndYearly ? 'lg:col-span-7' : 'lg:col-span-5'} flex items-center justify-between gap-2 min-w-0`}>
                      <EmployeeBadge
                        fullName={emp.fullName}
                        nickname={emp.nickname}
                        colorHex={effectiveColor}
                        staffProfile={linkedStaff}
                        staffId={emp.staffId}
                        onOpenStaffProfile={onOpenStaffProfile}
                      />
                      <button
                        type="button"
                        onClick={() => onOpenStatement(emp)}
                        title="View 2026 Date History"
                        className="p-2 rounded-lg text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer shrink-0"
                      >
                        <CalendarDays className="h-4 w-4" />
                      </button>
                    </div>

                    <div className={hideMonthlyAndYearly ? 'lg:col-span-5' : 'lg:col-span-3'}>
                      <label className="lg:hidden block text-[11px] font-semibold text-slate-600 mb-1">
                        {dayInfo.readableDate} Incentive (₹)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sky-700 text-sm font-bold">
                            ₹
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={1}
                            value={dateVal === 0 ? '' : dateVal}
                            onChange={(e) => {
                              const raw = e.target.value;
                              onSetDailyIncentive(emp.id, selectedDate, raw === '' ? 0 : Number(raw));
                            }}
                            placeholder="0"
                            className="glass-input w-full pl-7 pr-2.5 py-2 rounded-xl text-sm font-bold text-[#0F172A] tabular-nums"
                          />
                        </div>
                        {dateVal > 0 && (
                          <button
                            type="button"
                            onClick={() => onDeleteDailyIncentive(emp.id, selectedDate)}
                            title="Delete this date's incentive (Password Protected)"
                            className="p-2 rounded-xl text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {!hideMonthlyAndYearly && (
                      <>
                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            {monthMeta.shortName} 2026 Incentives
                          </span>
                          <span className="text-sm font-bold text-[#0F172A] tabular-nums">
                            {formatINR(monthTotal)}
                          </span>
                        </div>

                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            2026 Total Incentives
                          </span>
                          <span className="text-sm font-extrabold text-sky-800 tabular-nums">
                            {formatINR(yearTotal)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

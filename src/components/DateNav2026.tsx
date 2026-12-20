import React, { useEffect, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, FileDown } from 'lucide-react';
import {
  DAYS_BY_MONTH,
  MONTHS_2026,
  getAdjacentDay2026,
  getDayInfo2026,
  getMonthMetaFromIso,
  getTodayIST2026,
  getYesterdayIST2026,
} from '../utils/calendar2026';

interface DateNav2026Props {
  selectedDate: string; // YYYY-MM-DD in 2026
  onSelectDate: (isoDate: string) => void;
  /** Set of YYYY-MM-DD dates that already have logged entries for the active module */
  loggedDates: Set<string>;
  dotColorClass?: string;
  accentLabel?: string;
  restrictWeekStart?: string;
  restrictWeekEnd?: string;
  restrictMonthStart?: string;
  restrictMonthEnd?: string;
  onDownloadPdf?: (isoDate: string) => void;
}

export const DateNav2026: React.FC<DateNav2026Props> = ({
  selectedDate,
  onSelectDate,
  loggedDates,
  dotColorClass = 'bg-emerald-400',
  accentLabel = 'Logged',
  restrictWeekStart,
  restrictWeekEnd,
  restrictMonthStart,
  restrictMonthEnd,
  onDownloadPdf,
}) => {
  const isRestrictedWeek = Boolean(restrictWeekStart && restrictWeekEnd);
  const isRestrictedMonth = Boolean(restrictMonthStart && restrictMonthEnd);
  const activeRangeStart = restrictWeekStart || restrictMonthStart || '';
  const activeRangeEnd = restrictWeekEnd || restrictMonthEnd || '';
  const hasRangeRestriction = Boolean(activeRangeStart && activeRangeEnd);
  const isDateAllowed = (iso: string) => {
    if (!hasRangeRestriction) return true;
    return iso >= activeRangeStart && iso <= activeRangeEnd;
  };
  const dayInfo = getDayInfo2026(selectedDate);
  const monthMeta = getMonthMetaFromIso(selectedDate);
  const monthDays = DAYS_BY_MONTH[monthMeta.index];
  const todayIst = getTodayIST2026();
  const yesterdayIst = getYesterdayIST2026();

  const activeDayRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeDayRef.current) {
      activeDayRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedDate]);

  const handleSelectMonth = (monthIndex: number) => {
    const targetMonth = MONTHS_2026[monthIndex];
    const targetDay = Math.min(dayInfo.day, targetMonth.daysCount);
    const iso = `2026-${String(targetMonth.monthNumber).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
    onSelectDate(iso);
  };

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3.5">
      {/* Formatted Selected Date Header Banner + Quick Jumps */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-start sm:items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-xl font-bold text-[#0F172A] tracking-tight">
                {dayInfo.longFormatted}
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                {dayInfo.isoDate}
              </span>
              {selectedDate === todayIst && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Clock className="h-3 w-3" /> Today (IST)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              2026 Calendar Engine (365 Days) • {monthMeta.fullName} 2026 has {monthMeta.daysCount} Days
              {isRestrictedWeek && (
                <span className="ml-2 font-bold text-sky-700">
                  (Current Week Only: {restrictWeekStart} to {restrictWeekEnd})
                </span>
              )}
              {!isRestrictedWeek && isRestrictedMonth && (
                <span className="ml-2 font-bold text-sky-700">
                  (Active Month Daily View Only: {monthMeta.fullName} 2026)
                </span>
              )}
            </p>
          </div>
        </div>

        {/* One-Tap Quick Date Jump Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(getAdjacentDay2026(selectedDate, -1))}
            disabled={
              selectedDate === '2026-01-01' ||
              !isDateAllowed(getAdjacentDay2026(selectedDate, -1))
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev Day
          </button>

          {isDateAllowed(yesterdayIst) && (
            <button
              type="button"
              onClick={() => onSelectDate(yesterdayIst)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                selectedDate === yesterdayIst
                  ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Yesterday
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectDate(todayIst)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
              selectedDate === todayIst
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            Today
          </button>

          <button
            type="button"
            onClick={() => onSelectDate(getAdjacentDay2026(selectedDate, 1))}
            disabled={
              selectedDate === '2026-12-31' ||
              !isDateAllowed(getAdjacentDay2026(selectedDate, 1))
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Next Day
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          {onDownloadPdf && (
            <button
              type="button"
              onClick={() => onDownloadPdf(selectedDate)}
              title={`Download Daily Report PDF for ${dayInfo.readableDate}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 text-white border border-amber-600 hover:bg-amber-700 shadow-xs cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              Download PDF
            </button>
          )}
        </div>
      </div>

      {/* Month Tabs (Jan to Dec 2026) — Hidden when locked to active month only */}
      {!isRestrictedMonth && (
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {MONTHS_2026.map((m) => {
            const isActive = m.index === monthMeta.index;
            const hasLogsInMonth = Array.from(loggedDates).some((d) => d.startsWith(m.key));
            const monthAllowed =
              !hasRangeRestriction ||
              (m.key >= activeRangeStart.slice(0, 7) && m.key <= activeRangeEnd.slice(0, 7));
            return (
              <button
                key={m.key}
                type="button"
                disabled={!monthAllowed}
                onClick={() => handleSelectMonth(m.index)}
                className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border text-center transition-all ${
                  !monthAllowed
                    ? 'opacity-35 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200'
                    : isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs cursor-pointer'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                <span className="text-xs font-bold leading-tight">{m.shortName}</span>
                <span
                  className={`text-[10px] leading-tight tabular-nums ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {m.daysCount}d
                </span>
                {hasLogsInMonth && !isActive && (
                  <span className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${dotColorClass}`} />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Full Clickable Day Strip (1 to 28/30/31) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-bold text-[#0F172A]">
            {monthMeta.shortName} 2026 ({monthMeta.daysCount} Days)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
            <span className={`h-2 w-2 rounded-full ${dotColorClass}`} />
            {accentLabel} on date
          </span>
        </div>

        <div className="date-strip-scroll flex items-center gap-1.5 overflow-x-auto pb-1.5">
          {monthDays.map((d) => {
            const isSelected = d.isoDate === selectedDate;
            const isToday = d.isoDate === todayIst;
            const hasLogged = loggedDates.has(d.isoDate);
            const isSunday = d.weekdayIndex === 0;
            const allowed = isDateAllowed(d.isoDate);

            return (
              <button
                key={d.isoDate}
                ref={isSelected ? activeDayRef : undefined}
                type="button"
                disabled={!allowed}
                onClick={() => onSelectDate(d.isoDate)}
                className={`shrink-0 w-12 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all ${
                  !allowed
                    ? 'opacity-30 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200'
                    : isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm cursor-pointer'
                    : isToday
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 cursor-pointer'
                    : isSunday
                    ? 'bg-rose-50/70 text-[#0F172A] border-rose-200 hover:bg-rose-100/70 cursor-pointer'
                    : 'bg-slate-50 text-[#0F172A] border-slate-200 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                <span
                  className={`text-[10px] font-semibold uppercase ${
                    isSelected
                      ? 'text-slate-300'
                      : isSunday
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }`}
                >
                  {d.shortWeekday}
                </span>
                <span className="text-sm font-bold tabular-nums leading-none">{d.day}</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full mt-0.5 ${
                    hasLogged
                      ? isSelected
                        ? 'bg-emerald-400'
                        : dotColorClass
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

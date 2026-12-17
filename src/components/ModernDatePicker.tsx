import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS_2026, SHORT_WEEKDAYS, formatReadableDate } from '../utils/calendar2026';

interface ModernDatePickerProps {
  label: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  minYear?: number;
  maxYear?: number;
  defaultOpenYear?: number;
  badgeText?: string | null;
  placeholder?: string;
  accent?: 'violet' | 'emerald';
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export const ModernDatePicker: React.FC<ModernDatePickerProps> = ({
  label,
  value,
  onChange,
  minYear = 1955,
  maxYear = 2026,
  defaultOpenYear = 2002,
  badgeText,
  placeholder = 'Select date...',
  accent = 'violet',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const parsed = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-').map(Number);
      return { year: y, monthIndex: m - 1, day: d };
    }
    return null;
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(() => parsed?.year ?? defaultOpenYear);
  const [viewMonth, setViewMonth] = useState<number>(() => parsed?.monthIndex ?? 0);

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.monthIndex);
    }
  }, [parsed]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = maxYear; y >= minYear; y--) arr.push(y);
    return arr;
  }, [minYear, maxYear]);

  const totalDays = daysInMonth(viewYear, viewMonth);
  const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();

  const handleSelectDay = (day: number) => {
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(iso);
    setOpen(false);
  };

  const accentPillClass =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-violet-50 text-violet-800 border-violet-200';

  const activeDayBg =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border border-emerald-600 shadow-xs'
      : 'bg-violet-600 text-white border border-violet-600 shadow-xs';

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>

      {/* Clean White Card Date Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 rounded-2xl border glass-input text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
          open ? 'border-sky-600 ring-2 ring-sky-500/20' : 'hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 ${accentPillClass}`}
          >
            <Calendar className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div
              className={`text-sm font-bold truncate ${
                value ? 'text-[#0F172A]' : 'text-slate-400 font-medium'
              }`}
            >
              {value ? formatReadableDate(value) : placeholder}
            </div>
            {value && <div className="text-[10px] font-mono text-slate-500">{value}</div>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {badgeText && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${accentPillClass}`}
            >
              {badgeText}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              open ? 'rotate-180 text-sky-700' : ''
            }`}
          />
        </div>
      </button>

      {/* Popover Calendar Card */}
      {open && (
        <div className="absolute left-0 right-0 sm:w-80 z-50 mt-2 p-3.5 rounded-2xl glass-panel-dark space-y-3">
          {/* Quick Year + Month Selectors */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 0) {
                  if (viewYear > minYear) {
                    setViewYear((y) => y - 1);
                    setViewMonth(11);
                  }
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              className="p-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4 text-slate-700" />
            </button>

            <div className="flex items-center gap-1.5 flex-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="glass-input flex-1 px-2.5 py-1.5 rounded-xl text-xs font-bold"
              >
                {MONTHS_2026.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.shortName}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="glass-input flex-1 px-2.5 py-1.5 rounded-xl text-xs font-bold tabular-nums"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (viewMonth === 11) {
                  if (viewYear < maxYear) {
                    setViewYear((y) => y + 1);
                    setViewMonth(0);
                  }
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              className="p-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4 text-slate-700" />
            </button>
          </div>

          {/* Quick Month Pills */}
          <div className="grid grid-cols-6 gap-1">
            {MONTHS_2026.map((m) => (
              <button
                key={m.index}
                type="button"
                onClick={() => setViewMonth(m.index)}
                className={`py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                  viewMonth === m.index
                    ? 'bg-slate-900 text-white border border-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {m.shortName}
              </button>
            ))}
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {SHORT_WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[10px] font-bold text-slate-500 uppercase py-0.5">
                {wd}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <span key={`empty-${idx}`} />
            ))}
            {Array.from({ length: totalDays }).map((_, idx) => {
              const day = idx + 1;
              const isSelected =
                parsed?.year === viewYear &&
                parsed?.monthIndex === viewMonth &&
                parsed?.day === day;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`h-8 rounded-xl text-xs font-bold tabular-nums transition-all cursor-pointer ${
                    isSelected
                      ? activeDayBg
                      : 'text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

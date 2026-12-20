import React, { useEffect, useState } from 'react';
import { ArrowLeft, UserMinus, X } from 'lucide-react';
import { getMonthMetaFromIso, getTodayIST2026 } from '../utils/calendar2026';
import { playTapSound } from '../utils/sound';

interface ResignModalProps {
  isOpen: boolean;
  employeeLabel: string;
  hasLinkedModules?: boolean;
  defaultDate?: string;
  onClose: () => void;
  onConfirm: (resignedDate: string, alsoResignLinked: boolean) => void;
}

export const ResignModal: React.FC<ResignModalProps> = ({
  isOpen,
  employeeLabel,
  hasLinkedModules = false,
  defaultDate,
  onClose,
  onConfirm,
}) => {
  const [resignedDate, setResignedDate] = useState(defaultDate || getTodayIST2026());
  const [alsoLinked, setAlsoLinked] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setResignedDate(defaultDate || getTodayIST2026());
      setAlsoLinked(true);
    }
  }, [isOpen, defaultDate]);

  if (!isOpen) return null;

  const monthMeta = getMonthMetaFromIso(resignedDate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(resignedDate, alsoLinked);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-teal-200">
        <div className="px-5 py-4 bg-teal-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div className="h-9 w-9 rounded-xl bg-teal-100 border border-teal-200 text-teal-800 flex items-center justify-center">
              <UserMinus className="h-4 w-4" />
            </div>
            <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
              Move to Old Employees?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-sm text-slate-700">
            Archiving <span className="font-bold text-[#0F172A]">{employeeLabel}</span> to{' '}
            <span className="font-bold text-teal-800">Old Employees Archive</span>.
          </p>

          <div>
            <label className="block text-xs font-semibold text-teal-800 uppercase tracking-wider mb-1.5">
              Resignation Date (2026)
            </label>
            <input
              type="date"
              min="2026-01-01"
              max="2026-12-31"
              required
              value={resignedDate}
              onChange={(e) => setResignedDate(e.target.value)}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
            <p className="mt-1.5 text-xs text-slate-600">
              Month-locked rule: Totals through{' '}
              <span className="font-semibold text-teal-800">{monthMeta.fullName} 2026</span> stay intact
              in Grand Totals. Starting the month after, they disappear from active rosters.
            </p>
          </div>

          {hasLinkedModules && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl glass-subcard cursor-pointer">
              <input
                type="checkbox"
                checked={alsoLinked}
                onChange={(e) => setAlsoLinked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span className="text-xs text-slate-700">
                Also mark linked Staff Profile / Attendance / Daily Earnings / Editors records for this Staff ID
                as resigned from {monthMeta.shortName} 2026.
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 cursor-pointer"
            >
              Confirm Resignation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

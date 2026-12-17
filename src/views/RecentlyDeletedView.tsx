import React from 'react';
import { RotateCcw, ShieldAlert, Trash2 } from 'lucide-react';
import { RecentlyDeletedItem } from '../types';
import { formatDateTimeIST, formatReadableDate } from '../utils/calendar2026';
import { formatINR } from '../utils/format';

interface RecentlyDeletedViewProps {
  items: RecentlyDeletedItem[];
  onRestore: (deleteId: string) => void;
  onDeleteForever: (item: RecentlyDeletedItem) => void;
}

export const RecentlyDeletedView: React.FC<RecentlyDeletedViewProps> = ({
  items,
  onRestore,
  onDeleteForever,
}) => {
  return (
    <div className="space-y-5">
      <div className="glass-accent-magenta rounded-2xl p-5 flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-rose-100 border border-rose-200 text-rose-800 flex items-center justify-center shrink-0">
          <Trash2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-rose-950">
            RECENTLY DELETED (RECOVERY VAULT)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Every password-deleted record (including Staff Personal Details &amp; Staff Attendance) is safely
            held here. Click <strong>Restore</strong> to put it back on its exact original date and
            recalculate all totals, or <strong>Delete Forever</strong> (requires admin password a second
            time).
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="text-[#0F172A] font-semibold">Recently Deleted is empty.</p>
          <p className="text-sm text-slate-600 mt-1">
            Deleted employees, staff profiles, daily earnings, incentives, attendance marks, and payouts
            appear here for safe recovery.
          </p>
        </div>
      ) : (
        <div className="glass-card rounded-2xl divide-y divide-slate-200 overflow-hidden">
          {items.map((item) => (
            <div
              key={item.deleteId}
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 border border-sky-200 text-sky-800">
                    {item.category}
                  </span>
                  {item.recordDate && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                      Record Date: {formatReadableDate(item.recordDate)} ({item.recordDate})
                    </span>
                  )}
                  {typeof item.amount === 'number' && item.amount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200 tabular-nums">
                      {item.category === 'Daily Video Count' || item.category === 'Editor'
                        ? `${item.amount} ${item.amount === 1 ? 'video' : 'videos'}`
                        : formatINR(item.amount)}
                    </span>
                  )}
                </div>

                <div className="text-sm font-bold text-[#0F172A] truncate">{item.label}</div>

                <div className="text-xs text-slate-500">
                  Deleted on {formatDateTimeIST(item.deletedAt)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onRestore(item.deleteId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteForever(item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Delete Forever
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Wallet, X } from 'lucide-react';
import { EarningsEmployee, SalaryPayout, StaffProfile } from '../types';
import { MONTHS_2026, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';
import { playSuccessChime, playTapSound } from '../utils/sound';

interface TakeSalaryModalProps {
  isOpen: boolean;
  initialEmployee?: EarningsEmployee | null;
  earningsRoster: EarningsEmployee[];
  staffById: Map<number, StaffProfile>;
  salaryPayouts: SalaryPayout[];
  getBalanceForEmployee: (employeeId: string) => {
    earnings: number;
    incentives: number;
    combined: number;
    taken: number;
    remaining: number;
  };
  defaultDate?: string;
  onClose: () => void;
  onSubmit: (input: {
    employeeId: string;
    date: string;
    salaryForMonth: string;
    amount: number;
    note: string;
  }) => void;
}

export const TakeSalaryModal: React.FC<TakeSalaryModalProps> = ({
  isOpen,
  initialEmployee,
  earningsRoster,
  salaryPayouts,
  getBalanceForEmployee,
  defaultDate,
  onClose,
  onSubmit,
}) => {
  const [employeeId, setEmployeeId] = useState('');
  const [date, setDate] = useState(defaultDate || getTodayIST2026());
  const [salaryForMonth, setSalaryForMonth] = useState((defaultDate || getTodayIST2026()).slice(0, 7));
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  // Compute paid amounts per 2026 month for the chosen employee
  const paidByMonth = useMemo(() => {
    const map = new Map<string, number>();
    if (!employeeId) return map;
    for (const p of salaryPayouts) {
      if (p.employeeId !== employeeId) continue;
      const mKey = p.salaryForMonth || p.date.slice(0, 7);
      map.set(mKey, (map.get(mKey) || 0) + p.amount);
    }
    return map;
  }, [employeeId, salaryPayouts]);

  // Determine automatic Next Salary Month suggestion when current active month is already paid
  const suggestedNextMonth = useMemo(() => {
    const activeMonthKey = (defaultDate || getTodayIST2026()).slice(0, 7);
    if (!paidByMonth.has(activeMonthKey)) return activeMonthKey;
    const idx = MONTHS_2026.findIndex((m) => m.key === activeMonthKey);
    for (let i = idx + 1; i < MONTHS_2026.length; i++) {
      if (!paidByMonth.has(MONTHS_2026[i].key)) return MONTHS_2026[i].key;
    }
    return activeMonthKey;
  }, [defaultDate, paidByMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const nextEmpId = initialEmployee?.id || earningsRoster[0]?.id || '';
    const baseDate = defaultDate || getTodayIST2026();
    setEmployeeId(nextEmpId);
    setDate(baseDate);
    setAmount('');
    setNote('');
    setError('');
  }, [isOpen, initialEmployee, earningsRoster, defaultDate]);

  useEffect(() => {
    if (!isOpen || !employeeId) return;
    setSalaryForMonth(suggestedNextMonth);
  }, [isOpen, employeeId, suggestedNextMonth]);

  if (!isOpen) return null;

  const currentBal = employeeId ? getBalanceForEmployee(employeeId) : null;
  const activeMonthKey = (defaultDate || getTodayIST2026()).slice(0, 7);
  const currentMonthAlreadyPaid = paidByMonth.has(activeMonthKey);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!employeeId) {
      setError('Please select an employee.');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid payout amount greater than ₹0.');
      return;
    }
    if (!date || date < '2026-01-01' || date > '2026-12-31') {
      setError('Please choose a valid 2026 date.');
      return;
    }
    playSuccessChime();
    onSubmit({ employeeId, date, salaryForMonth, amount: amt, note });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-lg overflow-hidden border border-rose-200">
        <div className="px-5 py-4 bg-rose-50 border-b border-slate-200 flex items-center justify-between">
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
            <div className="h-9 w-9 rounded-xl bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
            <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
              Record Salary Taken / Payout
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

        <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Employee *</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              disabled={Boolean(initialEmployee)}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm disabled:opacity-65"
            >
              {earningsRoster.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.staffId ? `ID #${emp.staffId} — ` : ''}
                  {formatEmployeeDisplayName(emp.fullName, emp.nickname)}
                </option>
              ))}
            </select>
          </div>

          {currentBal && (
            <div className="p-3 rounded-xl glass-subcard grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Earned</div>
                <div className="text-xs font-bold text-[#0F172A] tabular-nums">
                  {formatINR(currentBal.combined)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Taken</div>
                <div className="text-xs font-bold text-rose-700 tabular-nums">
                  {formatINR(currentBal.taken)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Due</div>
                <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                  {formatINR(currentBal.remaining)}
                </div>
              </div>
            </div>
          )}

          {/* Salary For Month Selector + Automatic Next-Month Cycle Pills */}
          <div className="p-3 rounded-xl glass-subcard space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0F172A]">Salary For Month *</label>
              {currentMonthAlreadyPaid && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  {MONTHS_2026.find((m) => m.key === activeMonthKey)?.shortName} Paid — Next Cycle Ready
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
              {MONTHS_2026.map((m) => {
                const isSelected = salaryForMonth === m.key;
                const paidAmt = paidByMonth.get(m.key) || 0;
                const isSuggested = currentMonthAlreadyPaid && m.key === suggestedNextMonth;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSalaryForMonth(m.key)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : isSuggested
                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                        : paidAmt > 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div>{m.shortName}</div>
                    {paidAmt > 0 && (
                      <div
                        className={`text-[9px] tabular-nums ${
                          isSelected ? 'text-rose-100' : 'text-emerald-700'
                        }`}
                      >
                        Paid
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exact Date Taken *
              </label>
              <input
                type="date"
                min="2026-01-01"
                max="2026-12-31"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount Taken (₹) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={1}
                step={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 2000"
                className="glass-input w-full px-3 py-2.5 rounded-xl text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Note / Payment Mode (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Cash advance, PhonePe, Dec settlement"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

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
              data-sound="custom"
              className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
            >
              Record Payout
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

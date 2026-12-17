import React, { useMemo, useState } from 'react';
import { Calendar, Plus, Receipt, Search, Trash2, UserCheck, Wallet } from 'lucide-react';
import { DateNav2026 } from '../components/DateNav2026';
import { EmployeeBadge } from '../components/EmployeeBadge';
import {
  EarningsEmployee,
  ExpenseCategory,
  ExpenseRecord,
  StaffProfile,
} from '../types';
import { getMonthMetaFromIso, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName, formatINR } from '../utils/format';

interface ExpensesViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  expenses: ExpenseRecord[];
  staffProfiles: StaffProfile[];
  staffById: Map<number, StaffProfile>;
  earningsRoster: EarningsEmployee[];
  onAddExpense: (input: {
    date: string;
    category: ExpenseCategory;
    staffId: number | null;
    employeeId?: string;
    description: string;
    amount: number;
    paidBy: string;
  }) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Office',
  'Staff Advance',
  'Travel',
  'Equipment',
  'Food & Welfare',
  'Other',
];

const CATEGORY_BADGE: Record<ExpenseCategory, string> = {
  Office: 'bg-sky-50 text-sky-700 border-sky-200',
  'Staff Advance': 'bg-amber-50 text-amber-800 border-amber-200',
  Travel: 'bg-violet-50 text-violet-700 border-violet-200',
  Equipment: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Food & Welfare': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  selectedDate,
  onSelectDate,
  expenses,
  staffProfiles,
  staffById,
  earningsRoster,
  onAddExpense,
  onDeleteExpense,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ExpenseCategory>('ALL');
  const [date, setDate] = useState(selectedDate || getTodayIST2026());
  const [category, setCategory] = useState<ExpenseCategory>('Office');
  const [staffIdInput, setStaffIdInput] = useState<string>('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('Company Cash');
  const [formError, setFormError] = useState('');

  const monthMeta = getMonthMetaFromIso(selectedDate);
  const selectedMonthKey = monthMeta.key;

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const ex of expenses) {
      if (ex.date) set.add(ex.date);
    }
    return set;
  }, [expenses]);

  const activeStaff = useMemo(
    () => staffProfiles.filter((s) => s.status === 'active').sort((a, b) => a.id - b.id),
    [staffProfiles]
  );

  const summary = useMemo(() => {
    let selectedDayTotal = 0;
    let selectedMonthTotal = 0;
    let yearTotal = 0;
    let staffDeductionTotal = 0;

    for (const ex of expenses) {
      const amt = Number(ex.amount) || 0;
      yearTotal += amt;
      if (ex.date === selectedDate) selectedDayTotal += amt;
      if (ex.date.startsWith(selectedMonthKey)) {
        selectedMonthTotal += amt;
        if (ex.staffId != null || ex.category === 'Staff Advance') {
          staffDeductionTotal += amt;
        }
      }
    }
    return { selectedDayTotal, selectedMonthTotal, yearTotal, staffDeductionTotal };
  }, [expenses, selectedDate, selectedMonthKey]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((ex) => {
        if (categoryFilter !== 'ALL' && ex.category !== categoryFilter) return false;
        if (!q) return true;
        const staff = ex.staffId != null ? staffById.get(ex.staffId) : undefined;
        return (
          ex.description.toLowerCase().includes(q) ||
          ex.category.toLowerCase().includes(q) ||
          ex.paidBy.toLowerCase().includes(q) ||
          ex.date.includes(q) ||
          (staff &&
            (staff.fullName.toLowerCase().includes(q) ||
              staff.nickname.toLowerCase().includes(q) ||
              String(staff.id) === q))
        );
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [expenses, categoryFilter, search, staffById]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Enter a valid expense amount greater than ₹0.');
      return;
    }
    if (!description.trim()) {
      setFormError('Please enter an expense description.');
      return;
    }

    const parsedStaffId = staffIdInput.trim() ? parseInt(staffIdInput, 10) : null;
    const matchedEarningsEmp =
      parsedStaffId != null
        ? earningsRoster.find((emp) => emp.staffId === parsedStaffId)
        : undefined;

    onAddExpense({
      date: date || selectedDate,
      category,
      staffId: Number.isFinite(parsedStaffId as number) ? parsedStaffId : null,
      employeeId: matchedEarningsEmp?.id,
      description: description.trim(),
      amount: Math.round(numericAmount * 100) / 100,
      paidBy: paidBy.trim() || 'Company Cash',
    });

    setDescription('');
    setAmount('');
    setFormError('');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Receipt className="h-6 w-6 text-rose-600" />
            Expenses &amp; Staff Advances Tracker
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Track daily office expenses &amp; staff advances (automatically included as deductions on
            employee Pay Slips).
          </p>
        </div>
      </div>

      {/* Interactive 2026 Date Bar */}
      <DateNav2026
        selectedDate={selectedDate}
        onSelectDate={(iso) => {
          onSelectDate(iso);
          setDate(iso);
        }}
        loggedDates={loggedDates}
        dotColorClass="bg-rose-500"
        accentLabel="Expense Logged"
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-card rounded-2xl p-4 bg-rose-50/70 border border-rose-200">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Selected Date ({selectedDate})
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
            {formatINR(summary.selectedDayTotal)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 bg-amber-50/70 border border-amber-200">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            {monthMeta.shortName} 2026 Total Expenses
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
            {formatINR(summary.selectedMonthTotal)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 bg-sky-50/70 border border-sky-200">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            {monthMeta.shortName} Staff Deductions / Advances
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
            {formatINR(summary.staffDeductionTotal)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 bg-violet-50/70 border border-violet-200">
          <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
            2026 Grand Total Expenses
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
            {formatINR(summary.yearTotal)}
          </div>
        </div>
      </div>

      {/* Add New Expense Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base flex items-center gap-2">
            <Wallet className="h-4 w-4 text-rose-600" />
            Add Expense / Staff Advance Entry
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            Syncs live across all devices
          </span>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              Date (2026)
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                min="2026-01-01"
                max="2026-12-31"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="glass-input w-full pl-8 pr-2.5 py-2 rounded-xl text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              Link Staff ID (Optional)
            </label>
            <select
              value={staffIdInput}
              onChange={(e) => setStaffIdInput(e.target.value)}
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="">General / No Staff</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  ID #{s.id} — {formatEmployeeDisplayName(s.fullName, s.nickname)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              Description *
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setFormError('');
              }}
              placeholder="e.g., Tea & Snacks, Camera Stand, Staff Advance..."
              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              Amount (₹) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setFormError('');
              }}
              placeholder="0"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 max-w-xs w-full">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 shrink-0">
              Paid By:
            </span>
            <input
              type="text"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              placeholder="Company Cash / UPI"
              className="glass-input flex-1 px-3 py-1.5 rounded-xl text-xs"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-bold hover:bg-rose-700 shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Record Expense
          </button>
        </div>
      </form>

      {/* Filter + Expenses Table */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expense description, staff name, date..."
            className="glass-input w-full pl-10 pr-4 py-2 rounded-xl text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            All ({expenses.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden">
        {filteredExpenses.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            No expense records found matching your filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredExpenses.map((ex) => {
              const linkedStaff = ex.staffId != null ? staffById.get(ex.staffId) : undefined;
              return (
                <div
                  key={ex.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#0F172A] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md tabular-nums">
                        {ex.date}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          CATEGORY_BADGE[ex.category] || CATEGORY_BADGE.Other
                        }`}
                      >
                        {ex.category}
                      </span>
                      {linkedStaff && (
                        <EmployeeBadge
                          fullName={linkedStaff.fullName}
                          nickname={linkedStaff.nickname}
                          staffId={linkedStaff.id}
                          staffProfile={linkedStaff}
                          colorHex={linkedStaff.colorHex}
                          size="sm"
                        />
                      )}
                      {ex.staffId != null && !linkedStaff && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          <UserCheck className="h-3 w-3" />
                          Staff ID #{ex.staffId}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A]">{ex.description}</div>
                    <div className="text-[11px] text-slate-500">Paid via: {ex.paidBy}</div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-base sm:text-lg font-extrabold text-rose-700 tabular-nums">
                      {formatINR(ex.amount)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(ex.id)}
                      title="Delete Expense (Password Required)"
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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

import React, { useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { playAlertTone, playSuccessChime, unlockAudioContext } from '../utils/sound';

export const ADMIN_ACCESS_NO = '108';
export const ADMIN_SESSION_KEY = 'wb_admin_unlocked_108_v1';

interface AdminAccessGateProps {
  onUnlock: () => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({ onUnlock }) => {
  const [adminNo, setAdminNo] = useState('');
  const [error, setError] = useState('');

  const completeUnlock = () => {
    unlockAudioContext();
    playSuccessChime();
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onUnlock();
  };

  const handleChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 12);
    setAdminNo(clean);
    if (error) setError('');
    // Auto-unlock smoothly as soon as Admin No "108" is typed
    if (clean === ADMIN_ACCESS_NO) {
      completeUnlock();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioContext();
    if (adminNo.trim() === ADMIN_ACCESS_NO) {
      completeUnlock();
      return;
    }
    playAlertTone();
    setError('Incorrect Admin No. Enter valid Admin No to unlock.');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 text-[#0F172A]">
      <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 shadow-xl">
        {/* Top Clean Light Header */}
        <div className="px-6 py-6 bg-slate-50 border-b border-slate-200 text-center space-y-3">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shadow-sm">
            <ShieldCheck className="h-7 w-7 text-sky-700" />
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
              WORLDBUILDING PAYMENTS — ADMIN ACCESS
            </h1>
            <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase mt-1">
              EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-MODE CAMERA ATTENDANCE &amp; HR RECORDS
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-700">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              Multi-Device 2026 Workspace locked for authorized access only. Enter your Admin No to
              connect live cloud records.
            </span>
          </div>

          <div>
            <label
              htmlFor="admin-no-input"
              className="block text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2"
            >
              Enter Admin No
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-no-input"
                type="password"
                inputMode="numeric"
                autoFocus
                autoComplete="off"
                value={adminNo}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="Enter Admin No..."
                className="glass-input w-full pl-10 pr-4 py-3 rounded-2xl text-base font-display font-bold tracking-[0.3em] text-center tabular-nums"
              />
            </div>

            {error && (
              <p className="mt-2.5 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-center">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            data-sound="custom"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-display font-bold text-white bg-slate-900 hover:bg-slate-800 shadow-sm cursor-pointer transition-all"
          >
            Unlock Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

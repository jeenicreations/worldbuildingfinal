import React, { useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { AccessRole } from '../types';
import { playAlertTone, playSuccessChime, unlockAudioContext } from '../utils/sound';

export const OWNER_ACCESS_CODE = 'nbk';
export const MANAGER_ACCESS_CODE = '108';
export const VAULT_ACCESS_CODE = 'ABHI1439999@TAMBi';

export const ADMIN_SESSION_KEY = 'wb_admin_unlocked_role_v3';

export function resolveAccessRoleFromCode(raw: string): AccessRole | null {
  const trimmed = raw.trim();
  if (trimmed === OWNER_ACCESS_CODE) return 'owner';
  if (trimmed === MANAGER_ACCESS_CODE) return 'manager';
  if (trimmed === VAULT_ACCESS_CODE) return 'vault';
  return null;
}

export function getSavedAccessRole(): AccessRole | null {
  try {
    const val = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (val === 'owner' || val === 'manager' || val === 'vault') return val;
    return null;
  } catch {
    return null;
  }
}

export function clearSavedAccessRole(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

interface AdminAccessGateProps {
  onUnlock: (role: AccessRole) => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({ onUnlock }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const completeUnlock = (role: AccessRole) => {
    unlockAudioContext();
    playSuccessChime();
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, role);
    } catch {
      // ignore storage errors
    }
    onUnlock(role);
  };

  const handleChange = (val: string) => {
    setPassword(val);
    if (error) setError('');
    const matched = resolveAccessRoleFromCode(val);
    if (matched) {
      completeUnlock(matched);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioContext();
    const matched = resolveAccessRoleFromCode(password);
    if (matched) {
      completeUnlock(matched);
      return;
    }
    playAlertTone();
    setError('Incorrect Access Password. Please enter valid credentials.');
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
              WORLDBUILDING PAYMENTS — ACCESS GATE
            </h1>
            <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase mt-1">
              EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-BRANCH GPS FACE-MATCH ATTENDANCE &amp; HR RECORDS
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-700">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              Multi-Device 2026 Workspace protected by Three-Tier Access Control. Enter your Access
              Password to unlock your authorized dashboard.
            </span>
          </div>

          <div>
            <label
              htmlFor="access-password-input"
              className="block text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2"
            >
              Enter Access Password
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="access-password-input"
                type="password"
                autoFocus
                autoComplete="off"
                value={password}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="Enter Access Password..."
                className="glass-input w-full pl-10 pr-4 py-3 rounded-2xl text-base font-display font-bold tracking-widest text-center"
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

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldAlert, X } from 'lucide-react';
import { ADMIN_DELETE_CODES } from '../store/useAppStore';
import { playAlertTone, playSuccessChime } from '../utils/sound';

interface PasswordModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  dangerPermanent?: boolean;
  onClose: () => void;
  onVerified: () => void;
}

export const PasswordModal: React.FC<PasswordModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm Delete',
  dangerPermanent = false,
  onClose,
  onVerified,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setError('');
      playAlertTone();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ADMIN_DELETE_CODES.includes(password.trim())) {
      playAlertTone();
      setError('Incorrect Password. Access Denied.');
      return;
    }
    setError('');
    playSuccessChime();
    onVerified();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-rose-200 shadow-2xl">
        <div
          className={`px-5 py-4 flex items-center justify-between border-b border-slate-200 ${
            dangerPermanent ? 'bg-rose-50' : 'bg-amber-50'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold bg-white text-[#0D0D0D] border border-gray-300 hover:bg-gray-100 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div
              className={`h-8 w-8 rounded-xl flex items-center justify-center border ${
                dangerPermanent
                  ? 'bg-rose-100 text-rose-700 border-rose-200'
                  : 'bg-amber-100 text-amber-700 border-amber-200'
              }`}
            >
              {dangerPermanent ? <ShieldAlert className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            </div>
            <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">{title}</h3>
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
          <p className="text-sm text-slate-700 leading-relaxed">{description}</p>

          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
              Security Password
            </label>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter Password"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums"
            />
            {error && (
              <p className="mt-2 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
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
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

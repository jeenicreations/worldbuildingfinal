import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Share, X } from 'lucide-react';
import {
  isRunningStandalonePwa,
  subscribePwaInstallState,
  triggerNativePwaInstall,
} from '../utils/pwaInstall';
import { playSuccessChime } from '../utils/sound';

interface DownloadAppButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  label?: string;
  className?: string;
}

export const DownloadAppButton: React.FC<DownloadAppButtonProps> = ({
  compact = false,
  fullWidth = false,
  label,
  className = '',
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [installedMsg, setInstalledMsg] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => subscribePwaInstallState(() => setTick((t) => t + 1)), []);

  const standalone = isRunningStandalonePwa();

  const handleClick = async () => {
    const res = await triggerNativePwaInstall();
    if (res === 'accepted') {
      playSuccessChime();
      setInstalledMsg('App installed! Open WORLDBUILDING PAYMENTS from your Home Screen.');
      return;
    }
    setModalOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-all ${
          compact
            ? 'px-3 py-1.5 rounded-full text-xs bg-[#0D0D0D] text-white hover:bg-neutral-800 border border-[#0D0D0D]'
            : 'px-4 py-2.5 rounded-2xl text-xs sm:text-sm bg-[#0D0D0D] text-white hover:bg-neutral-800 shadow-sm'
        } ${fullWidth ? 'w-full' : ''} ${className}`}
      >
        <img
          src="/icon-192.png"
          alt="WORLDBUILDING App DP"
          className={`${
            compact ? 'h-4 w-4 rounded-sm' : 'h-5 w-5 rounded-md'
          } object-cover border border-white/25 bg-black shrink-0`}
        />
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{standalone ? 'App Installed ✓' : label || 'Download App / MOD APK'}</span>
      </button>

      {installedMsg && (
        <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{installedMsg}</span>
        </div>
      )}

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 shadow-2xl text-[#0F172A]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-white border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/icon-192.png"
                    alt="WORLDBUILDING App DP"
                    className="h-9 w-9 rounded-xl object-contain border border-neutral-800 bg-black shrink-0"
                  />
                  <h3 className="font-display font-bold text-sm sm:text-base text-[#0D0D0D]">
                    Install WORLDBUILDING App (Android / iOS)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close install dialog"
                  className="p-1.5 rounded-lg text-neutral-500 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs sm:text-sm">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="font-extrabold text-[#0F172A]">Android Chrome (1-Tap Install):</div>
                  <p className="text-slate-600 leading-relaxed">
                    1. Tap browser menu <strong>⋮</strong> (top-right corner).
                    <br />
                    2. Tap <strong>&ldquo;Install App&rdquo;</strong> or{' '}
                    <strong>&ldquo;Add to Home screen&rdquo;</strong>.
                    <br />
                    3. Opens full-screen just like an APK without typing URLs!
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 space-y-1.5">
                  <div className="font-extrabold text-sky-950 flex items-center gap-1.5">
                    <Share className="h-4 w-4 text-sky-700" />
                    iPhone Safari (Add to Home Screen):
                  </div>
                  <p className="text-sky-900 leading-relaxed">
                    1. Tap the <strong>Share (↑)</strong> icon at the bottom of Safari.
                    <br />
                    2. Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white font-bold text-xs sm:text-sm hover:bg-slate-800 cursor-pointer"
                >
                  Got It ✓
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

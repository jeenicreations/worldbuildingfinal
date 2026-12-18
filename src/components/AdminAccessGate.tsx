import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Fingerprint,
  KeyRound,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { AccessRole, OldEmployeeRecord, StaffProfile } from '../types';
import {
  isAndroidMobile,
  isBiometricSecureOrigin,
  isInsideIframe,
  isOwnerBiometricReadyOnDevice,
  isWebAuthnSupported,
  verifyOwnerFingerprint,
} from '../utils/biometricAuth';
import { ensureFaceModelsLoaded, verifyLiveFaceAgainstReference } from '../utils/faceMatch';
import {
  playAlertTone,
  playKeekSound,
  playSuccessChime,
  playTapSound,
  unlockAudioContext,
} from '../utils/sound';
import { DownloadAppButton } from './DownloadAppButton';

export const OWNER_ACCESS_CODES = ['nbk', '369', '7989736006'] as const;
export const VAULT_ACCESS_CODE = 'ABHI1439999@TAMBi';
export const MANAGER_ALLOWED_IDS = [5, 17] as const;

export const ADMIN_SESSION_KEY = 'wb_admin_unlocked_role_v4';
export const MANAGER_STAFF_SESSION_KEY = 'wb_manager_staff_id_v4';

export function isOwnerAccessPassword(raw: string): boolean {
  const trimmed = raw.trim();
  return (OWNER_ACCESS_CODES as readonly string[]).includes(trimmed);
}

export function resolveAccessRoleFromCode(raw: string): AccessRole | null {
  const trimmed = raw.trim();
  if (isOwnerAccessPassword(trimmed)) return 'owner';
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

export function getSavedManagerStaffId(): number | null {
  try {
    const raw = sessionStorage.getItem(MANAGER_STAFF_SESSION_KEY);
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function clearSavedAccessRole(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    sessionStorage.removeItem(MANAGER_STAFF_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

interface AdminAccessGateProps {
  staffProfiles: StaffProfile[];
  oldEmployees: OldEmployeeRecord[];
  ownerBiometricEnabled?: boolean;
  onUnlock: (role: AccessRole, managerStaffId?: number) => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({
  staffProfiles,
  oldEmployees,
  ownerBiometricEnabled,
  onUnlock,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const [bioHintMessage, setBioHintMessage] = useState('');

  // Manager Face-Scan Modal (`#5` & `#17` ONLY)
  const [faceScanOpen, setFaceScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<'aligning' | 'matched'>('aligning');
  const [scanMessage, setScanMessage] = useState(
    'Align Manager face (Staff ID #5 or #17) inside frame'
  );
  const [cameraError, setCameraError] = useState('');
  const [streamReady, setStreamReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanBusyRef = useRef(false);
  const unlockedRef = useRef(false);

  const activeManagerCandidates = staffProfiles.filter((s) => {
    if (!(MANAGER_ALLOWED_IDS as readonly number[]).includes(s.id)) return false;
    if (s.status === 'resigned') return false;
    if (oldEmployees.some((o) => o.staffId === s.id)) return false;
    return Boolean(s.facePhoto && s.facePhoto.trim());
  });

  const completeUnlock = useCallback(
    (role: AccessRole, managerStaffId?: number) => {
      unlockAudioContext();
      if (role === 'manager') {
        playKeekSound();
      } else {
        playSuccessChime();
      }
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, role);
        if (managerStaffId) {
          sessionStorage.setItem(MANAGER_STAFF_SESSION_KEY, String(managerStaffId));
        } else {
          sessionStorage.removeItem(MANAGER_STAFF_SESSION_KEY);
        }
      } catch {
        // ignore storage errors
      }
      onUnlock(role, managerStaffId);
    },
    [onUnlock]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  }, []);

  const startManagerCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');
    setScanStatus('aligning');
    setScanMessage('Align Manager face (Staff ID #5 or #17) inside frame');
    unlockedRef.current = false;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable. Please open over HTTPS (Vercel) or localhost.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Camera permission denied. Allow camera to login.'
      );
    }
  }, [stopCamera]);

  const androidMobile = isAndroidMobile();
  const ownerFingerprintReady = isOwnerBiometricReadyOnDevice(ownerBiometricEnabled);
  const nonSecureOrIframe =
    typeof window !== 'undefined' && (!window.isSecureContext || isInsideIframe());

  const handleOwnerFingerprintUnlock = async () => {
    unlockAudioContext();
    playTapSound();
    if (!androidMobile || bioBusy) return;
    setError('');
    setBioHintMessage('');

    if (nonSecureOrIframe) {
      playAlertTone();
      setBioHintMessage(
        'Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.'
      );
      return;
    }

    if (!isBiometricSecureOrigin() || !isWebAuthnSupported()) {
      playAlertTone();
      setBioHintMessage(
        'Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.'
      );
      return;
    }

    if (!ownerFingerprintReady) {
      playAlertTone();
      setBioHintMessage(
        'First log in with your Owner password to verify and link your thumb on this device.'
      );
      return;
    }

    setBioBusy(true);
    try {
      const res = await verifyOwnerFingerprint();
      if (res.verified) {
        completeUnlock('owner');
        return;
      }
      playAlertTone();
      setBioHintMessage(res.message);
    } finally {
      setBioBusy(false);
    }
  };

  useEffect(() => {
    if (!faceScanOpen) {
      stopCamera();
      return;
    }
    void ensureFaceModelsLoaded().catch(() => undefined);
    void startManagerCamera();
    return () => stopCamera();
  }, [faceScanOpen, startManagerCamera, stopCamera]);

  // Continuous Red/Green Manager Face-Match loop strictly against active Staff #5 & #17
  useEffect(() => {
    if (!faceScanOpen || !streamReady || cameraError || activeManagerCandidates.length === 0) {
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (cancelled || scanBusyRef.current || unlockedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      scanBusyRef.current = true;
      try {
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 480;
        const scale = w > 240 ? 240 / w : 1;
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg', 0.55);

        for (const candidate of activeManagerCandidates) {
          const res = await verifyLiveFaceAgainstReference(
            jpeg,
            candidate.facePhoto,
            candidate.fullName
          );
          if (cancelled || unlockedRef.current) return;
          if (res.ok) {
            unlockedRef.current = true;
            setScanStatus('matched');
            setScanMessage(`Manager Verified ✓ ID #${candidate.id} — ${candidate.fullName}`);
            stopCamera();
            window.setTimeout(() => {
              if (!cancelled) {
                setFaceScanOpen(false);
                completeUnlock('manager', candidate.id);
              }
            }, 500);
            return;
          }
        }
        setScanStatus('aligning');
      } finally {
        scanBusyRef.current = false;
      }
    }, 850);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [faceScanOpen, streamReady, cameraError, activeManagerCandidates, stopCamera, completeUnlock]);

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
    setError('Incorrect Password. Access Denied.');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-2.5 sm:p-4 text-[#0D0D0D]">
      <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden border border-gray-200 shadow-xl">
        {/* Top CRED Clean White & Black Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-white border-b border-gray-200 text-center space-y-1.5">
          <div className="h-10 w-10 sm:h-12 sm:w-12 mx-auto rounded-2xl bg-[#0D0D0D] text-white flex items-center justify-center shadow-sm">
            <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-sm sm:text-xl font-extrabold text-[#0D0D0D] tracking-tight">
              WORLDBUILDING PAYMENTS — ACCESS GATE
            </h1>
            <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-neutral-600 uppercase mt-0.5 line-clamp-2">
              EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO &amp; LEAD LOG, DUAL-BRANCH GPS FACE-MATCH ATTENDANCE &amp; HR RECORDS
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-2.5 sm:space-y-3.5">
          <div className="p-2 rounded-xl bg-[#F8F9FA] border border-gray-200 flex items-center gap-2 text-[11px] sm:text-xs text-neutral-700">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              {androidMobile ? (
                <>
                  Protected Access: Enter password, scan Manager face (#5 &amp; #17), or use{' '}
                  <strong>Owner Thumb / Fingerprint</strong>.
                </>
              ) : (
                <>
                  Protected Access: Enter password or use{' '}
                  <strong>Manager Face-Scan Login</strong> (#5 &amp; #17).
                </>
              )}
            </span>
          </div>

          {/* 1. TOP — Password / PIN Input Box */}
          <div>
            <label
              htmlFor="access-password-input"
              className="block text-xs font-bold text-[#0D0D0D] uppercase tracking-wider mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="access-password-input"
                type="password"
                autoFocus
                autoComplete="off"
                value={password}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="Enter Password"
                className="glass-input w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-2xl text-base font-display font-bold tracking-widest text-center"
              />
            </div>

            {error && (
              <p className="mt-2 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-center">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            data-sound="custom"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-2xl text-sm font-display font-bold text-white bg-[#0D0D0D] hover:bg-neutral-800 shadow-sm cursor-pointer transition-all"
          >
            Unlock Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="relative py-0.5 flex items-center">
            <div className="flex-1 border-t border-gray-200" />
            <span className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              BIOMETRIC ACCESS
            </span>
            <div className="flex-1 border-t border-gray-200" />
          </div>

          {/* 2. MIDDLE — Manager Face-Scan Login Button */}
          <button
            type="button"
            onClick={() => setFaceScanOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-2xl text-sm font-display font-bold bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100 cursor-pointer transition-all"
          >
            <ScanFace className="h-4 w-4 text-emerald-700" />
            Manager Face-Scan Login (#5 &amp; #17)
          </button>

          {/* 3. BOTTOM — Owner Thumb / Fingerprint Verification Button (Android Mobile ONLY) */}
          {androidMobile && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleOwnerFingerprintUnlock}
                disabled={bioBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-display font-bold bg-[#0D0D0D] text-white border border-[#0D0D0D] hover:bg-neutral-800 active:scale-[0.99] shadow-sm cursor-pointer transition-all disabled:opacity-60"
              >
                <Fingerprint className="h-5 w-5 text-white shrink-0" />
                {bioBusy
                  ? 'Verifying Thumb / Fingerprint...'
                  : 'Unlock with Thumb / Fingerprint'}
              </button>

              {bioHintMessage ? (
                <p className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-center break-words">
                  {bioHintMessage}
                </p>
              ) : nonSecureOrIframe ? (
                <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-center">
                  Open your live Vercel link directly in Chrome/Safari to enable Fingerprint.
                </p>
              ) : (
                <p className="text-[11px] font-medium text-neutral-500 text-center">
                  {ownerFingerprintReady
                    ? 'Thumb linked on this Android phone — tap to unlock Owner Dashboard.'
                    : 'Supports in-display, rear & side fingerprint sensors on Android.'}
                </p>
              )}
            </div>
          )}

          <div className="pt-1 border-t border-gray-200">
            <DownloadAppButton fullWidth />
          </div>
        </form>
      </div>

      {/* Diagnostic Toast for WebAuthn Errors on Login Screen (Android Mobile ONLY) */}
      {androidMobile && bioHintMessage && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-rose-700 text-white border border-rose-600 shadow-xl text-xs sm:text-sm font-bold max-w-md"
        >
          <AlertTriangle className="h-5 w-5 text-white shrink-0" />
          <span className="break-words">{bioHintMessage}</span>
          <button
            type="button"
            onClick={() => setBioHintMessage('')}
            aria-label="Close alert"
            className="ml-auto p-1 rounded-lg text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Full-Screen Manager Face-Scan Modal (IDs #5 & #17 ONLY) */}
      {faceScanOpen && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col w-screen h-[100dvh] overflow-hidden text-[#0F172A]">
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 bg-emerald-50 flex items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#0F172A] flex items-center gap-2">
                <ScanFace className="h-5 w-5 text-emerald-700" />
                Manager Face-Scan Login (Strictly Staff ID #5 &amp; #17)
              </h2>
              <p className="text-xs text-slate-600">
                Front Selfie Camera verifies live face against active HR photos for ID #5 or ID #17.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setFaceScanOpen(false);
              }}
              aria-label="Close Manager Scanner"
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {activeManagerCandidates.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="max-w-md space-y-3 bg-rose-50 border border-rose-200 rounded-3xl p-6">
                <AlertTriangle className="h-10 w-10 text-rose-600 mx-auto" />
                <h3 className="font-bold text-base text-rose-950">
                  No Active Manager Reference Photos Found
                </h3>
                <p className="text-xs text-rose-900 leading-relaxed">
                  Manager Face-Scan strictly allows active Staff ID #5 or Staff ID #17 with an
                  uploaded HR Face Photo. Please log in with an Owner password to enroll or sync
                  Staff #5 / #17 first.
                </p>
                <button
                  type="button"
                  onClick={() => setFaceScanOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            </div>
          ) : (
            <div className="relative flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
              {cameraError ? (
                <div className="p-6 text-center text-white space-y-3 max-w-md bg-slate-900/90 rounded-2xl border border-slate-700 m-4">
                  <AlertTriangle className="h-10 w-10 text-amber-300 mx-auto" />
                  <p className="text-sm">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => void startManagerCamera()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Camera
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    onLoadedMetadata={() => {
                      videoRef.current
                        ?.play()
                        .then(() => setStreamReady(true))
                        .catch(() => setStreamReady(true));
                    }}
                    className="h-full w-full object-cover -scale-x-100"
                  />
                  {!streamReady && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-white text-sm font-semibold">
                      Starting Front Selfie Camera...
                    </div>
                  )}
                  {streamReady && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                      <div
                        className={`w-64 h-80 sm:w-80 sm:h-96 rounded-[44%] border-4 transition-all duration-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] flex items-end justify-center pb-4 ${
                          scanStatus === 'matched'
                            ? 'border-emerald-400 ring-4 ring-emerald-500/45'
                            : 'border-red-500 ring-4 ring-red-500/35'
                        }`}
                      >
                        <span
                          className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-sm ${
                            scanStatus === 'matched'
                              ? 'bg-emerald-500 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {scanMessage}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

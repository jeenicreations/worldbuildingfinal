import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  KeyRound,
  Loader2,
  RefreshCw,
  ScanFace,
  Sparkles,
  X,
} from 'lucide-react';
import { AccessRole, OldEmployeeRecord, StaffProfile } from '../types';
import { ensureFaceModelsLoaded, verifyLiveFaceAgainstReference } from '../utils/faceMatch';
import {
  playAlertTone,
  playKeekSound,
  playSuccessChime,
  unlockAudioContext,
} from '../utils/sound';
import { DownloadAppButton } from './DownloadAppButton';

export const OWNER_ACCESS_CODES = ['99080'] as const;
export const MANAGER_ACCESS_CODES = ['369'] as const;
export const VAULT_ACCESS_CODE = 'ABHI1439999@TAMBi';
export const MANAGER_ALLOWED_IDS = [1, 2] as const;

export const ADMIN_SESSION_KEY = 'wb_admin_unlocked_role_v5';
export const MANAGER_STAFF_SESSION_KEY = 'wb_manager_staff_id_v5';

export function isOwnerAccessPassword(raw: string): boolean {
  const trimmed = raw.trim();
  return (OWNER_ACCESS_CODES as readonly string[]).includes(trimmed);
}

export function resolveAccessRoleFromCode(raw: string): AccessRole | null {
  const trimmed = raw.trim();
  if (isOwnerAccessPassword(trimmed)) return 'owner';
  if ((MANAGER_ACCESS_CODES as readonly string[]).includes(trimmed)) return 'manager';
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
  onUnlock: (role: AccessRole, managerStaffId?: number) => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({
  staffProfiles,
  oldEmployees,
  onUnlock,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Manager Face-Scan Modal (`#1 CEO` & `#2 Manager` ONLY)
  const [faceScanOpen, setFaceScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<'aligning' | 'matched'>('aligning');
  const [scanMessage, setScanMessage] = useState(
    'Align CEO (ID #1) or Manager (ID #2) face inside frame'
  );
  const [cameraError, setCameraError] = useState('');
  const [streamReady, setStreamReady] = useState(false);
  const [modelsInitializing, setModelsInitializing] = useState(false);
  const [modelsError, setModelsError] = useState('');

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
    setScanMessage('Align CEO (ID #1) or Manager (ID #2) face inside frame');
    unlockedRef.current = false;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable. Please open over HTTPS (Vercel) or localhost.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
      } catch (constraintErr) {
        const errName = constraintErr instanceof Error ? constraintErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw constraintErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
            ? 'Camera permission denied. Allow camera access in browser settings and tap Retry Camera.'
            : err.message
          : 'Camera permission denied. Allow camera to login.'
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!faceScanOpen) {
      stopCamera();
      setModelsError('');
      setModelsInitializing(false);
      return;
    }
    setModelsInitializing(true);
    setModelsError('');
    void ensureFaceModelsLoaded()
      .then((res) => {
        if (!res.loaded) {
          setModelsError(
            res.errorMessage ||
              'Face AI models timed out. Tap Retry Camera or unlock using Password.'
          );
        }
      })
      .finally(() => setModelsInitializing(false));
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
            candidate.fullName,
            { allowModelFallback: false }
          );
          if (cancelled || unlockedRef.current) return;
          if (res.reason === 'model-error') {
            setModelsError(res.message);
            setScanStatus('aligning');
            return;
          }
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
        {/* Top CRED Clean White & Black Header with WORLDBUILDING Brand Image */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-white border-b border-gray-200 text-center space-y-2">
          <div className="w-48 h-16 mx-auto rounded-2xl bg-black border border-neutral-800 overflow-hidden shadow-sm flex items-center justify-center">
            <img
              src="/worldbuilding-logo.jpg"
              alt="WORLDBUILDING"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h1 className="font-display text-sm sm:text-xl font-extrabold text-[#0D0D0D] tracking-tight">
              WORLDBUILDING PAYMENTS — ACCESS GATE
            </h1>
            <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-neutral-600 uppercase mt-0.5 line-clamp-2">
              EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO &amp; GOOGLE DATA, STAFF WORKING DATA &amp; RECORDS
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-2.5 sm:space-y-3.5">
          <div className="p-2 rounded-xl bg-[#F8F9FA] border border-gray-200 flex items-center gap-2 text-[11px] sm:text-xs text-neutral-700">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              Protected Access: Enter password or use{' '}
              <strong>CEO / Manager Face-Scan Login</strong> (ID #1 &amp; #2).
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

          {/* 2. CEO / Manager Face-Scan Login Button */}
          <button
            type="button"
            onClick={() => setFaceScanOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-2xl text-sm font-display font-bold bg-[#16A34A] text-white border border-[#16A34A] hover:bg-green-700 cursor-pointer transition-all"
          >
            <ScanFace className="h-4 w-4 text-white" />
            CEO &amp; Manager Face-Scan Login (ID #1 &amp; #2)
          </button>

          <div className="pt-1 border-t border-gray-200">
            <DownloadAppButton fullWidth />
          </div>
        </form>
      </div>

      {/* Full-Screen Manager Face-Scan Modal (IDs #5 & #17 ONLY) */}
      {faceScanOpen && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col w-screen h-[100dvh] overflow-hidden text-[#0F172A]">
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 bg-emerald-50 flex items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#0F172A] flex items-center gap-2">
                <ScanFace className="h-5 w-5 text-emerald-700" />
                CEO &amp; Manager Face-Scan Login (ID #1 &amp; #2)
              </h2>
              <p className="text-xs text-slate-600">
                Front Selfie Camera verifies live face against active staff photos for ID #1 (CEO) or ID #2 (Manager).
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
                  Face-Scan login allows active Staff ID #1 (CEO) or Staff ID #2 (Manager) with an
                  uploaded Face Photo. Please log in with Owner password to enroll or sync ID #1 / #2 first.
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
                  {(!streamReady || modelsInitializing) && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/80 text-white text-sm font-semibold px-4 text-center z-10">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                      <span>
                        {!streamReady
                          ? 'Starting Front Selfie Camera...'
                          : 'Loading Manager Face AI Models...'}
                      </span>
                    </div>
                  )}
                  {modelsError && (
                    <div className="absolute top-4 left-4 right-4 max-w-md mx-auto z-20 p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center justify-between gap-2 shadow-lg">
                      <span>{modelsError}</span>
                      <button
                        type="button"
                        onClick={() => void startManagerCamera()}
                        className="px-2.5 py-1 rounded-lg bg-rose-700 text-white shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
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

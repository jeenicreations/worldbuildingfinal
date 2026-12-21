import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SwitchCamera,
  X,
} from 'lucide-react';
import { AppSettings, AttendanceGpsPing } from '../types';
import { formatISTTimeOnly } from '../utils/calendar2026';
import { ensureFaceModelsLoaded, verifyLiveFaceAgainstReference } from '../utils/faceMatch';
import { getCurrentPositionPromise, verifyInsideOfficeRadius } from '../utils/gps';
import { playAlertTone, playKeekSound, playShutterSound, playSuccessChime } from '../utils/sound';

export type CameraCaptureMode = 'check-in' | 'check-out';

interface LiveCameraModalProps {
  isOpen: boolean;
  mode: CameraCaptureMode;
  staffLabel: string;
  employeeName: string;
  isoDate: string;
  referenceFacePhoto?: string;
  defaultFacingMode?: 'user' | 'environment';
  lockFacingMode?: boolean;
  requireGps?: boolean;
  settings?: AppSettings;
  onClose: () => void;
  onConfirmCapture: (photoDataUrl: string, capturedAt: Date, gps?: AttendanceGpsPing) => void;
}

export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  isOpen,
  mode,
  staffLabel,
  employeeName,
  isoDate,
  referenceFacePhoto = '',
  defaultFacingMode = 'environment',
  lockFacingMode = false,
  requireGps = false,
  settings,
  onClose,
  onConfirmCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [activeFacingMode, setActiveFacingMode] = useState<'user' | 'environment'>(
    defaultFacingMode
  );
  const [capturedPhoto, setCapturedPhoto] = useState<string>('');
  const [capturedAt, setCapturedAt] = useState<Date | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [streamReady, setStreamReady] = useState<boolean>(false);

  // Face verification state
  const [modelsInitializing, setModelsInitializing] = useState<boolean>(false);
  const [faceVerifying, setFaceVerifying] = useState<boolean>(false);
  const [faceVerifiedOk, setFaceVerifiedOk] = useState<boolean>(false);
  const [faceVerifyMessage, setFaceVerifyMessage] = useState<string>('');

  // GPS geofencing state
  const [gpsChecking, setGpsChecking] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string>('');
  const [gpsPing, setGpsPing] = useState<AttendanceGpsPing | null>(null);
  const [gpsAllowed, setGpsAllowed] = useState<boolean>(!requireGps);
  const [liveScanStatus, setLiveScanStatus] = useState<'aligning' | 'matched'>('aligning');
  const scanBusyRef = useRef<boolean>(false);
  const autoCapturedRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setActiveFacingMode(defaultFacingMode);
    }
  }, [isOpen, defaultFacingMode]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  }, []);

  const checkGpsLocation = useCallback(async () => {
    if (!requireGps || !settings) {
      setGpsAllowed(true);
      setGpsError('');
      return;
    }
    setGpsChecking(true);
    setGpsError('');
    try {
      const coords = await getCurrentPositionPromise();
      const check = verifyInsideOfficeRadius(coords.lat, coords.lng, settings, coords.accuracy);
      const ping: AttendanceGpsPing = {
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        distanceMeters: check.distanceMeters,
        insideOffice: check.allowed,
        branchLabel: check.branchLabel,
        recordedAt: new Date().toISOString(),
      };
      setGpsPing(ping);
      if (check.allowed) {
        setGpsAllowed(true);
        setGpsError('');
      } else {
        setGpsAllowed(false);
        setGpsError(check.message);
      }
    } catch (err) {
      setGpsAllowed(false);
      setGpsPing(null);
      setGpsError(
        err instanceof Error
          ? err.message
          : 'GPS check failed. Enable Location Services to mark attendance.'
      );
    } finally {
      setGpsChecking(false);
    }
  }, [requireGps, settings]);

  const startCamera = useCallback(
    async (facingMode: 'user' | 'environment') => {
      stopStream();
      setCameraError('');
      setStreamReady(false);
      setIsStarting(true);

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setIsStarting(false);
        setCameraError(
          'Live camera requires a secure HTTPS page. Open the live Vercel HTTPS URL directly in Chrome or Safari.'
        );
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setIsStarting(false);
        setCameraError(
          'Live camera API (getUserMedia) is unavailable. Open this app directly over HTTPS in Chrome or Safari.'
        );
        return;
      }

      try {
        // Optional permission pre-check for instant guidance
        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
          try {
            const perm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            if (perm.state === 'denied') {
              throw new DOMException(
                'Camera permission is currently blocked in browser site settings.',
                'NotAllowedError'
              );
            }
          } catch (permErr) {
            if (permErr instanceof DOMException && permErr.name === 'NotAllowedError') {
              throw permErr;
            }
          }
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (constraintErr) {
          const errName = constraintErr instanceof Error ? constraintErr.name : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            throw constraintErr;
          }
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
              ? 'Camera permission is blocked. Tap the Lock / Site Settings icon in your Chrome or Safari address bar -> Permissions -> Allow Camera, then tap "Retry Camera".'
              : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError'
              ? 'No camera hardware was detected on this device. Connect a camera or switch to a phone.'
              : err.name === 'NotReadableError' || err.name === 'TrackStartError'
              ? 'Camera is in use by another app or tab. Close other camera apps and tap "Retry Camera".'
              : err.message
            : 'Unable to start live camera.';
        setCameraError(msg);
      } finally {
        setIsStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedPhoto('');
      setCapturedAt(null);
      setCameraError('');
      setFaceVerifying(false);
      setFaceVerifiedOk(false);
      setFaceVerifyMessage('');
      setGpsError('');
      setGpsPing(null);
      setGpsAllowed(!requireGps);
      setLiveScanStatus('aligning');
      autoCapturedRef.current = false;
      scanBusyRef.current = false;
      return;
    }

    setModelsInitializing(true);
    void ensureFaceModelsLoaded()
      .catch(() => undefined)
      .finally(() => setModelsInitializing(false));
    if (requireGps) {
      void checkGpsLocation();
    }

    if (!capturedPhoto) {
      void startCamera(activeFacingMode);
    }

    return () => {
      stopStream();
    };
  }, [isOpen, activeFacingMode, capturedPhoto, requireGps, startCamera, stopStream, checkGpsLocation]);

  // Continuous Red / Green Auto Face-Scan loop -> plays crisp "Keek" & auto-captures on match
  useEffect(() => {
    if (
      !isOpen ||
      !streamReady ||
      capturedPhoto ||
      cameraError ||
      !referenceFacePhoto ||
      !referenceFacePhoto.trim() ||
      (requireGps && (!gpsAllowed || gpsChecking))
    ) {
      return;
    }

    let cancelled = false;
    const scanTimer = window.setInterval(async () => {
      if (cancelled || scanBusyRef.current || autoCapturedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      scanBusyRef.current = true;
      try {
        const srcW = video.videoWidth || 640;
        const srcH = video.videoHeight || 480;
        const maxW = 200;
        const scale = srcW > maxW ? maxW / srcW : 1;
        canvas.width = Math.round(srcW * scale);
        canvas.height = Math.round(srcH * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.45);

        const res = await verifyLiveFaceAgainstReference(
          jpegDataUrl,
          referenceFacePhoto,
          employeeName
        );
        if (cancelled || autoCapturedRef.current) return;

        if (res.ok) {
          autoCapturedRef.current = true;
          setLiveScanStatus('matched');
          playKeekSound();
          const now = new Date();
          setCapturedPhoto(jpegDataUrl);
          setCapturedAt(now);
          setFaceVerifying(false);
          setFaceVerifiedOk(true);
          setFaceVerifyMessage(res.message);
          stopStream();
          window.setTimeout(() => {
            if (!cancelled) {
              onConfirmCapture(jpegDataUrl, now, gpsPing || undefined);
              onClose();
            }
          }, 550);
        } else {
          setLiveScanStatus('aligning');
        }
      } finally {
        scanBusyRef.current = false;
      }
    }, 800);

    return () => {
      cancelled = true;
      window.clearInterval(scanTimer);
    };
  }, [
    isOpen,
    streamReady,
    capturedPhoto,
    cameraError,
    referenceFacePhoto,
    employeeName,
    requireGps,
    gpsAllowed,
    gpsChecking,
    gpsPing,
    stopStream,
    onConfirmCapture,
    onClose,
  ]);

  if (!isOpen) return null;

  const missingHrReference = !referenceFacePhoto || !referenceFacePhoto.trim();

  const handleVideoLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    video
      .play()
      .then(() => setStreamReady(true))
      .catch(() => setStreamReady(true));
  };

  const handleCapturePhoto = async () => {
    if (missingHrReference) {
      playAlertTone();
      setFaceVerifiedOk(false);
      setFaceVerifyMessage('Please upload reference face photo in Staff Profile first');
      return;
    }
    if (requireGps && !gpsAllowed) {
      playAlertTone();
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const srcWidth = video.videoWidth || 640;
    const srcHeight = video.videoHeight || 480;
    const maxWidth = 200;
    const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;

    canvas.width = Math.round(srcWidth * scale);
    canvas.height = Math.round(srcHeight * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.45);

    playShutterSound();
    setCapturedPhoto(jpegDataUrl);
    setCapturedAt(new Date());
    stopStream();

    // Strict Face-Matching Verification against Staff Profile reference photo
    setFaceVerifying(true);
    setFaceVerifiedOk(false);
    setFaceVerifyMessage('Verifying live face against Staff Profile reference photo...');
    const res = await verifyLiveFaceAgainstReference(jpegDataUrl, referenceFacePhoto, employeeName);
    setFaceVerifying(false);
    setFaceVerifiedOk(res.ok);
    setFaceVerifyMessage(res.message);
    if (res.ok) {
      setLiveScanStatus('matched');
      playKeekSound();
    } else {
      setLiveScanStatus('aligning');
      playAlertTone();
    }
  };

  const handleFlipCamera = () => {
    setActiveFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleRetake = () => {
    setCapturedPhoto('');
    setCapturedAt(null);
    setCameraError('');
    setFaceVerifiedOk(false);
    setFaceVerifyMessage('');
  };

  const handleConfirmTick = () => {
    if (!capturedPhoto || !faceVerifiedOk) return;
    if (requireGps && !gpsAllowed) return;
    const confirmTime = capturedAt || new Date();
    playSuccessChime();
    stopStream();
    onConfirmCapture(capturedPhoto, confirmTime, gpsPing || undefined);
    onClose();
  };

  const handleClose = () => {
    stopStream();
    onClose();
  };

  const isCheckIn = mode === 'check-in';

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col w-screen h-[100dvh] overflow-hidden text-[#0F172A]">
      {/* Full-Screen Top Control Bar */}
      <div
        className={`px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 ${
          isCheckIn ? 'bg-emerald-50' : 'bg-sky-50'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Camera
              className={`h-4 w-4 shrink-0 ${isCheckIn ? 'text-emerald-700' : 'text-sky-700'}`}
            />
            <h3 className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
              {isCheckIn ? 'Full-Screen Check-In Camera' : 'Full-Screen Check-Out Camera'}
            </h3>
          </div>
          <p className="text-xs text-slate-600 truncate mt-0.5">
            {staffLabel} • {isoDate} • {activeFacingMode === 'user' ? 'Front Selfie Cam' : 'Rear Camera'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {requireGps && (
            <button
              type="button"
              onClick={() => void checkGpsLocation()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                gpsChecking
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : gpsAllowed
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              {gpsChecking
                ? 'GPS...'
                : gpsAllowed
                ? gpsPing
                  ? `${gpsPing.distanceMeters}m ✓`
                  : 'GPS OK'
                : 'Outside Office'}
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Camera"
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Warning Banners (Missing Reference Photo or Outside GPS Office) */}
      {(missingHrReference || (requireGps && gpsError)) && (
        <div className="px-4 sm:px-6 py-2.5 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-rose-900 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-700 shrink-0" />
            <span>
              {missingHrReference
                ? 'Please upload reference face photo in Staff Profile first'
                : gpsError}
            </span>
          </div>
          {requireGps && gpsError && !missingHrReference && (
            <button
              type="button"
              onClick={() => void checkGpsLocation()}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
            >
              Retry GPS
            </button>
          )}
        </div>
      )}

      {/* Full-Height Unobstructed Live Camera Viewport (Zero Half-Cut Framing) */}
      <div className="relative flex-1 bg-slate-950 overflow-hidden flex items-center justify-center">
        {capturedPhoto ? (
          <img
            src={capturedPhoto}
            alt="Captured Attendance Preview"
            className="h-full w-full object-cover"
          />
        ) : cameraError ? (
          <div className="p-6 text-center text-white space-y-3 max-w-md bg-slate-900/95 rounded-2xl border border-slate-700 m-4 shadow-2xl">
            <AlertTriangle className="h-10 w-10 text-amber-300 mx-auto" />
            <p className="text-sm font-semibold text-white leading-relaxed">{cameraError}</p>
            <div className="text-[11px] text-slate-300 text-left bg-white/10 rounded-xl p-3 space-y-1">
              <div><strong>Android Chrome:</strong> Tap Lock / Tune icon in top bar &rarr; Permissions &rarr; Allow Camera &amp; Location</div>
              <div><strong>iPhone Safari:</strong> Tap aA / Site Settings &rarr; Website Settings &rarr; Camera &amp; Location &rarr; Allow</div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void startCamera(activeFacingMode)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Camera
              </button>
              {requireGps && (
                <button
                  type="button"
                  onClick={() => {
                    void checkGpsLocation();
                    void startCamera(activeFacingMode);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Retry Camera &amp; GPS
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={handleVideoLoadedMetadata}
              className={`h-full w-full object-cover ${
                activeFacingMode === 'user' ? '-scale-x-100' : ''
              }`}
            />
            {(isStarting || !streamReady || modelsInitializing) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/75 text-white text-sm font-semibold px-4 text-center z-10">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                <span>
                  {!streamReady || isStarting
                    ? `Initializing live camera (${activeFacingMode === 'user' ? 'Front Selfie' : 'Rear'})...`
                    : 'Loading face recognition AI (4s max)...'}
                </span>
              </div>
            )}

            {/* Red -> Align Face | Green -> Matched Face Framing Guide Overlay */}
            {streamReady && !isStarting && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                <div
                  className={`w-64 h-80 sm:w-80 sm:h-96 rounded-[44%] border-4 transition-all duration-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] flex items-end justify-center pb-4 ${
                    liveScanStatus === 'matched'
                      ? 'border-emerald-400 ring-4 ring-emerald-500/45'
                      : 'border-red-500 ring-4 ring-red-500/35'
                  }`}
                >
                  <span
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-sm ${
                      liveScanStatus === 'matched'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {liveScanStatus === 'matched'
                      ? 'Face Matched ✓ Dropping Attendance...'
                      : 'Align your face properly inside the frame'}
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        {/* Captured Verification Status Overlay */}
        {capturedPhoto && (
          <div className="absolute bottom-4 left-4 right-4 max-w-xl mx-auto space-y-2">
            {capturedAt && (
              <div className="w-fit px-3 py-1 rounded-lg bg-white/95 border border-slate-200 text-[#0F172A] text-xs font-bold tabular-nums shadow-sm">
                IST Time: {formatISTTimeOnly(capturedAt)}
              </div>
            )}

            <div
              className={`p-3.5 rounded-2xl border shadow-lg flex items-center gap-2.5 text-xs sm:text-sm font-bold ${
                faceVerifying
                  ? 'bg-white text-[#0F172A] border-slate-200'
                  : faceVerifiedOk
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : 'bg-rose-50 text-rose-900 border-rose-300'
              }`}
            >
              {faceVerifying ? (
                <Loader2 className="h-4 w-4 animate-spin text-sky-700 shrink-0" />
              ) : faceVerifiedOk ? (
                <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-rose-700 shrink-0" />
              )}
              <span>{faceVerifyMessage}</span>
            </div>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* Bottom Sticky Action Controls */}
      <div className="px-4 sm:px-6 py-4 bg-white border-t border-slate-200 shrink-0">
        <div className="max-w-2xl mx-auto">
          {capturedPhoto ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Retake
              </button>

              <button
                type="button"
                data-sound="custom"
                onClick={handleConfirmTick}
                disabled={faceVerifying || !faceVerifiedOk || (requireGps && !gpsAllowed)}
                aria-label="Confirm and Auto-Save Attendance"
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed shadow-sm cursor-pointer"
              >
                <Check className="h-5 w-5 stroke-[2.5]" />
                ✓ Confirm {isCheckIn ? 'Check-In' : 'Check-Out'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              {!lockFacingMode && (
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  <SwitchCamera className="h-4 w-4 text-sky-700" />
                  <span className="hidden sm:inline">
                    {activeFacingMode === 'environment' ? 'Flip to Front Camera' : 'Flip to Back Camera'}
                  </span>
                  <span className="sm:hidden">Flip</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void startCamera(activeFacingMode)}
                title="Retry Camera"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl text-xs sm:text-sm font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Retry
              </button>

              <button
                type="button"
                data-sound="custom"
                onClick={() => void handleCapturePhoto()}
                disabled={
                  Boolean(cameraError) ||
                  isStarting ||
                  missingHrReference ||
                  (requireGps && (!gpsAllowed || gpsChecking))
                }
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                Capture &amp; Verify Face
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as faceapi from '@vladmandic/face-api';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  Radio,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  SwitchCamera,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { AttendanceCaptureMethod, AttendanceRecord, StaffProfile } from '../types';
import { formatISTTimeOnly } from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import { formatEmployeeDisplayName } from '../utils/format';
import {
  playShutterSound,
  playSuccessChime,
  speakAttendanceConfirmation,
} from '../utils/sound';

const CC_CAMERA_URL_KEY = 'wb_cc_camera_url_v1';
const CDN_MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
const MATCH_THRESHOLD = 0.63;
const AUTO_CAPTURE_HOLD_MS = 2000;
const CHECKOUT_COOLDOWN_MS = 15 * 60 * 1000;

interface AutoFaceKioskScannerProps {
  selectedDate: string;
  readableDate: string;
  enrolledRosterStaff: StaffProfile[];
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  onCheckInCapture: (
    staffId: number,
    isoDate: string,
    photoDataUrl: string,
    capturedAt: Date,
    method: AttendanceCaptureMethod
  ) => void;
  onCheckOutCapture: (
    staffId: number,
    isoDate: string,
    photoDataUrl: string,
    capturedAt: Date,
    method: AttendanceCaptureMethod
  ) => void;
  onOpenStaffProfile: (staffId: number) => void;
}

interface KioskLogEvent {
  id: string;
  staffId: number;
  displayName: string;
  type: 'Check-In' | 'Check-Out';
  timeIst: string;
  photo: string;
  duration?: string;
}

type VideoSourceType = 'device' | 'cc-url';

export const AutoFaceKioskScanner: React.FC<AutoFaceKioskScannerProps> = ({
  selectedDate,
  readableDate,
  enrolledRosterStaff,
  dailyAttendance,
  onCheckInCapture,
  onCheckOutCapture,
  onOpenStaffProfile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ccImgRef = useRef<HTMLImageElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [sourceType, setSourceType] = useState<VideoSourceType>('device');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [scannerRunning, setScannerRunning] = useState<boolean>(true);
  const [cameraError, setCameraError] = useState<string>('');
  const [streamReady, setStreamReady] = useState<boolean>(false);

  // Optional Office CC Camera URL (saved locally)
  const [ccCameraUrl, setCcCameraUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(CC_CAMERA_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeCcUrl, setActiveCcUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(CC_CAMERA_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [ccSnapshotTick, setCcSnapshotTick] = useState<number>(0);

  // Model & Face Index state
  const [modelsLoaded, setModelsLoaded] = useState<boolean>(false);
  const [useTinyLandmarks, setUseTinyLandmarks] = useState<boolean>(true);
  const [modelStatus, setModelStatus] = useState<string>('Initializing Face Recognition AI...');
  const [indexedCount, setIndexedCount] = useState<number>(0);
  const descriptorCacheRef = useRef<Map<string, Float32Array>>(new Map());
  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);

  // Live Recognition HUD State
  const [hudStatus, setHudStatus] = useState<{
    tone: 'idle' | 'matched' | 'cooldown' | 'success' | 'unknown';
    title: string;
    subtitle: string;
  }>({
    tone: 'idle',
    title: 'Scanning for Staff Faces...',
    subtitle: 'Stand in front of camera for automatic 2-second hands-free recognition',
  });
  const [recentEvents, setRecentEvents] = useState<KioskLogEvent[]>([]);

  // Mutable refs for detection loop stability
  const candidateRef = useRef<{ staffId: number; startedAt: number } | null>(null);
  const recentTriggerLockRef = useRef<Map<number, number>>(new Map());
  const attendanceRef = useRef(dailyAttendance);
  attendanceRef.current = dailyAttendance;
  const staffMapRef = useRef<Map<number, StaffProfile>>(new Map());
  staffMapRef.current = useMemo(
    () => new Map(enrolledRosterStaff.map((s) => [s.id, s])),
    [enrolledRosterStaff]
  );

  const staffWithPhotos = useMemo(
    () => enrolledRosterStaff.filter((s) => Boolean(s.facePhoto)),
    [enrolledRosterStaff]
  );
  const staffWithoutPhotos = useMemo(
    () => enrolledRosterStaff.filter((s) => !s.facePhoto),
    [enrolledRosterStaff]
  );

  // 1. Load @vladmandic/face-api models from /models with CDN fallback & 4s timeout
  useEffect(() => {
    let cancelled = false;
    const withTimeout = <T,>(p: Promise<T>, ms: number, label: string) =>
      new Promise<T>((resolve, reject) => {
        const t = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
        p.then(
          (v) => {
            window.clearTimeout(t);
            resolve(v);
          },
          (e) => {
            window.clearTimeout(t);
            reject(e);
          }
        );
      });

    (async () => {
      try {
        setModelStatus('Loading Tiny Face Detector & 128-D Recognition Models...');
        await withTimeout(
          Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
            faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
            faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
          ]),
          4000,
          'Local models'
        );
        if (!cancelled) {
          setUseTinyLandmarks(true);
          setModelsLoaded(true);
          setModelStatus('Face AI Models Ready ✓');
        }
      } catch {
        try {
          if (!cancelled) setModelStatus('Loading Face AI Models from CDN fallback...');
          await withTimeout(
            Promise.all([
              faceapi.nets.tinyFaceDetector.loadFromUri(CDN_MODEL_URL),
              faceapi.nets.faceLandmark68Net.loadFromUri(CDN_MODEL_URL),
              faceapi.nets.faceRecognitionNet.loadFromUri(CDN_MODEL_URL),
            ]),
            4000,
            'CDN models'
          );
          if (!cancelled) {
            setUseTinyLandmarks(false);
            setModelsLoaded(true);
            setModelStatus('Face AI Models Ready (CDN) ✓');
          }
        } catch {
          if (!cancelled) {
            setModelStatus('Face AI timed out — use Manual Snap Mode if needed.');
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Extract 128-D reference face descriptors for enrolled Staff Face Photos
  useEffect(() => {
    if (!modelsLoaded) return;
    let cancelled = false;

    (async () => {
      if (staffWithPhotos.length === 0) {
        if (!cancelled) {
          setFaceMatcher(null);
          setIndexedCount(0);
        }
        return;
      }

      const labeled: faceapi.LabeledFaceDescriptors[] = [];
      for (const sp of staffWithPhotos) {
        if (cancelled) return;
        const cacheKey = `${sp.id}:${sp.facePhoto.slice(0, 64)}:${sp.facePhoto.length}`;
        let descriptor = descriptorCacheRef.current.get(cacheKey);

        if (!descriptor) {
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Image load error'));
              el.src = sp.facePhoto;
            });
            const det = await faceapi
              .detectSingleFace(
                img,
                new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.25 })
              )
              .withFaceLandmarks(useTinyLandmarks)
              .withFaceDescriptor();
            if (det?.descriptor) {
              descriptor = det.descriptor;
              descriptorCacheRef.current.set(cacheKey, descriptor);
            }
          } catch {
            // Skip unreadable photo cleanly
          }
        }

        if (descriptor) {
          labeled.push(new faceapi.LabeledFaceDescriptors(String(sp.id), [descriptor]));
        }
      }

      if (!cancelled) {
        setIndexedCount(labeled.length);
        setFaceMatcher(labeled.length > 0 ? new faceapi.FaceMatcher(labeled, MATCH_THRESHOLD) : null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [modelsLoaded, useTinyLandmarks, staffWithPhotos]);

  // 3. Device Camera Stream Management
  const stopDeviceStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  }, []);

  const startDeviceStream = useCallback(
    async (mode: 'user' | 'environment') => {
      stopDeviceStream();
      setCameraError('');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Live camera API (getUserMedia) unavailable. Open over HTTPS (Vercel) or localhost.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (err) {
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            throw err;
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
              ? 'Camera permission denied. Allow camera access in browser site settings, then click Retry Camera.'
              : err.message
            : 'Unable to access live camera.'
        );
      }
    },
    [stopDeviceStream]
  );

  useEffect(() => {
    if (!scannerRunning || sourceType !== 'device') {
      stopDeviceStream();
      return;
    }
    startDeviceStream(facingMode);
    return () => {
      stopDeviceStream();
    };
  }, [scannerRunning, sourceType, facingMode, startDeviceStream, stopDeviceStream]);

  // Helper: capture compressed JPEG data URL (max 200px width, 0.45 quality) from active video/img
  const captureCompressedFrame = useCallback((el: HTMLVideoElement | HTMLImageElement): string => {
    const srcW = el instanceof HTMLVideoElement ? el.videoWidth || 640 : el.naturalWidth || 640;
    const srcH = el instanceof HTMLVideoElement ? el.videoHeight || 480 : el.naturalHeight || 480;
    const maxWidth = 200;
    const scale = srcW > maxWidth ? maxWidth / srcW : 1;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.45);
  }, []);

  // 4. Continuous Live Face Detection & 2-Second Countdown Loop
  useEffect(() => {
    if (!scannerRunning || !modelsLoaded) return;
    if (sourceType === 'device' && !streamReady) return;
    if (sourceType === 'cc-url' && !activeCcUrl) return;

    let stopped = false;
    let timerId: number | null = null;

    const clearOverlay = () => {
      const overlay = overlayCanvasRef.current;
      if (overlay) {
        const ctx = overlay.getContext('2d');
        ctx?.clearRect(0, 0, overlay.width, overlay.height);
      }
    };

    const scanTick = async () => {
      if (stopped) return;

      const mediaEl: HTMLVideoElement | HTMLImageElement | null =
        sourceType === 'device' ? videoRef.current : ccImgRef.current;

      if (
        !mediaEl ||
        (mediaEl instanceof HTMLVideoElement &&
          (mediaEl.readyState < 2 || mediaEl.videoWidth === 0)) ||
        (mediaEl instanceof HTMLImageElement &&
          (!mediaEl.complete || mediaEl.naturalWidth === 0))
      ) {
        timerId = window.setTimeout(scanTick, 300);
        return;
      }

      try {
        const detection = await faceapi
          .detectSingleFace(
            mediaEl,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.3 })
          )
          .withFaceLandmarks(useTinyLandmarks)
          .withFaceDescriptor();

        if (stopped) return;

        const overlay = overlayCanvasRef.current;
        const srcW =
          mediaEl instanceof HTMLVideoElement
            ? mediaEl.videoWidth
            : mediaEl.naturalWidth;
        const srcH =
          mediaEl instanceof HTMLVideoElement
            ? mediaEl.videoHeight
            : mediaEl.naturalHeight;

        if (overlay && srcW > 0 && srcH > 0) {
          if (overlay.width !== srcW || overlay.height !== srcH) {
            overlay.width = srcW;
            overlay.height = srcH;
          }
          const ctx = overlay.getContext('2d');
          ctx?.clearRect(0, 0, overlay.width, overlay.height);

          if (detection) {
            const box = detection.detection.box;
            const match = faceMatcher ? faceMatcher.findBestMatch(detection.descriptor) : null;
            const isMatched = Boolean(match && match.label !== 'unknown');
            const matchedId = isMatched && match ? Number(match.label) : null;
            const staff = matchedId !== null ? staffMapRef.current.get(matchedId) : undefined;

            // Mirror X coordinate if front-facing webcam has -scale-x-100 CSS transform
            const drawX =
              sourceType === 'device' && facingMode === 'user'
                ? overlay.width - (box.x + box.width)
                : box.x;

            if (ctx) {
              ctx.lineWidth = 3;
              ctx.strokeStyle = staff ? '#00ff9d' : '#ff2a85';
              ctx.shadowColor = staff ? 'rgba(0,255,157,0.85)' : 'rgba(255,42,133,0.85)';
              ctx.shadowBlur = 14;
              ctx.strokeRect(drawX, box.y, box.width, box.height);

              // Label banner above face frame
              const bannerText = staff
                ? `ID #${staff.id} ${staff.nickname || staff.fullName}`
                : faceMatcher
                ? 'Unrecognized Face'
                : 'No Staff Face Photos Enrolled';
              ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
              const tw = ctx.measureText(bannerText).width + 16;
              ctx.fillStyle = staff ? 'rgba(0, 35, 25, 0.86)' : 'rgba(40, 8, 24, 0.86)';
              ctx.fillRect(drawX, Math.max(0, box.y - 28), tw, 24);
              ctx.fillStyle = staff ? '#6effc8' : '#ff85bc';
              ctx.shadowBlur = 0;
              ctx.fillText(bannerText, drawX + 8, Math.max(16, box.y - 11));
            }

            if (staff) {
              const now = Date.now();
              const existingRecord = attendanceRef.current[String(staff.id)]?.[selectedDate];
              const lastTriggerMs = recentTriggerLockRef.current.get(staff.id) || 0;

              // Post-capture display cooldown (7s) so person can step away cleanly
              if (now - lastTriggerMs < 7000) {
                timerId = window.setTimeout(scanTick, 250);
                return;
              }

              const hasCheckedIn = Boolean(
                existingRecord?.status === 'Present' && existingRecord?.checkInTimestamp
              );
              const hasCheckedOut = Boolean(existingRecord?.checkOutTimestamp);

              if (hasCheckedIn && hasCheckedOut) {
                candidateRef.current = null;
                setHudStatus({
                  tone: 'success',
                  title: `ID #${staff.id} ${formatEmployeeDisplayName(
                    staff.fullName,
                    staff.nickname
                  )} — Full Shift Complete ✓`,
                  subtitle: `In: ${existingRecord?.checkInTime || '—'} • Out: ${
                    existingRecord?.checkOutTime || '—'
                  } (${existingRecord?.totalDuration || '—'})`,
                });
              } else if (
                hasCheckedIn &&
                existingRecord?.checkInTimestamp &&
                now - Date.parse(existingRecord.checkInTimestamp) < CHECKOUT_COOLDOWN_MS
              ) {
                const elapsed = now - Date.parse(existingRecord.checkInTimestamp);
                const minsLeft = Math.max(1, Math.ceil((CHECKOUT_COOLDOWN_MS - elapsed) / 60000));
                candidateRef.current = null;
                setHudStatus({
                  tone: 'cooldown',
                  title: `ID #${staff.id} ${formatEmployeeDisplayName(
                    staff.fullName,
                    staff.nickname
                  )} Already Checked In`,
                  subtitle: `Checked In at ${existingRecord.checkInTime} • ${minsLeft}m left in 15-min cooldown before Check-Out`,
                });
              } else {
                // Start or advance 2-second lock-on countdown
                if (!candidateRef.current || candidateRef.current.staffId !== staff.id) {
                  candidateRef.current = { staffId: staff.id, startedAt: now };
                }
                const heldMs = now - candidateRef.current.startedAt;
                const remainingSecs = Math.max(1, Math.ceil((AUTO_CAPTURE_HOLD_MS - heldMs) / 1000));
                const actionWord = hasCheckedIn ? 'Check-Out' : 'Check-In';

                if (heldMs < AUTO_CAPTURE_HOLD_MS) {
                  setHudStatus({
                    tone: 'matched',
                    title: `Matched: ID #${staff.id} ${
                      staff.nickname || staff.fullName
                    } — Auto-Logging ${actionWord} in ${remainingSecs}s...`,
                    subtitle: `Hold steady in front of camera (${Math.round(
                      (heldMs / AUTO_CAPTURE_HOLD_MS) * 100
                    )}%)`,
                  });
                } else {
                  // 2-Second Match Confirmed! Capture live proof & save immediately
                  const jpegUrl = captureCompressedFrame(mediaEl);
                  const capturedDateObj = new Date();
                  const timeIst = formatISTTimeOnly(capturedDateObj);
                  const displayName = formatEmployeeDisplayName(staff.fullName, staff.nickname);

                  candidateRef.current = null;
                  recentTriggerLockRef.current.set(staff.id, Date.now());

                  if (jpegUrl) {
                    playShutterSound();
                    playSuccessChime();
                    if (hasCheckedIn) {
                      onCheckOutCapture(
                        staff.id,
                        selectedDate,
                        jpegUrl,
                        capturedDateObj,
                        'Auto Face Kiosk'
                      );
                      speakAttendanceConfirmation(
                        `Check-Out recorded for ${staff.nickname || staff.fullName}`
                      );
                      setHudStatus({
                        tone: 'success',
                        title: `Check-Out Recorded for ${displayName} ✓`,
                        subtitle: `Auto Face Kiosk logged Departure at ${timeIst} IST`,
                      });
                      setRecentEvents((prev) => [
                        {
                          id: `${staff.id}-${Date.now()}`,
                          staffId: staff.id,
                          displayName,
                          type: 'Check-Out',
                          timeIst,
                          photo: jpegUrl,
                        },
                        ...prev.slice(0, 9),
                      ]);
                    } else {
                      onCheckInCapture(
                        staff.id,
                        selectedDate,
                        jpegUrl,
                        capturedDateObj,
                        'Auto Face Kiosk'
                      );
                      speakAttendanceConfirmation(
                        `Check-In recorded for ${staff.nickname || staff.fullName}`
                      );
                      setHudStatus({
                        tone: 'success',
                        title: `Check-In Recorded for ${displayName} ✓`,
                        subtitle: `Marked Present via Auto Face Kiosk at ${timeIst} IST`,
                      });
                      setRecentEvents((prev) => [
                        {
                          id: `${staff.id}-${Date.now()}`,
                          staffId: staff.id,
                          displayName,
                          type: 'Check-In',
                          timeIst,
                          photo: jpegUrl,
                        },
                        ...prev.slice(0, 9),
                      ]);
                    }
                  }
                }
              }
            } else {
              candidateRef.current = null;
              setHudStatus({
                tone: 'unknown',
                title: faceMatcher
                  ? 'Face Detected — Not Matched'
                  : 'Enroll Staff Face Photos First',
                subtitle: faceMatcher
                  ? 'Upload a clear front Face Photo in Staff Personal Details for recognition.'
                  : 'Add staff Face Photos in Staff Profiles to enable automatic recognition.',
              });
            }
          } else {
            candidateRef.current = null;
            setHudStatus({
              tone: 'idle',
              title: 'Scanning for Staff Faces...',
              subtitle: `Active Date: ${readableDate} • ${indexedCount} face descriptor(s) ready`,
            });
          }
        }
      } catch (err) {
        if (sourceType === 'cc-url') {
          setCameraError(
            err instanceof Error
              ? `CC Camera frame analysis blocked (${err.message}). Ensure IP camera sends CORS Access-Control-Allow-Origin headers.`
              : 'Unable to analyze CC camera stream.'
          );
        }
      }

      if (!stopped) {
        timerId = window.setTimeout(scanTick, 250);
      }
    };

    timerId = window.setTimeout(scanTick, 350);

    return () => {
      stopped = true;
      if (timerId !== null) window.clearTimeout(timerId);
      clearOverlay();
    };
  }, [
    scannerRunning,
    modelsLoaded,
    sourceType,
    streamReady,
    activeCcUrl,
    facingMode,
    faceMatcher,
    useTinyLandmarks,
    selectedDate,
    readableDate,
    indexedCount,
    captureCompressedFrame,
    onCheckInCapture,
    onCheckOutCapture,
  ]);

  const handleSaveCcUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ccCameraUrl.trim();
    try {
      localStorage.setItem(CC_CAMERA_URL_KEY, cleaned);
    } catch {
      // ignore storage errors
    }
    setCameraError('');
    setActiveCcUrl(cleaned);
    setCcSnapshotTick((n) => n + 1);
  };

  const handleVideoLoaded = () => {
    const v = videoRef.current;
    if (!v) return;
    v.play()
      .then(() => setStreamReady(true))
      .catch(() => setStreamReady(true));
  };

  const hudCardClass =
    hudStatus.tone === 'success'
      ? 'glass-accent-emerald border-emerald-300'
      : hudStatus.tone === 'matched'
      ? 'glass-accent-gold border-amber-300'
      : hudStatus.tone === 'cooldown'
      ? 'glass-accent-cyan border-sky-300'
      : hudStatus.tone === 'unknown'
      ? 'glass-accent-magenta border-rose-300'
      : 'glass-subcard border-slate-200';

  return (
    <div className="space-y-5">
      {/* Kiosk Control Header */}
      <div className="glass-accent-cyan rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <ScanFace className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                AUTO FACE-SCAN KIOSK / CC CAMERA MODE
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  modelsLoaded
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <Cpu className="h-3 w-3" />
                {modelStatus}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Hands-free Check-In &amp; Check-Out with automatic 2-second lock-on and 15-minute
              double-trigger cooldown. Logged seamlessly to Attendance for {readableDate}.
            </p>
          </div>
        </div>

        {/* Camera Source Toggle */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 glass-subcard p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setCameraError('');
                setSourceType('device');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                sourceType === 'device'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/60'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Device / Webcam
            </button>
            <button
              type="button"
              onClick={() => {
                setCameraError('');
                setSourceType('cc-url');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                sourceType === 'cc-url'
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/60'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              CC Camera Stream URL
            </button>
          </div>

          <button
            type="button"
            onClick={() => setScannerRunning((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              scannerRunning
                ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {scannerRunning ? (
              <>
                <VideoOff className="h-3.5 w-3.5" />
                Pause Kiosk
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5" />
                Resume Kiosk
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Split: Live Scanner Viewfinder (Left) + Recognition HUD & Feed (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Live Viewfinder */}
        <div className="lg:col-span-7 space-y-3">
          {sourceType === 'cc-url' && (
            <form onSubmit={handleSaveCcUrl} className="glass-card rounded-2xl p-3.5 flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={ccCameraUrl}
                onChange={(e) => setCcCameraUrl(e.target.value)}
                placeholder="Office CC Camera MJPEG / Snapshot URL (e.g., http://192.168.1.50:8080/video)"
                className="glass-input flex-1 px-3 py-2 rounded-xl text-xs font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Connect CC Stream
              </button>
            </form>
          )}

          <div className="glass-card rounded-3xl p-3 space-y-3">
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-300 flex items-center justify-center shadow-sm">
              {!scannerRunning ? (
                <div className="text-center p-6 space-y-2">
                  <VideoOff className="h-10 w-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-200">Kiosk Scanner Paused</p>
                  <button
                    type="button"
                    onClick={() => setScannerRunning(true)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Start Face Scanner
                  </button>
                </div>
              ) : cameraError ? (
                <div className="p-6 text-center space-y-3 max-w-md">
                  <AlertTriangle className="h-8 w-8 text-amber-300 mx-auto" />
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{cameraError}</p>
                  {sourceType === 'device' && (
                    <button
                      type="button"
                      onClick={() => startDeviceStream(facingMode)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Camera
                    </button>
                  )}
                </div>
              ) : sourceType === 'device' ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    onLoadedMetadata={handleVideoLoaded}
                    className={`h-full w-full object-cover ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    }`}
                  />
                  {!streamReady && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-900/80 text-white text-xs font-semibold">
                      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
                      <span>Starting Kiosk Live Camera ({facingMode === 'user' ? 'Front' : 'Rear'})...</span>
                    </div>
                  )}
                </>
              ) : activeCcUrl ? (
                <img
                  key={`${activeCcUrl}-${ccSnapshotTick}`}
                  ref={ccImgRef}
                  src={activeCcUrl}
                  crossOrigin="anonymous"
                  alt="Office CC Camera Stream"
                  onError={() =>
                    setCameraError(
                      'Could not load CC Camera stream URL. Check IP address, HTTPS mixed-content rules, or camera CORS headers.'
                    )
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="p-6 text-center text-xs text-slate-300 space-y-1">
                  <Radio className="h-8 w-8 text-violet-300 mx-auto" />
                  <p className="font-semibold text-white">Enter your Office CC Camera URL above</p>
                  <p className="text-slate-400">
                    Supports MJPEG / snapshot HTTP endpoints with CORS enabled, or switch back to Device / Webcam.
                  </p>
                </div>
              )}

              {/* Transparent Face Tracking Canvas Overlay */}
              <canvas
                ref={overlayCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />

              {/* Top HUD Pill */}
              {scannerRunning && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 border border-slate-200 flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                  LIVE AUTO-SCAN ACTIVE
                </div>
              )}
            </div>

            {/* Bottom Controls + Live Match HUD Banner */}
            <div className={`p-3.5 rounded-2xl border transition-all ${hudCardClass}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                    {hudStatus.title}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                    {hudStatus.subtitle}
                  </div>
                </div>
                {sourceType === 'device' && scannerRunning && (
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <SwitchCamera className="h-3.5 w-3.5 text-sky-700" />
                    {facingMode === 'user' ? 'Back Cam' : 'Front Cam'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Enrolled Faces Directory + Recent Auto Kiosk Captures */}
        <div className="lg:col-span-5 space-y-4">
          {/* Enrolled Staff Reference Faces Status */}
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-violet-800 uppercase font-display">
                <Users className="h-4 w-4" />
                Enrolled Staff Face Profiles
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
                {indexedCount} / {enrolledRosterStaff.length} Ready
              </span>
            </div>

            {enrolledRosterStaff.length === 0 ? (
              <p className="text-xs text-slate-600">
                Add active staff members by ID to the Attendance Roster first so the Kiosk knows who to
                recognize.
              </p>
            ) : (
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {enrolledRosterStaff.map((sp) => {
                  const badgeHex = sp.colorHex || '#0284C7';
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onOpenStaffProfile(sp.id)}
                      className="w-full px-2.5 py-1.5 rounded-xl glass-subcard hover:bg-slate-100 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {sp.facePhoto ? (
                          <img
                            src={sp.facePhoto}
                            alt={sp.fullName}
                            className="h-7 w-7 rounded-full object-cover border shrink-0"
                            style={{ borderColor: badgeHex }}
                          />
                        ) : (
                          <span
                            className="h-7 w-7 rounded-full flex items-center justify-center text-[10px] font-bold border shrink-0"
                            style={{
                              backgroundColor: hexToSoftBg(badgeHex, 0.2),
                              borderColor: badgeHex,
                              color: '#0f172a',
                            }}
                          >
                            #{sp.id}
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[#0F172A] truncate">
                          ID #{sp.id} {formatEmployeeDisplayName(sp.fullName, sp.nickname)}
                        </span>
                      </div>

                      {sp.facePhoto ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 shrink-0">
                          <ShieldCheck className="h-3 w-3" /> Indexed
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-rose-700 shrink-0">
                          No Photo
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {staffWithoutPhotos.length > 0 && (
              <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {staffWithoutPhotos.length} roster staff member(s) do not have a Face Photo uploaded yet in
                Staff Personal Details (click a row above to add their photo).
              </div>
            )}
          </div>

          {/* Live Kiosk Capture Log */}
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 uppercase font-display">
                <CheckCircle2 className="h-4 w-4" />
                Live Kiosk Auto-Log Feed
              </div>
              <span className="text-[11px] text-slate-500">15m Check-Out cooldown</span>
            </div>

            {recentEvents.length === 0 ? (
              <div className="p-6 text-center glass-subcard rounded-xl text-xs text-slate-500">
                No automatic Kiosk scans captured in this session yet. Stand in front of the camera for
                2 seconds to auto-log.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {recentEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-xl glass-subcard flex items-center gap-3"
                  >
                    <img
                      src={ev.photo}
                      alt={ev.displayName}
                      className="h-11 w-11 rounded-lg object-cover border border-emerald-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#0F172A] truncate">{ev.displayName}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
                            ev.type === 'Check-In'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {ev.type}
                        </span>
                        <span className="text-slate-600 tabular-nums flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {ev.timeIst} IST
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

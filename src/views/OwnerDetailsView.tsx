import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Upload,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AccessRole,
  AppSettings,
  AttendanceGpsPing,
  OwnerLiveAttendanceRecord,
  OwnerProfile,
} from '../types';
import { formatISTTimeOnly, formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { cleanDigits } from '../utils/format';
import { verifyInsideOfficeRadius } from '../utils/gps';
import { compressDocumentPhoto } from '../utils/image';
import { playAlertTone, playSuccessChime } from '../utils/sound';

interface OwnerDetailsViewProps {
  ownerProfile: OwnerProfile;
  ownerAttendance: Record<string, OwnerLiveAttendanceRecord>;
  settings: AppSettings;
  accessRole: AccessRole;
  selectedDate: string;
  onUpdateOwnerProfile: (updates: { photo?: string; phone?: string }) => void;
  onRecordOwnerGpsAttendance: (
    mode: 'check-in' | 'check-out',
    isoDate: string,
    gps: AttendanceGpsPing,
    capturedAt?: Date
  ) => void;
}

export const OwnerDetailsView: React.FC<OwnerDetailsViewProps> = ({
  ownerProfile,
  ownerAttendance,
  settings,
  accessRole,
  selectedDate,
  onUpdateOwnerProfile,
  onRecordOwnerGpsAttendance,
}) => {
  const isOwner = accessRole === 'owner';
  const todayIst = getTodayIST2026();
  const activeDate = selectedDate || todayIst;

  const [phoneInput, setPhoneInput] = useState(ownerProfile.phone || '');
  const [phoneSavedToast, setPhoneSavedToast] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState<'check-in' | 'check-out' | null>(null);
  const [gpsError, setGpsError] = useState('');
  const [gpsSuccessToast, setGpsSuccessToast] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cleanPhone = cleanDigits(ownerProfile.phone || phoneInput, 10);
  const displayPhone = ownerProfile.phone || phoneInput || '';
  const todayRecord = ownerAttendance[activeDate];

  const recentHistory = useMemo(
    () =>
      Object.entries(ownerAttendance || {})
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 10),
    [ownerAttendance]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isOwner) return;
    setPhotoBusy(true);
    try {
      const highResUrl = await compressDocumentPhoto(file);
      onUpdateOwnerProfile({ photo: highResUrl });
      playSuccessChime();
    } catch {
      playAlertTone();
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSavePhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const digits = cleanDigits(phoneInput, 10);
    onUpdateOwnerProfile({ phone: digits || phoneInput.trim() });
    setPhoneInput(digits || phoneInput.trim());
    playSuccessChime();
    setPhoneSavedToast(true);
    window.setTimeout(() => setPhoneSavedToast(false), 2500);
  };

  const handleMarkLiveGpsAttendance = (mode: 'check-in' | 'check-out') => {
    if (!isOwner) return;
    setGpsError('');
    setGpsSuccessToast('');

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      playAlertTone();
      setGpsError(
        'Live GPS requires a secure HTTPS link (Vercel) or localhost. Open directly in Chrome or Safari.'
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      playAlertTone();
      setGpsError('Geolocation is unavailable in this browser.');
      return;
    }

    setGpsBusy(mode);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        const radiusCheck = verifyInsideOfficeRadius(lat, lng, settings, accuracy);
        const capturedAt = new Date();

        const ping: AttendanceGpsPing = {
          lat,
          lng,
          accuracy,
          distanceMeters: radiusCheck.distanceMeters,
          insideOffice: radiusCheck.allowed,
          branchLabel: radiusCheck.branchLabel,
          recordedAt: capturedAt.toISOString(),
        };

        onRecordOwnerGpsAttendance(mode, activeDate, ping, capturedAt);
        setGpsBusy(null);
        playSuccessChime();
        setGpsSuccessToast(
          `Live Location Recorded ✓ (${mode === 'check-in' ? 'Check-In' : 'Check-Out'} at ${formatISTTimeOnly(
            capturedAt
          )})`
        );
      },
      (err) => {
        setGpsBusy(null);
        playAlertTone();
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission blocked. Tap Lock / Site Settings in your browser address bar -> Allow Location -> retry.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('GPS signal unavailable. Ensure Location / GPS is turned ON and try again.');
        } else {
          setGpsError('GPS location request timed out (10s). Move near an open window and retry.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  };

  const activeGps = todayRecord?.checkOutGps || todayRecord?.checkInGps;

  return (
    <div className="space-y-5 pb-28">
      {/* Header Card */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              OWNER DETAILS
            </h2>
            <p className="text-xs text-neutral-600">
              Owner Photo, Contact Phone &amp; Live GPS Attendance
            </p>
          </div>
        </div>

        {todayRecord ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[#16A34A] text-white shadow-xs self-start sm:self-center">
            <CheckCircle2 className="h-4 w-4" />
            Live Location Recorded ✓
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-neutral-700 border border-gray-200 self-start sm:self-center">
            <MapPin className="h-3.5 w-3.5" />
            Not Marked on {formatReadableDate(activeDate)}
          </span>
        )}
      </div>

      {/* Main Minimal Card: STRICTLY Owner Photo + Owner Phone Number ONLY */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
          {/* 1. Owner Photo (High-Res Square/Portrait Frame) */}
          <div className="flex flex-col items-center gap-3 shrink-0">
            <div className="relative h-48 w-48 sm:h-52 sm:w-52 rounded-3xl border-2 border-[#0D0D0D] bg-[#F8F9FA] overflow-hidden shadow-sm">
              {ownerProfile.photo ? (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="group relative h-full w-full cursor-pointer"
                  title="Tap to zoom Owner Photo"
                >
                  <img
                    src={ownerProfile.photo}
                    alt="Owner"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/70 text-white opacity-90 group-hover:opacity-100">
                    <ZoomIn className="h-3.5 w-3.5" />
                  </span>
                </button>
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-neutral-400 gap-2">
                  <User className="h-14 w-14" />
                  <span className="text-[11px] font-bold uppercase tracking-wider">Owner Photo</span>
                </div>
              )}
            </div>

            {isOwner && (
              <>
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0D0D0D] text-white text-xs font-extrabold hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                >
                  {photoBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Processing 4K Photo...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      {ownerProfile.photo ? 'Change Owner Photo' : 'Upload Owner Photo'}
                    </>
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </>
            )}
          </div>

          {/* 2. Owner Phone Number ONLY */}
          <div className="flex-1 w-full space-y-4">
            <div className="space-y-1">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500">
                Owner Phone Number
              </div>
              {displayPhone ? (
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#0D0D0D] tabular-nums">
                  {displayPhone}
                </div>
              ) : (
                <div className="text-sm font-semibold text-neutral-500">No owner phone number added yet</div>
              )}
            </div>

            {cleanPhone.length === 10 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`tel:+91${cleanPhone}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs font-extrabold hover:bg-neutral-800"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call Owner
                </a>
                <a
                  href={`https://wa.me/91${cleanPhone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              </div>
            )}

            {isOwner && (
              <form
                onSubmit={handleSavePhone}
                className="pt-3 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-md"
              >
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Enter 10-digit Owner Phone"
                  className="glass-input flex-1 px-3.5 py-2.5 rounded-xl text-sm font-bold tabular-nums"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D0D0D] text-white text-xs font-extrabold hover:bg-neutral-800 cursor-pointer shrink-0"
                >
                  {phoneSavedToast ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Saved ✓
                    </>
                  ) : (
                    'Save Phone'
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Owner Live Location Attendance (GPS Only) */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D] uppercase tracking-tight flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#16A34A]" />
              Owner Live Location Attendance (GPS Only) &bull; {formatReadableDate(activeDate)}
            </h3>
            <p className="text-xs text-neutral-600 mt-0.5">
              High-accuracy live GPS timestamp &amp; distance from Branch 1 / Branch 2 synced to Google Sheets.
            </p>
          </div>

          {todayRecord && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#16A34A] text-white shrink-0">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Live Location Recorded ✓
            </span>
          )}
        </div>

        {isOwner && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={gpsBusy !== null}
              onClick={() => handleMarkLiveGpsAttendance('check-in')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#16A34A] text-white font-extrabold text-xs sm:text-sm hover:bg-[#15803D] shadow-xs cursor-pointer disabled:opacity-50"
            >
              {gpsBusy === 'check-in' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Capturing Live GPS...
                </>
              ) : (
                <>
                  <MapPin className="h-4 w-4" />
                  {todayRecord?.checkInTime
                    ? 'Update Check-In (Live GPS)'
                    : 'Check-In Live GPS Location'}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={gpsBusy !== null}
              onClick={() => handleMarkLiveGpsAttendance('check-out')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#0D0D0D] text-white font-extrabold text-xs sm:text-sm hover:bg-neutral-800 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {gpsBusy === 'check-out' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Capturing Live GPS...
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4" />
                  {todayRecord?.checkOutTime
                    ? 'Update Check-Out (Live GPS)'
                    : 'Check-Out Live GPS Location'}
                </>
              )}
            </button>
          </div>
        )}

        {gpsSuccessToast && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
            <span>{gpsSuccessToast}</span>
          </div>
        )}

        {gpsError && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-900">
            {gpsError}
          </div>
        )}

        {/* Today's Owner GPS Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#F8F9FA] border border-gray-200">
            <div className="text-[10px] font-bold uppercase text-neutral-500">Check-In (IST)</div>
            <div className="text-sm font-extrabold text-[#0D0D0D] tabular-nums mt-0.5">
              {todayRecord?.checkInTime || '—'}
            </div>
            {todayRecord?.checkInGps && (
              <div className="text-[11px] font-semibold text-emerald-800 tabular-nums mt-0.5">
                {todayRecord.checkInGps.distanceMeters}m &bull;{' '}
                {todayRecord.checkInGps.branchLabel || 'Branch GPS'}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F8F9FA] border border-gray-200">
            <div className="text-[10px] font-bold uppercase text-neutral-500">Check-Out (IST)</div>
            <div className="text-sm font-extrabold text-[#0D0D0D] tabular-nums mt-0.5">
              {todayRecord?.checkOutTime || 'Pending'}
            </div>
            {todayRecord?.checkOutGps && (
              <div className="text-[11px] font-semibold text-sky-800 tabular-nums mt-0.5">
                {todayRecord.checkOutGps.distanceMeters}m &bull;{' '}
                {todayRecord.checkOutGps.branchLabel || 'Branch GPS'}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F8F9FA] border border-gray-200">
            <div className="text-[10px] font-bold uppercase text-neutral-500">
              Coordinates / Hours
            </div>
            <div className="text-xs font-extrabold text-[#0D0D0D] tabular-nums mt-1">
              {activeGps
                ? `${activeGps.lat.toFixed(5)}, ${activeGps.lng.toFixed(5)}`
                : 'No GPS coordinates yet'}
            </div>
            <div className="text-[11px] font-semibold text-neutral-600 tabular-nums mt-0.5">
              Hours: {todayRecord?.totalDuration || '—'}
              {activeGps?.accuracy ? ` • ±${activeGps.accuracy}m` : ''}
            </div>
          </div>
        </div>

        {/* Recent Owner GPS Attendance Log */}
        {recentHistory.length > 0 && (
          <div className="pt-2 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500">
              Recent Owner Live GPS Attendance History
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-neutral-600">
                    <th className="py-2 px-3 font-bold">Date</th>
                    <th className="py-2 px-3 font-bold">Status</th>
                    <th className="py-2 px-3 font-bold">Check-In</th>
                    <th className="py-2 px-3 font-bold">Check-Out</th>
                    <th className="py-2 px-3 font-bold">GPS Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {recentHistory.map(([dt, rec]) => {
                    const g = rec.checkOutGps || rec.checkInGps;
                    return (
                      <tr key={dt} className="hover:bg-gray-50">
                        <td className="py-2 px-3 font-bold tabular-nums">{formatReadableDate(dt)}</td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#16A34A] text-white">
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-semibold tabular-nums">{rec.checkInTime || '—'}</td>
                        <td className="py-2 px-3 font-semibold tabular-nums">{rec.checkOutTime || '—'}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-neutral-700">
                          {g
                            ? `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)} (${g.distanceMeters}m • ${
                                g.branchLabel || 'Branch'
                              })`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Zoom Modal for Owner Photo */}
      {zoomOpen && ownerProfile.photo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <span className="font-display text-sm font-extrabold text-[#0D0D0D]">
                Owner Photo
              </span>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 bg-gray-100">
              <img
                src={ownerProfile.photo}
                alt="Owner High Resolution"
                className="w-full max-h-[75vh] object-contain rounded-2xl mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Fingerprint,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { isOwnerAccessPassword } from '../components/AdminAccessGate';
import { AccessRole, AppSettings, DbSyncStatus, SyncStatus } from '../types';
import { fetchBackendHealth } from '../utils/backendApi';
import {
  completePendingOwnerFingerprintTrial,
  disableOwnerFingerprint,
  getPendingOwnerBiometric,
  getStoredOwnerBiometric,
  isAndroidMobile,
  isOwnerBiometricReadyOnDevice,
  isPlatformAuthenticatorAvailable,
  setupAndTrialOwnerFingerprint,
  verifyOwnerFingerprint,
} from '../utils/biometricAuth';
import { formatDateTimeIST } from '../utils/calendar2026';
import { firebaseConfig } from '../utils/firebaseDb';
import { CLOUD_SYNC_URL, isValidCloudSyncUrl } from '../utils/googleSheets';
import { DEFAULT_BRANCH2_NAME, DEFAULT_OFFICE_LOCATION_NAME, getCurrentPositionPromise } from '../utils/gps';
import { playAlertTone, playSuccessChime } from '../utils/sound';
import APPS_SCRIPT_SNIPPET from '../../google-apps-script/Code.gs?raw';

interface GoogleSheetsSettingsViewProps {
  accessRole?: AccessRole;
  settings: AppSettings;
  syncStatus: SyncStatus;
  firebaseStatus: DbSyncStatus;
  firebaseMessage?: string;
  dbSyncStatus: DbSyncStatus;
  dbSyncMessage?: string;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onSyncFirebaseNow: () => Promise<{ ok: boolean; message: string }>;
  onPullFromFirebase: () => Promise<{ ok: boolean; message: string }>;
  onTestFirebase: () => Promise<{ ok: boolean; message: string }>;
  onSyncNow: (testOnly?: boolean) => Promise<{ ok: boolean; message: string }>;
  onPushSheetsFullNow: () => Promise<{ ok: boolean; message: string }>;
  onSyncDbNow: () => Promise<{ ok: boolean; message: string }>;
  onPullFromDb: () => Promise<{ ok: boolean; message: string }>;
  onExportJson: () => string;
  onImportJson: (jsonText: string) => { ok: boolean; error?: string };
}

export const GoogleSheetsSettingsView: React.FC<GoogleSheetsSettingsViewProps> = ({
  accessRole = 'owner',
  settings,
  syncStatus,
  firebaseStatus,
  firebaseMessage,
  dbSyncStatus,
  dbSyncMessage,
  onUpdateSettings,
  onSyncFirebaseNow,
  onPullFromFirebase,
  onTestFirebase,
  onSyncNow,
  onPushSheetsFullNow,
  onSyncDbNow,
  onPullFromDb,
  onExportJson,
  onImportJson,
}) => {
  const [urlInput, setUrlInput] = useState(() =>
    isValidCloudSyncUrl(settings.googleSheetsUrl) ? settings.googleSheetsUrl : ''
  );
  const [sheetTitleInput, setSheetTitleInput] = useState(settings.sheetTitle);
  const [gpsLocationName, setGpsLocationName] = useState(
    settings.officeLocationName || DEFAULT_OFFICE_LOCATION_NAME
  );
  const [gpsLat, setGpsLat] = useState(
    settings.officeLat != null ? String(settings.officeLat) : ''
  );
  const [gpsLng, setGpsLng] = useState(
    settings.officeLng != null ? String(settings.officeLng) : ''
  );
  const [gpsRadius, setGpsRadius] = useState(
    String(settings.officeRadiusMeters || 100)
  );
  const [gpsDetectingBranch, setGpsDetectingBranch] = useState<1 | 2 | null>(null);

  // Branch 2 (Secondary Office)
  const [branch2Name, setBranch2Name] = useState(
    settings.branch2Name || DEFAULT_BRANCH2_NAME
  );
  const [branch2Address, setBranch2Address] = useState(
    settings.branch2Address || ''
  );
  const [branch2Lat, setBranch2Lat] = useState(
    settings.branch2Lat != null ? String(settings.branch2Lat) : ''
  );
  const [branch2Lng, setBranch2Lng] = useState(
    settings.branch2Lng != null ? String(settings.branch2Lng) : ''
  );
  const [branch2Radius, setBranch2Radius] = useState(
    String(settings.branch2RadiusMeters || 100)
  );

  // Owner password lock (`nbk`) before saving GPS changes
  const [gpsUnlockModalOpen, setGpsUnlockModalOpen] = useState(false);
  const [gpsPasswordInput, setGpsPasswordInput] = useState('');
  const [gpsPasswordError, setGpsPasswordError] = useState('');
  const [gpsPendingAction, setGpsPendingAction] = useState<'save' | 'clear-b1' | 'clear-b2' | null>(null);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Biometric Security (Owner Only — WebAuthn Platform Authenticator)
  const [bioPlatformAvailable, setBioPlatformAvailable] = useState<boolean | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioRefreshTick, setBioRefreshTick] = useState(0);
  const [bioStatusMsg, setBioStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (isAndroidMobile()) {
      void isPlatformAuthenticatorAvailable().then(setBioPlatformAvailable);
    }
  }, []);

  void bioRefreshTick;
  const androidMobile = isAndroidMobile();
  const storedBioRecord = getStoredOwnerBiometric();
  const isBioActiveOnDevice = androidMobile && isOwnerBiometricReadyOnDevice(settings.ownerBiometricEnabled);
  const isPendingBioTrial = androidMobile && Boolean(getPendingOwnerBiometric()) && !isBioActiveOnDevice;

  const handleSetupAndTrialFingerprint = async () => {
    if (accessRole !== 'owner' || !androidMobile || bioBusy) return;
    setBioBusy(true);
    setBioStatusMsg(null);
    try {
      const res = isPendingBioTrial
        ? await completePendingOwnerFingerprintTrial()
        : await setupAndTrialOwnerFingerprint();
      if (res.verified) {
        onUpdateSettings({
          ownerBiometricEnabled: true,
          settingsUpdatedAt: Date.now(),
        });
        playSuccessChime();
        setBioRefreshTick((t) => t + 1);
        setBioStatusMsg({ ok: true, text: 'Thumb / Fingerprint Verified & Enabled!' });
      } else if (res.pendingTrial) {
        playSuccessChime();
        setBioRefreshTick((t) => t + 1);
        setBioStatusMsg({ ok: true, text: res.message });
      } else {
        playAlertTone();
        setBioStatusMsg({ ok: false, text: res.message });
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleRetestFingerprint = async () => {
    if (accessRole !== 'owner' || bioBusy) return;
    setBioBusy(true);
    setBioStatusMsg(null);
    try {
      const res = await verifyOwnerFingerprint();
      if (res.verified) {
        playSuccessChime();
        setBioStatusMsg({ ok: true, text: 'Trial passed! Fingerprint verified cleanly.' });
      } else {
        playAlertTone();
        setBioStatusMsg({ ok: false, text: res.message });
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleDisableFingerprint = () => {
    if (accessRole !== 'owner') return;
    disableOwnerFingerprint();
    onUpdateSettings({
      ownerBiometricEnabled: false,
      settingsUpdatedAt: Date.now(),
    });
    setBioRefreshTick((t) => t + 1);
    setBioStatusMsg({ ok: true, text: 'Fingerprint login disabled on this device.' });
  };

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      googleSheetsUrl: urlInput.trim(),
      sheetTitle: sheetTitleInput.trim() || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
    });
    if (!urlInput.trim()) {
      setFeedback({ ok: true, text: 'Google Sheets URL cleared. Local persistence remains active.' });
      return;
    }
    setFeedback(null);
    const res = await onSyncNow(true);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleFullSync = async () => {
    onUpdateSettings({
      googleSheetsUrl: urlInput.trim(),
      sheetTitle: sheetTitleInput.trim() || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
    });
    const res = await onPushSheetsFullNow();
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleDownloadBackup = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `worldbuilding-payments-2026-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportJson(text);
      if (res.ok) {
        setFeedback({ ok: true, text: 'JSON backup restored successfully!' });
      } else {
        setFeedback({ ok: false, text: res.error || 'Failed to restore JSON.' });
      }
    } catch {
      setFeedback({ ok: false, text: 'Could not read selected file.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="glass-accent-indigo rounded-2xl p-5 flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-indigo-100 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-indigo-950">
            FIREBASE CLOUD DB, GOOGLE SHEETS &amp; JSON BACKUP
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Real-time multi-device sync via Firebase Firestore (<code className="text-emerald-800 font-semibold">{firebaseConfig.projectId}</code>), optional Google Sheets (<code className="text-sky-800 font-semibold">3s</code> polling), Express API, and portable JSON backup.
          </p>
        </div>
      </div>

      {/* Firebase Firestore Cloud Database Card (Primary Real-Time Database) */}
      <div className="glass-accent-emerald rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Firebase Cloud Firestore ({firebaseConfig.projectId})
              </h3>
              <p className="text-xs text-slate-600">
                Real-time two-way sync across all phones, tablets &amp; laptops using Firestore collections
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              firebaseStatus === 'synced'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : firebaseStatus === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-slate-100 text-slate-800 border-slate-200'
            }`}
          >
            {firebaseMessage || firebaseStatus}
          </span>
        </div>

        <div className="p-3.5 rounded-xl glass-subcard text-xs text-slate-700 space-y-1">
          <div>
            <strong className="text-[#0F172A]">Connected Project:</strong>{' '}
            <code className="text-sky-800 font-semibold">{firebaseConfig.projectId}</code> ({firebaseConfig.authDomain})
          </div>
          <div>
            <strong className="text-[#0F172A]">Firestore Rules Note:</strong> Ensure{' '}
            <code className="text-amber-800 font-semibold">Firestore Database → Rules</code> allows read &amp; write access (or Test Mode) so any unlocked browser stores and receives live changes.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await onTestFirebase();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            Test Firebase Connection
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await onSyncFirebaseNow();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Now with Firebase
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await onPullFromFirebase();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Pull Latest from Firebase
          </button>
        </div>
      </div>

      {/* Dual-Branch Office GPS Geofencing Settings (Protected by Owner Password nbk) */}
      <div className="glass-card rounded-2xl p-6 space-y-5 border border-sky-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-100 border border-sky-200 text-sky-800 flex items-center justify-center">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Dual-Branch GPS Geofencing Settings (Password Protected)
              </h3>
              <p className="text-xs text-slate-600">
                Staff can drop Face-Match attendance when physically inside Branch 1 OR Branch 2. Saving changes requires password verification.
              </p>
            </div>
          </div>
        </div>

        {/* Branch 1 (Primary Office) */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              Branch 1 (Primary Office)
            </span>
            <button
              type="button"
              disabled={gpsDetectingBranch !== null}
              onClick={async () => {
                setGpsDetectingBranch(1);
                try {
                  const pos = await getCurrentPositionPromise();
                  setGpsLat(pos.lat.toFixed(6));
                  setGpsLng(pos.lng.toFixed(6));
                  setFeedback({
                    ok: true,
                    text: `Branch 1 GPS coordinates staged (${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}). Click "Save Dual-Branch GPS Settings" and enter password to apply.`,
                  });
                } catch (err) {
                  setFeedback({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Unable to detect GPS location.',
                  });
                } finally {
                  setGpsDetectingBranch(null);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer disabled:opacity-60"
            >
              <Navigation className="h-3.5 w-3.5" />
              {gpsDetectingBranch === 1 ? 'Detecting GPS...' : 'Use Current Location (Branch 1)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 1 Name
              </label>
              <input
                type="text"
                value={gpsLocationName}
                onChange={(e) => setGpsLocationName(e.target.value)}
                placeholder="Branch 1 — Ongole Office"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 1 Latitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={gpsLat}
                onChange={(e) => setGpsLat(e.target.value)}
                placeholder="e.g. 15.513118"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 1 Longitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={gpsLng}
                onChange={(e) => setGpsLng(e.target.value)}
                placeholder="e.g. 80.03592"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Radius (Meters)
              </label>
              <input
                type="number"
                min={20}
                max={5000}
                value={gpsRadius}
                onChange={(e) => setGpsRadius(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Branch 2 (Secondary Office) */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-800">
              Branch 2 (Secondary Office)
            </span>
            <button
              type="button"
              disabled={gpsDetectingBranch !== null}
              onClick={async () => {
                setGpsDetectingBranch(2);
                try {
                  const pos = await getCurrentPositionPromise();
                  setBranch2Lat(pos.lat.toFixed(6));
                  setBranch2Lng(pos.lng.toFixed(6));
                  setFeedback({
                    ok: true,
                    text: `Branch 2 GPS coordinates staged (${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}). Click "Save Dual-Branch GPS Settings" and enter password to apply.`,
                  });
                } catch (err) {
                  setFeedback({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Unable to detect GPS location.',
                  });
                } finally {
                  setGpsDetectingBranch(null);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
            >
              <Navigation className="h-3.5 w-3.5" />
              {gpsDetectingBranch === 2 ? 'Detecting GPS...' : 'Use Current Location (Branch 2)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 2 Name
              </label>
              <input
                type="text"
                value={branch2Name}
                onChange={(e) => setBranch2Name(e.target.value)}
                placeholder="Branch 2 — Secondary Office"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 2 Latitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={branch2Lat}
                onChange={(e) => setBranch2Lat(e.target.value)}
                placeholder="Optional Latitude"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Branch 2 Longitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={branch2Lng}
                onChange={(e) => setBranch2Lng(e.target.value)}
                placeholder="Optional Longitude"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Radius (Meters)
              </label>
              <input
                type="number"
                min={20}
                max={5000}
                value={branch2Radius}
                onChange={(e) => setBranch2Radius(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Branch 2 Street Address &amp; Landmark (Placeholder)
            </label>
            <input
              type="text"
              value={branch2Address}
              onChange={(e) => setBranch2Address(e.target.value)}
              placeholder="Paste Branch 2 full street address, landmark, city, PIN here and click Save Dual-Branch GPS Settings..."
              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Saving or clearing GPS coordinates requires Owner Password to prevent accidental taps.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(gpsLat || gpsLng) && (
              <button
                type="button"
                onClick={() => {
                  setGpsPasswordInput('');
                  setGpsPasswordError('');
                  setGpsPendingAction('clear-b1');
                  setGpsUnlockModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                Clear Branch 1
              </button>
            )}
            {(branch2Lat || branch2Lng) && (
              <button
                type="button"
                onClick={() => {
                  setGpsPasswordInput('');
                  setGpsPasswordError('');
                  setGpsPendingAction('clear-b2');
                  setGpsUnlockModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                Clear Branch 2
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const p1Lat = gpsLat.trim() ? Number(gpsLat) : null;
                const p1Lng = gpsLng.trim() ? Number(gpsLng) : null;
                const p2Lat = branch2Lat.trim() ? Number(branch2Lat) : null;
                const p2Lng = branch2Lng.trim() ? Number(branch2Lng) : null;
                if (
                  (p1Lat !== null && !Number.isFinite(p1Lat)) ||
                  (p1Lng !== null && !Number.isFinite(p1Lng)) ||
                  (p2Lat !== null && !Number.isFinite(p2Lat)) ||
                  (p2Lng !== null && !Number.isFinite(p2Lng))
                ) {
                  setFeedback({
                    ok: false,
                    text: 'Enter valid numeric Latitude and Longitude coordinates.',
                  });
                  return;
                }
                setGpsPasswordInput('');
                setGpsPasswordError('');
                setGpsPendingAction('save');
                setGpsUnlockModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 cursor-pointer"
            >
              Save Dual-Branch GPS Settings
            </button>
          </div>
        </div>
      </div>

      {/* Owner Password Modal (`nbk`) to Save / Clear GPS Settings */}
      {gpsUnlockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div>
              <h4 className="font-display font-bold text-base text-[#0F172A]">
                Password Verification Required
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                Enter Password to commit these Dual-Branch GPS changes to Cloud Sync.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!isOwnerAccessPassword(gpsPasswordInput)) {
                  playAlertTone();
                  setGpsPasswordError('Incorrect Password. Access Denied.');
                  return;
                }
                playSuccessChime();
                if (gpsPendingAction === 'clear-b1') {
                  setGpsLat('');
                  setGpsLng('');
                  onUpdateSettings({
                    officeLat: null,
                    officeLng: null,
                    settingsUpdatedAt: Date.now(),
                  });
                  setFeedback({ ok: true, text: 'Branch 1 GPS geofence cleared & synced ✓' });
                } else if (gpsPendingAction === 'clear-b2') {
                  setBranch2Lat('');
                  setBranch2Lng('');
                  onUpdateSettings({
                    branch2Lat: null,
                    branch2Lng: null,
                    settingsUpdatedAt: Date.now(),
                  });
                  setFeedback({ ok: true, text: 'Branch 2 GPS geofence cleared & synced ✓' });
                } else {
                  const p1Lat = gpsLat.trim() ? Number(gpsLat) : null;
                  const p1Lng = gpsLng.trim() ? Number(gpsLng) : null;
                  const r1 = Math.max(20, parseInt(gpsRadius, 10) || 100);
                  const p2Lat = branch2Lat.trim() ? Number(branch2Lat) : null;
                  const p2Lng = branch2Lng.trim() ? Number(branch2Lng) : null;
                  const r2 = Math.max(20, parseInt(branch2Radius, 10) || 100);
                  onUpdateSettings({
                    officeLocationName: gpsLocationName.trim() || DEFAULT_OFFICE_LOCATION_NAME,
                    officeLat: p1Lat,
                    officeLng: p1Lng,
                    officeRadiusMeters: r1,
                    branch2Name: branch2Name.trim() || DEFAULT_BRANCH2_NAME,
                    branch2Address: branch2Address.trim(),
                    branch2Lat: p2Lat,
                    branch2Lng: p2Lng,
                    branch2RadiusMeters: r2,
                    settingsUpdatedAt: Date.now(),
                  });
                  setFeedback({
                    ok: true,
                    text: 'Dual-Branch GPS Geofence settings saved & synced ✓',
                  });
                }
                setGpsUnlockModalOpen(false);
                setGpsPendingAction(null);
              }}
              className="space-y-3"
            >
              <input
                type="password"
                autoFocus
                value={gpsPasswordInput}
                onChange={(e) => {
                  setGpsPasswordInput(e.target.value);
                  setGpsPasswordError('');
                }}
                placeholder="Enter Password"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-bold text-center"
              />
              {gpsPasswordError && (
                <p className="text-xs font-bold text-rose-700 text-center">{gpsPasswordError}</p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGpsUnlockModalOpen(false);
                    setGpsPendingAction(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 cursor-pointer"
                >
                  Verify &amp; Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Express.js + Firebase Backend Card */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Express.js + Firebase Backend Database
              </h3>
              <p className="text-xs text-slate-600">
                Server API persistence to Firebase Firestore (Project:{' '}
                <code className="text-amber-800 font-semibold">srikanthmentneo</code>) + optional MongoDB mirror
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              dbSyncStatus === 'synced'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : dbSyncStatus === 'not-configured'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-slate-100 text-slate-800 border-slate-200'
            }`}
          >
            {dbSyncMessage || dbSyncStatus}
          </span>
        </div>

        <div className="p-3.5 rounded-xl glass-subcard text-xs text-slate-700 space-y-1">
          <div>
            <strong className="text-[#0F172A]">Primary Firebase Backend:</strong> Connected directly
            via <code className="text-sky-800 font-semibold">/api/store</code> &amp; REST endpoints to
            Firestore project <code className="text-amber-800 font-semibold">srikanthmentneo</code>.
          </div>
          <div>
            <strong className="text-[#0F172A]">Optional Production Admin Key:</strong> Set{' '}
            <code className="text-sky-800 font-semibold">FIREBASE_SERVICE_ACCOUNT_JSON</code> (recommended
            when Firestore rules restrict public access) or optional{' '}
            <code className="text-sky-800 font-semibold">MONGODB_URI</code> in{' '}
            <code className="text-sky-800 font-semibold">.env</code> / <em>Vercel Environment Variables</em>.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const health = await fetchBackendHealth();
              if (!health) {
                setFeedback({
                  ok: false,
                  text: 'Express backend unreachable. Start server or check Vercel /api/health.',
                });
              } else if (health.firebaseConnected) {
                setFeedback({
                  ok: true,
                  text: `Express + Firebase Connected ✓ (Project: ${health.firebaseProjectId || 'srikanthmentneo'}, Mode: ${health.firebaseMode || 'sdk'}${health.mongoConnected ? `, + MongoDB (${health.dbName})` : ''})`,
                });
              } else if (health.mongoConnected) {
                setFeedback({
                  ok: true,
                  text: `Express + MongoDB Connected ✓ (Database: ${health.dbName || 'default'}; Firebase status: ${health.firebaseError || 'unavailable'})`,
                });
              } else {
                setFeedback({
                  ok: false,
                  text: `Express API online, database error: ${health.firebaseError || health.error || 'Check Firestore Rules or FIREBASE_SERVICE_ACCOUNT_JSON'}`,
                });
              }
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-[#0F172A] border border-slate-300 hover:bg-slate-200 cursor-pointer"
          >
            Check /api/health
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await onSyncDbNow();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Push Data via Express Backend
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await onPullFromDb();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Pull Latest from Express Backend
          </button>
        </div>
      </div>

      {/* Biometric Security (Owner Only — Strictly Android Mobile Devices ONLY) */}
      {accessRole === 'owner' && androidMobile && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
                <Fingerprint className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0D0D0D]">
                  Biometric Security (Owner Only)
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Enroll &amp; run a mandatory live fingerprint/thumb trial on this phone or laptop (supports in-display, rear, side sensors, Touch ID &amp; Windows Hello).
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border self-start sm:self-center shrink-0 ${
                isBioActiveOnDevice
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-neutral-100 border-gray-200 text-neutral-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isBioActiveOnDevice ? 'Enrolled & Active ✓' : 'Not Enrolled on Device'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-gray-200 text-xs text-neutral-700 space-y-1">
            <p className="font-semibold text-[#0D0D0D]">
              Device Sensor Status:{' '}
              <span className="font-bold">
                {bioPlatformAvailable === null
                  ? 'Checking hardware support...'
                  : bioPlatformAvailable
                    ? 'Platform Biometric Sensor Ready'
                    : 'No built-in platform fingerprint sensor detected on this browser'}
              </span>
            </p>
            {storedBioRecord?.enrolledAt && (
              <p className="text-[11px] text-neutral-500">
                Enrolled on: {formatDateTimeIST(storedBioRecord.enrolledAt)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={bioBusy}
              onClick={handleSetupAndTrialFingerprint}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              <Fingerprint className="h-4 w-4 text-white" />
              {bioBusy
                ? 'Waiting for Biometric Scan...'
                : isBioActiveOnDevice
                  ? 'Re-Verify / Reset Thumb'
                  : isPendingBioTrial
                    ? 'Confirm Thumb Scan ✓'
                    : 'Verify & Enable Thumb (Fingerprint)'}
            </button>

            {isBioActiveOnDevice && (
              <>
                <button
                  type="button"
                  disabled={bioBusy}
                  onClick={handleRetestFingerprint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Test Enrolled Thumb
                </button>
                <button
                  type="button"
                  disabled={bioBusy}
                  onClick={handleDisableFingerprint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                >
                  Disable Thumb Login
                </button>
              </>
            )}
          </div>

          {bioStatusMsg && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold ${
                bioStatusMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {bioStatusMsg.text}
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback.text}
        </div>
      )}

      {/* Google Sheets Web App Config */}
      <form onSubmit={handleSaveAndTest} className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-[#0F172A] text-base">
            Live Google Sheets Connection
          </h3>
          {settings.lastSyncedAt && (
            <span className="text-xs text-slate-600">
              Last synced: {formatDateTimeIST(settings.lastSyncedAt)}
            </span>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Google Sheet Title
          </label>
          <input
            type="text"
            value={sheetTitleInput}
            onChange={(e) => setSheetTitleInput(e.target.value)}
            className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
          />
        </div>

        {!isValidCloudSyncUrl(settings.googleSheetsUrl) && (
          <div className="p-3 rounded-xl glass-accent-gold text-xs text-amber-950">
            <strong>Placeholder Active:</strong> Update{' '}
            <code className="text-amber-900 font-semibold">CLOUD_SYNC_URL</code> in{' '}
            <code className="text-amber-900 font-semibold">src/utils/googleSheets.ts</code> (currently{' '}
            <code className="text-amber-900 font-semibold">{CLOUD_SYNC_URL}</code>) OR paste your live{' '}
            <code className="text-amber-900 font-semibold">/exec</code> URL below.
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Google Apps Script Web App URL
          </label>
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.autoSyncEnabled}
            onChange={(e) => onUpdateSettings({ autoSyncEnabled: e.target.checked })}
            className="rounded border-slate-300"
          />
          Enable automatic 800ms real-time background sync on every edit
        </label>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={syncStatus === 'syncing'}
            className="px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            Save &amp; Test Connection
          </button>
          <button
            type="button"
            onClick={handleFullSync}
            disabled={syncStatus === 'syncing' || !urlInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            Sync Full 2026 Workbook Now
          </button>
        </div>
      </form>

      {/* Local JSON Export / Import */}
      <div className="glass-card rounded-2xl p-6 space-y-3">
        <h3 className="font-display font-bold text-[#0F172A] text-base">Local JSON Backup &amp; Restore</h3>
        <p className="text-xs text-slate-600">
          Download a complete portable snapshot of all 2026 staff HR profiles, Caste/Sub-Caste, photos,
          daily earnings, incentives, videos, attendance, salary payouts, old employees, and recovery vault.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Download Full JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 text-[#0F172A] border border-slate-300 hover:bg-slate-200 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Restore from JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Apps Script Setup Guide & Copy-Ready Code */}
      <div className="glass-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-[#0F172A] text-base">
              Google Apps Script Backend (Creates All 2026 Tabs Automatically)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tabs: Jan 2026 – Dec 2026, Daily Incentives 2026, Editors Videos 2026, Staff Attendance
              2026, Staff Personal Details (incl. Caste &amp; Sub-Caste), Master Summary 2026, Salary
              Payouts 2026, Old Employees, Recently Deleted &amp; Audit Log.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#0F172A] border border-slate-300 cursor-pointer shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied!' : 'Copy Code.gs'}
          </button>
        </div>

        <ol className="text-xs text-slate-700 list-decimal pl-5 space-y-1">
          <li>
            Create a Google Sheet named <strong className="text-[#0F172A]">WORLDBUILDING PAYMENTS - 2026 Earnings</strong>.
          </li>
          <li>
            Open <strong className="text-[#0F172A]">Extensions → Apps Script</strong>, replace the editor contents with the script
            below, and Save.
          </li>
          <li>
            Click <strong className="text-[#0F172A]">Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Who has
            access: <em>Anyone</em>).
          </li>
          <li>Paste the generated Web App URL above and click <strong className="text-[#0F172A]">Save &amp; Test Connection</strong>.</li>
          <li>
            <em>(Optional 24-Hour Google Drive PDF Backup):</em> Inside Apps Script, select function{' '}
            <code className="text-sky-800 font-semibold">installDaily24HourPdfTrigger</code> and click <strong className="text-[#0F172A]">Run</strong> once to automatically save daily PDFs at 11 PM IST into Google Drive folder <strong className="text-[#0F172A]">WORLDBUILDING PAYMENTS - Daily PDFs 2026</strong>.
          </li>
        </ol>

        <pre className="p-3.5 rounded-xl bg-slate-900 border border-slate-300 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-64">
          {APPS_SCRIPT_SNIPPET}
        </pre>
      </div>
    </div>
  );
};

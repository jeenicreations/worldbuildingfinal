import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  MapPin,
  Navigation,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { AppSettings, DbSyncStatus, SyncStatus } from '../types';
import { fetchBackendHealth } from '../utils/backendApi';
import { formatDateTimeIST } from '../utils/calendar2026';
import { firebaseConfig } from '../utils/firebaseDb';
import { CLOUD_SYNC_URL, isValidCloudSyncUrl } from '../utils/googleSheets';
import { getCurrentPositionPromise } from '../utils/gps';
import APPS_SCRIPT_SNIPPET from '../../google-apps-script/Code.gs?raw';

interface GoogleSheetsSettingsViewProps {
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
    settings.officeLocationName || 'WORLDBUILDING Office'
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
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

      {/* Office GPS Geofencing Settings */}
      <div className="glass-card rounded-2xl p-6 space-y-4 border border-sky-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-100 border border-sky-200 text-sky-800 flex items-center justify-center">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Office GPS Geofencing &amp; Live Radar Coordinates
              </h3>
              <p className="text-xs text-slate-600">
                Restrict employee portal Check-In / Check-Out to within your allowed office radius.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={gpsDetecting}
            onClick={async () => {
              setGpsDetecting(true);
              try {
                const pos = await getCurrentPositionPromise();
                const latStr = pos.lat.toFixed(6);
                const lngStr = pos.lng.toFixed(6);
                setGpsLat(latStr);
                setGpsLng(lngStr);
                onUpdateSettings({
                  officeLocationName: gpsLocationName.trim() || 'WORLDBUILDING Office',
                  officeLat: Number(latStr),
                  officeLng: Number(lngStr),
                  officeRadiusMeters: Math.max(20, parseInt(gpsRadius, 10) || 100),
                  settingsUpdatedAt: Date.now(),
                });
                setFeedback({
                  ok: true,
                  text: `Office GPS locked to current coordinates (${latStr}, ${lngStr}) within ${
                    Math.max(20, parseInt(gpsRadius, 10) || 100)
                  }m.`,
                });
              } catch (err) {
                setFeedback({
                  ok: false,
                  text: err instanceof Error ? err.message : 'Unable to detect GPS location.',
                });
              } finally {
                setGpsDetecting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer disabled:opacity-60"
          >
            <Navigation className="h-3.5 w-3.5" />
            {gpsDetecting ? 'Detecting GPS...' : 'Use My Current Location as Office'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Office Location Name
            </label>
            <input
              type="text"
              value={gpsLocationName}
              onChange={(e) => setGpsLocationName(e.target.value)}
              placeholder="WORLDBUILDING Office"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Office Latitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={gpsLat}
              onChange={(e) => setGpsLat(e.target.value)}
              placeholder="e.g. 17.385044"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Office Longitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={gpsLng}
              onChange={(e) => setGpsLng(e.target.value)}
              placeholder="e.g. 78.486671"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Allowed Radius (Meters)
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Leave Latitude/Longitude empty if you want to allow check-ins without GPS distance restriction.
          </span>
          <div className="flex items-center gap-2">
            {(gpsLat || gpsLng) && (
              <button
                type="button"
                onClick={() => {
                  setGpsLat('');
                  setGpsLng('');
                  onUpdateSettings({
                    officeLat: null,
                    officeLng: null,
                    settingsUpdatedAt: Date.now(),
                  });
                  setFeedback({ ok: true, text: 'Office GPS geofence cleared.' });
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                Clear GPS
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const parsedLat = gpsLat.trim() ? Number(gpsLat) : null;
                const parsedLng = gpsLng.trim() ? Number(gpsLng) : null;
                if (
                  (parsedLat !== null && !Number.isFinite(parsedLat)) ||
                  (parsedLng !== null && !Number.isFinite(parsedLng))
                ) {
                  setFeedback({ ok: false, text: 'Enter valid numeric Latitude and Longitude.' });
                  return;
                }
                const rad = Math.max(20, parseInt(gpsRadius, 10) || 100);
                onUpdateSettings({
                  officeLocationName: gpsLocationName.trim() || 'WORLDBUILDING Office',
                  officeLat: parsedLat,
                  officeLng: parsedLng,
                  officeRadiusMeters: rad,
                  settingsUpdatedAt: Date.now(),
                });
                setFeedback({
                  ok: true,
                  text:
                    parsedLat !== null && parsedLng !== null
                      ? `Office GPS Geofence saved (${rad}m radius) and synced.`
                      : 'Office location settings saved.',
                });
              }}
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 cursor-pointer"
            >
              Save GPS Settings
            </button>
          </div>
        </div>
      </div>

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

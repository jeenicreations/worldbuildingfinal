import React, { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  CloudOff,
  Database,
  FileDown,
  FileSpreadsheet,
  Gift,
  IdCard,
  IndianRupee,
  Link2,
  Loader2,
  LogOut,
  Radio,
  RefreshCw,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { AccessRole, DbSyncStatus, NavSection, SyncStatus } from '../types';
import { formatISTTimeOnly } from '../utils/calendar2026';
import { isSoundEnabled, setSoundEnabled } from '../utils/sound';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  canGoBack?: boolean;
  onBack?: () => void;
  accessRole: AccessRole;
  onLockOut: () => void;
  syncStatus: SyncStatus;
  syncMessage?: string;
  firebaseStatus: DbSyncStatus;
  firebaseMessage?: string;
  dbSyncStatus: DbSyncStatus;
  dbSyncMessage?: string;
  lastSyncedAt: string | null;
  recentlyDeletedCount: number;
  oldEmployeesCount: number;
  onSyncNow: () => void;
  onDownloadTodayPdf?: () => void;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: NavSection;
  label: string;
  subtitle: string;
  glassClass: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'daily-earnings',
    label: 'Daily Earnings Dashboard',
    subtitle: '2026 daily payouts & balances',
    glassClass: 'glass-emerald',
    icon: IndianRupee,
  },
  {
    id: 'daily-incentives',
    label: 'Daily Incentives Tracker',
    subtitle: 'Daily bonuses & additions',
    glassClass: 'glass-cyan',
    icon: Gift,
  },
  {
    id: 'editors-videos',
    label: 'Editors (Daily Videos Log)',
    subtitle: 'Date-wise edited video counts',
    glassClass: 'glass-sky',
    icon: Video,
  },
  {
    id: 'staff-attendance',
    label: 'Staff Attendance (Live Camera)',
    subtitle: 'Manual Snap + Auto Face Kiosk',
    glassClass: 'glass-amber',
    icon: CalendarCheck,
  },
  {
    id: 'own-staff-attendance',
    label: 'Own Staff Attendance',
    subtitle: 'ID-to-link Front Camera portal',
    glassClass: 'glass-emerald',
    icon: Link2,
  },
  {
    id: 'office-radar',
    label: 'Office Radar (Live GPS)',
    subtitle: 'Inside office, break & meters away',
    glassClass: 'glass-teal',
    icon: Radio,
  },
  {
    id: 'staff-details',
    label: 'Staff Personal Details (HR & ID)',
    subtitle: 'Sequential IDs, Caste, Aadhaar, Copy Link',
    glassClass: 'glass-violet',
    icon: IdCard,
  },
  {
    id: 'salary-payouts',
    label: 'Salary Taken / Payouts Log',
    subtitle: 'Withdrawals & next-month cycle',
    glassClass: 'glass-coral',
    icon: Wallet,
  },
  {
    id: 'old-employees',
    label: 'Old Employees Archive',
    subtitle: 'ID transfer & month-locked totals',
    glassClass: 'glass-teal',
    icon: Archive,
  },
  {
    id: 'recently-deleted',
    label: 'Recently Deleted',
    subtitle: 'Password-protected recovery vault',
    glassClass: 'glass-crimson',
    icon: Trash2,
  },
  {
    id: 'sheets-settings',
    label: 'Cloud DB & Backup Settings',
    subtitle: 'Firebase Live DB, Sheets & JSON',
    glassClass: 'glass-indigo',
    icon: FileSpreadsheet,
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onSelectSection,
  canGoBack = false,
  onBack,
  accessRole,
  onLockOut,
  syncStatus,
  syncMessage,
  firebaseStatus,
  firebaseMessage,
  dbSyncStatus,
  dbSyncMessage,
  lastSyncedAt,
  recentlyDeletedCount,
  oldEmployeesCount,
  onSyncNow,
  onDownloadTodayPdf,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleNavigate = (section: NavSection) => {
    onSelectSection(section);
    setDrawerOpen(false);
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col overflow-x-hidden">
      {/* Crisp White Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {canGoBack && onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Go Back"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-extrabold text-[#0F172A] shrink-0 cursor-pointer shadow-2xs transition-all"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            )}

            {/* Hamburger Menu Icon (☰ — three parallel horizontal lines) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Navigation Menu"
              className="h-10 w-10 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-all"
            >
              <span className="w-5 h-0.5 bg-[#0F172A] rounded-full block" />
              <span className="w-5 h-0.5 bg-[#0F172A] rounded-full block" />
              <span className="w-5 h-0.5 bg-[#0F172A] rounded-full block" />
            </button>

            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-xl font-extrabold tracking-tight text-[#0F172A] truncate">
                WORLDBUILDING PAYMENTS
              </h1>
              <p className="text-[10px] sm:text-xs font-semibold tracking-wider text-slate-600 uppercase truncate">
                EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-BRANCH GPS FACE-MATCH ATTENDANCE &amp; HR RECORDS
              </p>
            </div>
          </div>

          {/* Clean Status Pills (Sound Toggle + Firebase + API DB + Google Sheets + PDF) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-sound="none"
              onClick={handleToggleSound}
              title={soundOn ? 'UI Sound Effects: ON (Click to Mute)' : 'UI Sound Effects: OFF (Click to Enable)'}
              aria-label={soundOn ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                soundOn
                  ? 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden lg:inline">{soundOn ? 'Sound' : 'Muted'}</span>
            </button>

            {/* Firebase Live Cloud Database Pill */}
            <button
              type="button"
              onClick={() => handleNavigate('sheets-settings')}
              title={firebaseMessage || 'Firebase Firestore Live Sync (srikanthmentneo)'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                firebaseStatus === 'synced'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : firebaseStatus === 'syncing' || firebaseStatus === 'checking'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : firebaseStatus === 'error'
                  ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {firebaseStatus === 'syncing' || firebaseStatus === 'checking' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
              ) : (
                <Database className="h-3.5 w-3.5 text-emerald-700" />
              )}
              <span className="hidden md:inline">
                {firebaseStatus === 'synced'
                  ? 'Firebase Live ✓'
                  : firebaseStatus === 'syncing'
                  ? 'Saving Firebase...'
                  : firebaseStatus === 'checking'
                  ? 'Connecting Firebase...'
                  : firebaseStatus === 'error'
                  ? 'Firebase Setup'
                  : 'Firebase Offline'}
              </span>
              <span className="md:hidden">FB</span>
            </button>

            {dbSyncStatus === 'synced' && (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                title={dbSyncMessage || 'Express + Firebase API Backend Synced'}
                className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
              >
                <Database className="h-3.5 w-3.5 text-emerald-700" />
                API DB ✓
              </button>
            )}

            {syncStatus === 'synced' && (
              <span
                title={syncMessage || 'Two-way cloud sync active'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span className="hidden sm:inline">
                  Live Cloud Synced ✓
                  {lastSyncedAt ? ` • ${formatISTTimeOnly(new Date(lastSyncedAt))}` : ''}
                </span>
                <span className="sm:hidden">Synced ✓</span>
              </span>
            )}

            {syncStatus === 'syncing' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">Syncing...</span>
              </span>
            )}

            {syncStatus === 'error' && (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                title={syncMessage || 'Sync failed — check Google Sheets settings'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer"
              >
                <CloudOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync Error</span>
              </button>
            )}

            {syncStatus === 'not-configured' && firebaseStatus !== 'synced' ? (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Connect Cloud DB</span>
                <span className="sm:hidden">Sync</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing' || firebaseStatus === 'syncing'}
                title="Sync Mobile & Laptop with Firebase & Google Sheets now"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-slate-900 text-white border border-slate-900 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    syncStatus === 'syncing' || firebaseStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
                <span>Sync Now ↻</span>
              </button>
            )}

            {onDownloadTodayPdf && (
              <button
                type="button"
                onClick={onDownloadTodayPdf}
                title="Download Daily PDF Report"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLockOut}
              title={`Current Role: ${
                accessRole === 'owner' ? 'Owner Full Access' : 'Manager (Current Week Only)'
              } — Click to Lock / Switch Access`}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                accessRole === 'owner'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
              }`}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {accessRole === 'owner' ? 'Owner' : 'Manager'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer with Preserved Glass-Tinted Menu Pills */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[88vw] h-full bg-white border-r border-slate-200 shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-display text-sm font-extrabold text-[#0F172A] tracking-tight">
                  WORLDBUILDING PAYMENTS
                </div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  2026 Navigation Menu
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-xl text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {NAV_ITEMS.filter((item) => {
                if (accessRole === 'manager') {
                  return (
                    item.id !== 'salary-payouts' &&
                    item.id !== 'recently-deleted' &&
                    item.id !== 'old-employees'
                  );
                }
                return true;
              }).map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const countBadge =
                  item.id === 'recently-deleted' && recentlyDeletedCount > 0
                    ? recentlyDeletedCount
                    : item.id === 'old-employees' && oldEmployeesCount > 0
                    ? oldEmployeesCount
                    : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`glass-nav-pill ${item.glassClass} ${
                      isActive ? 'is-active ring-2 ring-slate-900/20' : ''
                    } w-full text-left px-3.5 py-3 rounded-2xl flex items-center gap-3 cursor-pointer`}
                  >
                    <div className="h-9 w-9 rounded-xl bg-white/75 border border-black/10 flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold leading-snug truncate">{item.label}</div>
                      <div className="text-[11px] opacity-85 truncate">{item.subtitle}</div>
                    </div>
                    {countBadge !== null && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#0F172A] text-white tabular-nums shrink-0">
                        {countBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="px-5 py-3 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Year 2026 • IST Engine</span>
              <span className="font-mono font-semibold text-slate-700">LIGHT-v2</span>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {firebaseStatus === 'error' && activeSection !== 'sheets-settings' && (
          <div className="glass-accent-magenta rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-sm font-bold text-rose-800">
                FIREBASE FIRESTORE PERMISSIONS NOTICE (srikanthmentneo)
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                {firebaseMessage ||
                  'Check Firestore Database rules in Firebase Console so Mobile & Laptop sync in real time.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNavigate('sheets-settings')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shrink-0"
            >
              <Database className="h-3.5 w-3.5" />
              Open Cloud DB Settings
            </button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
};

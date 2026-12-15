import React, { useState } from 'react';
import {
  Archive,
  CalendarCheck,
  CheckCircle2,
  CloudOff,
  Database,
  FileDown,
  FileSpreadsheet,
  Gift,
  IdCard,
  IndianRupee,
  Loader2,
  RefreshCw,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { DbSyncStatus, NavSection, SyncStatus } from '../types';
import { formatISTTimeOnly } from '../utils/calendar2026';
import { isSoundEnabled, setSoundEnabled } from '../utils/sound';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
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
    label: 'Staff Attendance (Dual Camera)',
    subtitle: 'Manual Snap + Auto Face Kiosk',
    glassClass: 'glass-amber',
    icon: CalendarCheck,
  },
  {
    id: 'staff-details',
    label: 'Staff Personal Details (HR & ID)',
    subtitle: 'Sequential IDs, Caste, Aadhaar, Device',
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
    <div className="relative min-h-screen text-slate-100 flex flex-col overflow-x-hidden">
      {/* Fixed Luxury Aurora Ambient Glowing Orbs Canvas */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div
          className="aurora-orb absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full blur-[120px] opacity-35"
          style={{ background: 'radial-gradient(circle, #00f5ff 0%, transparent 70%)' }}
        />
        <div
          className="aurora-orb absolute top-1/4 -right-24 h-[440px] w-[440px] rounded-full blur-[130px] opacity-30"
          style={{
            background: 'radial-gradient(circle, #b84dff 0%, transparent 70%)',
            animationDelay: '-5s',
          }}
        />
        <div
          className="aurora-orb absolute bottom-0 left-1/4 h-[380px] w-[380px] rounded-full blur-[120px] opacity-25"
          style={{
            background: 'radial-gradient(circle, #00ff9d 0%, transparent 70%)',
            animationDelay: '-9s',
          }}
        />
        <div
          className="aurora-orb absolute -bottom-24 right-1/5 h-[360px] w-[360px] rounded-full blur-[120px] opacity-25"
          style={{
            background: 'radial-gradient(circle, #ff2a85 0%, transparent 70%)',
            animationDelay: '-12s',
          }}
        />
        <div
          className="aurora-orb absolute top-10 left-1/2 h-[260px] w-[260px] rounded-full blur-[110px] opacity-20"
          style={{
            background: 'radial-gradient(circle, #ffd700 0%, transparent 70%)',
            animationDelay: '-3s',
          }}
        />
      </div>

      {/* Luxury Frosted Glass Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#070a16]/75 backdrop-blur-xl border-b border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.55)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Hamburger Menu Icon (☰ — three parallel horizontal lines) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Navigation Menu"
              className="h-10 w-10 rounded-xl border border-cyan-400/35 bg-white/10 hover:bg-cyan-500/20 flex flex-col items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-all shadow-[0_0_16px_-4px_rgba(0,245,255,0.45)]"
            >
              <span className="w-5 h-0.5 bg-cyan-200 rounded-full block shadow-[0_0_6px_rgba(0,245,255,0.9)]" />
              <span className="w-5 h-0.5 bg-emerald-200 rounded-full block shadow-[0_0_6px_rgba(0,255,157,0.9)]" />
              <span className="w-5 h-0.5 bg-violet-200 rounded-full block shadow-[0_0_6px_rgba(184,77,255,0.9)]" />
            </button>

            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-xl font-extrabold tracking-wide neon-title truncate">
                WORLDBUILDING PAYMENTS
              </h1>
              <p className="font-rajdhani text-[10px] sm:text-xs font-bold tracking-widest text-cyan-200/80 uppercase truncate">
                EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-MODE CAMERA ATTENDANCE &amp; HR RECORDS
              </p>
            </div>
          </div>

          {/* Luminous Glass Status Pills (Sound Toggle + MongoDB + Google Sheets + PDF) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-sound="none"
              onClick={handleToggleSound}
              title={soundOn ? 'UI Sound Effects: ON (Click to Mute)' : 'UI Sound Effects: OFF (Click to Enable)'}
              aria-label={soundOn ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                soundOn
                  ? 'bg-cyan-500/18 text-cyan-100 border-cyan-400/40 hover:bg-cyan-500/28 shadow-[0_0_12px_-4px_rgba(0,245,255,0.5)]'
                  : 'bg-white/8 text-slate-400 border-white/15 hover:bg-white/12'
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
                  ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/50 hover:bg-emerald-500/30 shadow-[0_0_14px_-4px_rgba(0,255,157,0.55)]'
                  : firebaseStatus === 'syncing' || firebaseStatus === 'checking'
                  ? 'bg-amber-500/20 text-amber-100 border-amber-400/45'
                  : firebaseStatus === 'error'
                  ? 'bg-rose-500/22 text-rose-200 border-rose-400/45 hover:bg-rose-500/32'
                  : 'bg-white/10 text-slate-300 border-white/18 hover:bg-white/16'
              }`}
            >
              {firebaseStatus === 'syncing' || firebaseStatus === 'checking' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
              ) : (
                <Database className="h-3.5 w-3.5 text-emerald-300" />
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
                className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer bg-emerald-500/18 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/28"
              >
                <Database className="h-3.5 w-3.5" />
                API DB ✓
              </button>
            )}

            {syncStatus === 'synced' && (
              <span
                title={syncMessage || 'Two-way cloud sync active'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-100 border border-emerald-400/45 shadow-[0_0_14px_-4px_rgba(0,255,157,0.5)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="hidden sm:inline">
                  Live Cloud Synced ✓
                  {lastSyncedAt ? ` • ${formatISTTimeOnly(new Date(lastSyncedAt))}` : ''}
                </span>
                <span className="sm:hidden">Synced ✓</span>
              </span>
            )}

            {syncStatus === 'syncing' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-cyan-500/20 text-cyan-100 border border-cyan-400/45">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">Syncing...</span>
              </span>
            )}

            {syncStatus === 'error' && (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                title={syncMessage || 'Sync failed — check Google Sheets settings'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-rose-500/22 text-rose-200 border border-rose-400/45 hover:bg-rose-500/32 cursor-pointer"
              >
                <CloudOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync Error</span>
              </button>
            )}

            {syncStatus === 'not-configured' && firebaseStatus !== 'synced' ? (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-indigo-500/22 text-indigo-100 border border-indigo-400/45 hover:bg-indigo-500/32 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-cyan-500/80 to-violet-600/80 text-white border border-cyan-300/50 hover:brightness-110 shadow-[0_0_16px_-4px_rgba(0,245,255,0.6)] disabled:opacity-50 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-white/10 text-amber-200 border border-amber-400/40 hover:bg-amber-500/20 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer with Luminous Neon-Glass Menu Pills */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#02040a]/75 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[88vw] h-full glass-panel-dark border-r border-white/20 flex flex-col">
            <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between">
              <div>
                <div className="font-display text-sm font-extrabold neon-title tracking-wide">
                  WORLDBUILDING PAYMENTS
                </div>
                <div className="text-[11px] font-semibold text-cyan-200/75 uppercase tracking-wider">
                  2026 Neon Glass Menu
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {NAV_ITEMS.map((item) => {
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
                      isActive ? 'is-active ring-2 ring-cyan-300/60' : ''
                    } w-full text-left px-3.5 py-3 rounded-2xl flex items-center gap-3 cursor-pointer`}
                  >
                    <div className="h-9 w-9 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold leading-snug truncate">{item.label}</div>
                      <div className="text-[11px] opacity-85 truncate">{item.subtitle}</div>
                    </div>
                    {countBadge !== null && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-black/40 border border-white/30 text-white tabular-nums shrink-0">
                        {countBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="px-5 py-3 border-t border-white/15 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Year 2026 • IST Engine</span>
              <span className="font-mono text-cyan-300">NEON-v2</span>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {firebaseStatus === 'error' && activeSection !== 'sheets-settings' && (
          <div className="glass-accent-magenta rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-sm font-bold neon-magenta">
                FIREBASE FIRESTORE PERMISSIONS NOTICE (srikanthmentneo)
              </div>
              <p className="text-xs text-slate-200 mt-0.5">
                {firebaseMessage ||
                  'Check Firestore Database rules in Firebase Console so Mobile & Laptop sync in real time.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNavigate('sheets-settings')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-500 to-amber-500 text-white border border-rose-300/60 hover:brightness-110 cursor-pointer shrink-0"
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

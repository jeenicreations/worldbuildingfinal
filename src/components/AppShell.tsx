import React, { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Award,
  CalendarCheck,
  CheckCircle2,
  CloudOff,
  Coins,
  Database,
  FileDown,
  FileSpreadsheet,
  Gift,
  Home,
  IdCard,
  IndianRupee,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { AccessRole, DbSyncStatus, NavSection, SyncStatus } from '../types';
import { formatISTTimeOnly } from '../utils/calendar2026';
import { isSoundEnabled, setSoundEnabled } from '../utils/sound';
import { DownloadAppButton } from './DownloadAppButton';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenStaffCategory?: (category: 'all' | 'telecaller' | 'editor') => void;
  canGoBack?: boolean;
  onBack?: () => void;
  accessRole: AccessRole;
  onLockOut: () => void;
  coinsPool?: number;
  syncStatus: SyncStatus;
  syncMessage?: string;
  firebaseStatus: DbSyncStatus;
  firebaseMessage?: string;
  dbSyncStatus: DbSyncStatus;
  dbSyncMessage?: string;
  lastSyncedAt: string | null;
  recentlyDeletedCount: number;
  oldEmployeesCount: number;
  submittedLeadsCount?: number;
  unreadMessagesCount?: number;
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
    id: 'staff-working-data',
    label: 'Staff Working Data',
    subtitle: 'Square Photo Grid • Editors (Red) • Telecallers (Green)',
    glassClass: 'glass-emerald',
    icon: LayoutGrid,
  },
  {
    id: 'editors-videos',
    label: 'Editors (Video & Return Box)',
    subtitle: 'Daily videos & Google Maps leads',
    glassClass: 'glass-sky',
    icon: Video,
  },
  {
    id: 'leads-vault',
    label: 'Google Data Leads (Editors)',
    subtitle: 'Sector-wise leads with Copy All',
    glassClass: 'glass-indigo',
    icon: Lock,
  },
  {
    id: 'staff-messages',
    label: 'Staff Messages Inbox',
    subtitle: 'Text, voice notes & photos from staff',
    glassClass: 'glass-cyan',
    icon: MessageSquare,
  },
  {
    id: 'staff-attendance',
    label: 'Staff Attendance (P / A Log)',
    subtitle: 'Morning In + Evening Out = P • 11 AM Alert',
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
    label: 'Staff Personal Details',
    subtitle: 'Sequential IDs, Caste, Aadhaar, Copy Link',
    glassClass: 'glass-violet',
    icon: IdCard,
  },
  {
    id: 'owner-details',
    label: 'Owner Details',
    subtitle: 'Owner Photo, Phone & Live GPS Attendance',
    glassClass: 'glass-amber',
    icon: ShieldCheck,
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
  onOpenStaffCategory,
  canGoBack = false,
  onBack,
  accessRole,
  onLockOut,
  coinsPool = 0,
  syncStatus,
  syncMessage,
  firebaseStatus,
  firebaseMessage,
  dbSyncStatus,
  dbSyncMessage,
  lastSyncedAt,
  recentlyDeletedCount,
  oldEmployeesCount,
  submittedLeadsCount = 0,
  unreadMessagesCount = 0,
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
    <div className="relative min-h-screen bg-[#F8F9FA] text-[#0D0D0D] flex flex-col overflow-x-hidden">
      {/* CRED-Inspired Crisp White Sticky Top Header Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {canGoBack && onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Go Back"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 h-9 rounded-full border border-gray-300 bg-white hover:bg-gray-100 text-xs font-extrabold text-[#0D0D0D] shrink-0 cursor-pointer transition-all"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}

            {/* Hamburger Menu Icon (☰) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Navigation Menu"
              className="h-9 w-9 rounded-full border border-gray-300 bg-white hover:bg-gray-100 flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer transition-all"
            >
              <span className="w-4 h-0.5 bg-[#0D0D0D] rounded-full block" />
              <span className="w-4 h-0.5 bg-[#0D0D0D] rounded-full block" />
              <span className="w-4 h-0.5 bg-[#0D0D0D] rounded-full block" />
            </button>

            <div className="h-9 w-12 sm:h-10 sm:w-14 rounded-xl bg-black border border-neutral-800 overflow-hidden shrink-0 shadow-xs">
              <img
                src="/worldbuilding-logo.jpg"
                alt="WORLDBUILDING"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-[#0D0D0D] uppercase truncate">
                WORLDBUILDING PAYMENTS
              </h1>
              <p className="text-[9px] sm:text-[11px] font-semibold tracking-wider text-neutral-500 uppercase truncate">
                EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO LOG, DUAL-BRANCH GPS ATTENDANCE &amp; STAFF RECORDS
              </p>
            </div>
          </div>

          {/* Right Header Pills: Gold Coins Pill + ↓ MOD APK + Live Cloud Synced + Sound + Lock */}
          <div className="flex items-center gap-1.5 shrink-0">
            {accessRole === 'owner' && unreadMessagesCount > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('staff-messages')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer shrink-0 tabular-nums"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>{unreadMessagesCount}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNavigate('daily-incentives')}
              title="Assured Daily Rewards & Incentive Coins Pool"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-extrabold bg-[#FEF3C7] text-[#78350F] border border-[#D4AF37] hover:brightness-95 cursor-pointer tabular-nums shrink-0"
            >
              <Coins className="h-3.5 w-3.5 text-[#B45309] shrink-0" />
              <span>{coinsPool.toLocaleString('en-IN')}</span>
              <span className="hidden sm:inline">coins</span>
            </button>

            <div className="hidden sm:block">
              <DownloadAppButton compact label="MOD APK" />
            </div>

            {firebaseStatus === 'synced' || syncStatus === 'synced' ? (
              <button
                type="button"
                onClick={onSyncNow}
                title={syncMessage || firebaseMessage || 'Two-way cloud sync active'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer shrink-0"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="hidden lg:inline">
                  Live Cloud Synced ✓
                  {lastSyncedAt ? ` • ${formatISTTimeOnly(new Date(lastSyncedAt))}` : ''}
                </span>
                <span className="lg:hidden">Synced ✓</span>
              </button>
            ) : syncStatus === 'syncing' || firebaseStatus === 'syncing' || firebaseStatus === 'checking' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-[#0D0D0D] border border-gray-300 shrink-0">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">Syncing...</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                title={syncMessage || firebaseMessage || 'Cloud Sync Settings'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
              >
                <CloudOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync Setup</span>
              </button>
            )}

            {dbSyncStatus === 'synced' && (
              <button
                type="button"
                onClick={() => handleNavigate('sheets-settings')}
                title={dbSyncMessage || 'API Backend Synced'}
                className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200 cursor-pointer"
              >
                <Database className="h-3.5 w-3.5" />
                API ✓
              </button>
            )}

            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncStatus === 'syncing' || firebaseStatus === 'syncing'}
              title="Sync Mobile & Laptop now"
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-white text-[#0D0D0D] border border-gray-300 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  syncStatus === 'syncing' || firebaseStatus === 'syncing' ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden xl:inline">Sync</span>
            </button>

            {onDownloadTodayPdf && (
              <button
                type="button"
                onClick={onDownloadTodayPdf}
                title="Download Daily PDF Report"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-white text-[#0D0D0D] border border-gray-300 hover:bg-gray-100 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">PDF</span>
              </button>
            )}

            <button
              type="button"
              data-sound="none"
              onClick={handleToggleSound}
              title={soundOn ? 'Sound: ON' : 'Sound: Muted'}
              aria-label={soundOn ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              className={`inline-flex items-center justify-center h-8 w-8 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                soundOn
                  ? 'bg-white text-[#0D0D0D] border-gray-300 hover:bg-gray-100'
                  : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200'
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onLockOut}
              title={`Current Role: ${
                accessRole === 'owner' ? 'Owner Full Access' : 'Manager (Current Week Only)'
              } — Click to Lock / Switch Access`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border border-gray-300 bg-white text-[#0D0D0D] hover:bg-gray-100 cursor-pointer shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {accessRole === 'owner' ? 'Owner' : 'Manager'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer (`☰` & `MORE` — Includes TELECALLERS & EDITORS Two-Column Split) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-88 max-w-[90vw] h-full bg-white border-r border-gray-200 shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-12 rounded-xl bg-black border border-neutral-800 overflow-hidden shrink-0">
                  <img
                    src="/worldbuilding-logo.jpg"
                    alt="WORLDBUILDING"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold text-[#0D0D0D] uppercase tracking-tight truncate">
                    WORLDBUILDING PAYMENTS
                  </div>
                  <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider truncate">
                    Modules &amp; Role Columns
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-full text-neutral-600 hover:text-[#0D0D0D] hover:bg-gray-100 cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Mobile Quick MOD APK inside More Drawer */}
              <div className="sm:hidden">
                <DownloadAppButton fullWidth label="MOD APK / Download App" />
              </div>

              {/* Dedicated Two-Column Role Split: TELECALLERS | EDITORS */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 px-1">
                    Telecallers Column
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('daily-earnings')}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs font-bold text-[#0D0D0D] hover:bg-emerald-50 cursor-pointer"
                  >
                    Daily Earnings
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('daily-incentives')}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs font-bold text-[#0D0D0D] hover:bg-emerald-50 cursor-pointer"
                  >
                    Incentives
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenStaffCategory?.('telecaller');
                      handleNavigate(accessRole === 'manager' ? 'staff-working-data' : 'staff-details');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                  >
                    Telecaller Staff
                  </button>
                </div>

                <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#DC2626] px-1">
                    Editors Column
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('editors-videos')}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-[#0D0D0D] hover:bg-rose-50 cursor-pointer"
                  >
                    Daily Videos Log
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenStaffCategory?.('editor');
                      handleNavigate(accessRole === 'manager' ? 'staff-working-data' : 'staff-details');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C] cursor-pointer"
                  >
                    Editor Staff
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {NAV_ITEMS.filter((item) => {
                  if (accessRole === 'manager') {
                    return (
                      item.id !== 'salary-payouts' &&
                      item.id !== 'recently-deleted' &&
                      item.id !== 'old-employees' &&
                      item.id !== 'staff-messages' &&
                      item.id !== 'sheets-settings' &&
                      item.id !== 'staff-details'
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
                      : item.id === 'leads-vault' && submittedLeadsCount > 0
                      ? submittedLeadsCount
                      : item.id === 'staff-messages' && unreadMessagesCount > 0
                      ? unreadMessagesCount
                      : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`glass-nav-pill ${item.glassClass} ${
                        isActive ? 'is-active ring-2 ring-[#0D0D0D]' : ''
                      } w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center gap-3 cursor-pointer`}
                    >
                      <div className="h-8 w-8 rounded-xl bg-white/85 border border-black/10 flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold leading-snug truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] sm:text-[11px] opacity-85 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                      {countBadge !== null && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#0D0D0D] text-white tabular-nums shrink-0">
                          {countBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="px-5 py-3 border-t border-gray-200 text-[11px] text-neutral-500 flex items-center justify-between">
              <span>Year 2026 • IST Engine</span>
              <span className="font-mono font-semibold text-[#0D0D0D]">CRED-2026</span>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area (Generous bottom padding for fixed Obsidian Dock + raised UPI button) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-32 space-y-5">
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

      {/* Fixed Obsidian Black Bottom Navigation Dock with Elevated Center UPI Button (CRED Style) */}
      <nav
        aria-label="Primary Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#0D0D0D] text-white border-t border-neutral-800 shadow-[0_-8px_30px_rgba(0,0,0,0.18)]"
      >
        <div className="max-w-3xl mx-auto px-3 sm:px-6 h-16 grid grid-cols-5 items-center">
          {/* 1. HOME */}
          <button
            type="button"
            onClick={() => handleNavigate('daily-earnings')}
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer transition-colors ${
              activeSection === 'daily-earnings'
                ? 'text-white'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Home className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-[10px] font-extrabold tracking-wider uppercase">HOME</span>
          </button>

          {/* 2. STAFF */}
          <button
            type="button"
            onClick={() =>
              handleNavigate(accessRole === 'manager' ? 'staff-working-data' : 'staff-details')
            }
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer transition-colors ${
              activeSection === 'staff-details' || activeSection === 'staff-working-data'
                ? 'text-white'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Users className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-[10px] font-extrabold tracking-wider uppercase">STAFF</span>
          </button>

          {/* 3. Elevated Center Circular UPI Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() =>
                handleNavigate(accessRole === 'manager' ? 'staff-attendance' : 'salary-payouts')
              }
              title={
                accessRole === 'manager'
                  ? 'Live Attendance Roster'
                  : 'Payments, Salary Taken, Pay Slips & UPI Payouts'
              }
              className="-mt-6 h-14 w-14 rounded-full bg-[#0D0D0D] border-4 border-white shadow-xl flex flex-col items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer ring-1 ring-neutral-800"
            >
              <span className="font-display text-xs font-black tracking-widest">UPI</span>
              <span className="h-0.5 w-5 bg-[#D4AF37] rounded-full mt-0.5" />
            </button>
          </div>

          {/* 4. REWARDS */}
          <button
            type="button"
            onClick={() => handleNavigate('daily-incentives')}
            className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer transition-colors ${
              activeSection === 'daily-incentives'
                ? 'text-[#FEF3C7]'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Award className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-[10px] font-extrabold tracking-wider uppercase">REWARDS</span>
          </button>

          {/* 5. MORE */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 h-full text-neutral-400 hover:text-white cursor-pointer transition-colors"
          >
            <LayoutGrid className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-[10px] font-extrabold tracking-wider uppercase">MORE</span>
          </button>
        </div>
      </nav>
    </div>
  );
};

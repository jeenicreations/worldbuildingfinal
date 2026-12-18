import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Cake,
  CalendarCheck,
  CheckCircle2,
  Coffee,
  Coins,
  FileCheck2,
  Fingerprint,
  Gift,
  IndianRupee,
  LogOut,
  MapPin,
  ShieldAlert,
  Smartphone,
  Video,
  X,
} from 'lucide-react';
import {
  AdminAccessGate,
  clearSavedAccessRole,
  getSavedAccessRole,
} from './components/AdminAccessGate';
import { AppShell } from './components/AppShell';
import { DownloadAppButton } from './components/DownloadAppButton';
import { EmployeeStatementModal } from './components/EmployeeStatementModal';
import { PasswordModal } from './components/PasswordModal';
import { ResignModal } from './components/ResignModal';
import { StaffProfileDetailModal } from './components/StaffProfileDetailModal';
import { StaffProfileFormModal } from './components/StaffProfileFormModal';
import { TakeSalaryModal } from './components/TakeSalaryModal';
import { useAppStore } from './store/useAppStore';
import {
  AccessRole,
  EarningsEmployee,
  EditorProfile,
  NavSection,
  OldEmployeeRecord,
  RecentlyDeletedItem,
  SalaryPayout,
  StaffProfile,
} from './types';
import {
  getCurrentWeekBoundsIST,
  getISTHourMinute,
  getMonthMetaFromIso,
  getTodayIST2026,
  getYesterdayIST2026,
} from './utils/calendar2026';
import {
  getSavedStaffApkEmpId,
  isStaffApkModeFromSearch,
  parseEmployeePortalIdFromSearch,
  saveStaffApkEmpId,
} from './utils/empLink';
import {
  formatEmployeeDisplayName,
  formatINR,
  isAttendanceRecordPresent,
  isEditorStaff,
} from './utils/format';
import { downloadDailyPdfReport } from './utils/pdfReport';
import {
  completePendingOwnerFingerprintTrial,
  getPendingOwnerBiometric,
  isAndroidMobile,
  isInsideIframe,
  isOwnerBiometricReadyOnDevice,
  setupAndTrialOwnerFingerprint,
} from './utils/biometricAuth';
import { installGlobalTapSoundListener, playAlertTone, playSuccessChime } from './utils/sound';
import { DailyEarningsView } from './views/DailyEarningsView';
import { DailyIncentivesView } from './views/DailyIncentivesView';
import { EditorsVideosView } from './views/EditorsVideosView';
import { EmployeePortalView, SpotlightEarner } from './views/EmployeePortalView';
import { GoogleSheetsSettingsView } from './views/GoogleSheetsSettingsView';
import { OfficeRadarView } from './views/OfficeRadarView';
import { OldEmployeesView } from './views/OldEmployeesView';
import { OwnStaffAttendanceView } from './views/OwnStaffAttendanceView';
import { OwnerLeadsVaultView } from './views/OwnerLeadsVaultView';
import { OwnerMessagesInboxView } from './views/OwnerMessagesInboxView';
import { RecentlyDeletedView } from './views/RecentlyDeletedView';
import { SalaryPayoutsView } from './views/SalaryPayoutsView';
import { StaffAttendanceView } from './views/StaffAttendanceView';
import { StaffPersonalDetailsView, StaffCategoryFilter } from './views/StaffPersonalDetailsView';

interface PasswordPromptState {
  title: string;
  description: string;
  confirmLabel: string;
  dangerPermanent: boolean;
  onVerified: () => void;
}

interface ResignPromptState {
  target:
    | { type: 'earnings'; employeeId: string }
    | { type: 'staff'; staffId: number }
    | { type: 'attendance'; staffId: number }
    | { type: 'editors'; editorId: string };
  label: string;
  hasLinked: boolean;
}

const PDF_DOWNLOADED_KEY = 'wb_downloaded_pdf_dates_2026_v1';

function getDownloadedPdfDates(): string[] {
  try {
    const raw = localStorage.getItem(PDF_DOWNLOADED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function markPdfDateDownloaded(isoDate: string) {
  const existing = new Set(getDownloadedPdfDates());
  existing.add(isoDate);
  try {
    localStorage.setItem(PDF_DOWNLOADED_KEY, JSON.stringify(Array.from(existing)));
  } catch {
    // ignore quota issues
  }
}

export default function App() {
  const [portalEmpId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseEmployeePortalIdFromSearch(window.location.search);
  });
  const [staffApkMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isStaffApkModeFromSearch(window.location.search) : false
  );
  const [staffApkEmpId, setStaffApkEmpId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const fromUrl = parseEmployeePortalIdFromSearch(window.location.search);
    if (fromUrl !== null && isStaffApkModeFromSearch(window.location.search)) {
      saveStaffApkEmpId(fromUrl);
      return fromUrl;
    }
    return isStaffApkModeFromSearch(window.location.search) ? getSavedStaffApkEmpId() : null;
  });
  const [staffApkInput, setStaffApkInput] = useState('');
  const [staffApkError, setStaffApkError] = useState('');

  const [accessRole, setAccessRole] = useState<AccessRole | null>(() => getSavedAccessRole());

  const {
    store,
    staffById,
    earningsEmpById,
    syncStatus,
    syncMessage,
    cloudHydrated,
    firebaseStatus,
    firebaseMessage,
    syncFirebaseNow,
    pullFromFirebaseNow,
    testFirebaseNow,
    syncNow,
    pushSheetsFullNow,
    dbSyncStatus,
    dbSyncMessage,
    syncDbNow,
    pullFromDbNow,
    addStaffProfile,
    updateStaffProfile,
    deleteStaffProfile,
    addEarningsEmployee,
    linkEarningsEmployeeToStaff,
    setDailyEarning,
    deleteDailyEarning,
    setDailyIncentive,
    deleteDailyIncentive,
    deleteEarningsEmployee,
    resignEmployee,
    deleteOldEmployee,
    addStaffToAttendance,
    populateAllStaffToAttendance,
    checkInStaffAttendance,
    checkOutStaffAttendance,
    recordStaffGpsPing,
    toggleStaffBreakStatus,
    deleteDailyAttendanceMark,
    deleteAttendanceRosterEntry,
    addEditorProfile,
    linkEditorToStaff,
    setDailyVideoCount,
    setEditorDailyVideoBreakdown,
    deleteDailyVideoCount,
    deleteEditorProfile,
    addSalaryPayout,
    deleteSalaryPayout,
    restoreDeletedItem,
    permanentlyDeleteItem,
    submitEditorLead,
    deleteSubmittedLead,
    sendStaffChatMessage,
    markStaffMessagesReadByOwner,
    markStaffMessagesReadByStaff,
    deleteStaffChatMessage,
    updateSettings,
    exportJsonBackup,
    importJsonBackup,
  } = useAppStore(true);

  const [activeSection, setActiveSection] = useState<NavSection>('daily-earnings');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState<StaffCategoryFilter>('all');
  const [sectionHistory, setSectionHistory] = useState<NavSection[]>([]);
  const activeSectionRef = useRef<NavSection>(activeSection);
  activeSectionRef.current = activeSection;
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIST2026());
  const [pdfToast, setPdfToast] = useState<string | null>(null);
  const [ownerLunchBanner, setOwnerLunchBanner] = useState(false);
  const [thumbBusy, setThumbBusy] = useState(false);
  const [thumbError, setThumbError] = useState('');
  const [thumbToast, setThumbToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [thumbEnrolledTick, setThumbEnrolledTick] = useState(0);

  const navigateToSection = useCallback((next: NavSection) => {
    const prev = activeSectionRef.current;
    if (prev === next) return;
    activeSectionRef.current = next;
    setSectionHistory((hist) => [...hist, prev]);
    setActiveSection(next);
    try {
      window.history.pushState({ wbSection: next }, '');
    } catch {
      // ignore history errors
    }
  }, []);

  const handleGoBack = useCallback(() => {
    if (sectionHistory.length > 0) {
      const prev = sectionHistory[sectionHistory.length - 1];
      activeSectionRef.current = prev;
      setSectionHistory((hist) => hist.slice(0, -1));
      setActiveSection(prev);
      return;
    }
    activeSectionRef.current = 'daily-earnings';
    setActiveSection('daily-earnings');
  }, [sectionHistory]);

  useEffect(() => {
    try {
      if (!window.history.state?.wbSection) {
        window.history.replaceState({ wbSection: activeSection }, '');
      }
    } catch {
      // ignore
    }
    const onPopState = (e: PopStateEvent) => {
      const target = e.state?.wbSection as NavSection | undefined;
      if (target) {
        setActiveSection(target);
        setSectionHistory((hist) => (hist.length > 0 ? hist.slice(0, -1) : hist));
      } else {
        setActiveSection('daily-earnings');
        setSectionHistory([]);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const todayIst = getTodayIST2026();
  const yesterdayIst = getYesterdayIST2026();
  const managerWeek = useMemo(() => getCurrentWeekBoundsIST(todayIst), [todayIst]);
  const effectiveSelectedDate =
    accessRole === 'manager' &&
    (selectedDate < managerWeek.weekStartIso || selectedDate > managerWeek.weekEndIso)
      ? todayIst
      : selectedDate;

  const yesterdayTopPerformer = useMemo<SpotlightEarner | null>(() => {
    let bestName = '';
    let bestAmt = 0;
    for (const emp of store.earningsRoster) {
      if (emp.status !== 'active') continue;
      const earn = Number(store.dailyEarnings[emp.id]?.[yesterdayIst]) || 0;
      const inc = Number(store.dailyIncentives[emp.id]?.[yesterdayIst]) || 0;
      const total = earn + inc;
      if (total > bestAmt) {
        bestAmt = total;
        bestName = formatEmployeeDisplayName(emp.fullName, emp.nickname);
      }
    }
    return bestAmt > 0 ? { name: bestName, amount: bestAmt } : null;
  }, [store.earningsRoster, store.dailyEarnings, store.dailyIncentives, yesterdayIst]);

  const homeHeroStats = useMemo(() => {
    let todayEarnings = 0;
    let todayIncentives = 0;
    let weekIncentives = 0;
    let yearIncentives = 0;
    for (const emp of store.earningsRoster) {
      if (emp.status !== 'active') continue;
      todayEarnings += Number(store.dailyEarnings[emp.id]?.[todayIst]) || 0;
      const iMap = store.dailyIncentives[emp.id] || {};
      todayIncentives += Number(iMap[todayIst]) || 0;
      for (const [dt, amt] of Object.entries(iMap)) {
        const val = Number(amt) || 0;
        yearIncentives += val;
        if (dt >= managerWeek.weekStartIso && dt <= managerWeek.weekEndIso) {
          weekIncentives += val;
        }
      }
    }
    let todayVideos = 0;
    for (const ed of store.editorsRoster || []) {
      if (ed.status !== 'active') continue;
      todayVideos += Number(store.dailyVideos?.[ed.id]?.[todayIst]) || 0;
    }
    let todayPresent = 0;
    for (const entry of store.attendanceRoster) {
      if (entry.status !== 'active') continue;
      const rec = store.dailyAttendance[String(entry.staffId)]?.[todayIst];
      if (isAttendanceRecordPresent(rec)) todayPresent += 1;
    }
    const activeTelecallers = store.staffProfiles.filter(
      (s) => s.status === 'active' && !isEditorStaff(s)
    ).length;
    const activeEditors = store.staffProfiles.filter(
      (s) => s.status === 'active' && isEditorStaff(s)
    ).length;

    return {
      todayEarnings,
      todayIncentives,
      todayCombined: todayEarnings + todayIncentives,
      coinsPool: accessRole === 'manager' ? weekIncentives : yearIncentives,
      todayVideos,
      todayPresent,
      activeTelecallers,
      activeEditors,
      monthLabel: getMonthMetaFromIso(todayIst).shortName.toUpperCase(),
    };
  }, [
    store.earningsRoster,
    store.dailyEarnings,
    store.dailyIncentives,
    store.editorsRoster,
    store.dailyVideos,
    store.attendanceRoster,
    store.dailyAttendance,
    store.staffProfiles,
    todayIst,
    managerWeek.weekStartIso,
    managerWeek.weekEndIso,
    accessRole,
  ]);

  const { todayTopIncentiveEarner, todayIncentiveEarners } = useMemo(() => {
    const list: SpotlightEarner[] = [];
    for (const emp of store.earningsRoster) {
      if (emp.status !== 'active') continue;
      const amt = Number(store.dailyIncentives[emp.id]?.[todayIst]) || 0;
      if (amt > 0) {
        list.push({
          name: formatEmployeeDisplayName(emp.fullName, emp.nickname),
          amount: amt,
        });
      }
    }
    list.sort((a, b) => b.amount - a.amount);
    return {
      todayTopIncentiveEarner: list[0] || null,
      todayIncentiveEarners: list,
    };
  }, [store.earningsRoster, store.dailyIncentives, todayIst]);

  const todayBirthdays = useMemo(() => {
    const mmdd = todayIst.slice(5, 10);
    return store.staffProfiles.filter(
      (s) => s.status === 'active' && s.dob && s.dob.length >= 10 && s.dob.slice(5, 10) === mmdd
    );
  }, [store.staffProfiles, todayIst]);

  // One-time Lunch Break Reminder (12:30 PM - 1:00 PM IST) for Owner dashboard too
  useEffect(() => {
    const checkLunch = () => {
      const { hour, minute } = getISTHourMinute();
      const mins = hour * 60 + minute;
      const inWindow = mins >= 12 * 60 + 30 && mins <= 13 * 60;
      const key = `wb_lunch_notified_${todayIst}_owner`;
      if (inWindow && localStorage.getItem(key) !== '1') {
        localStorage.setItem(key, '1');
        setOwnerLunchBanner(true);
      } else if (!inWindow) {
        setOwnerLunchBanner(false);
      }
    };
    checkLunch();
    const timer = window.setInterval(checkLunch, 30_000);
    return () => window.clearInterval(timer);
  }, [todayIst]);

  // Install global tactile UI tap sound listener once
  useEffect(() => {
    return installGlobalTapSoundListener();
  }, []);

  const handleDownloadPdf = useCallback(
    (isoDate: string) => {
      downloadDailyPdfReport(store, isoDate, { dailyOnly: accessRole === 'manager' });
      markPdfDateDownloaded(isoDate);
      setPdfToast(`Daily Report PDF (${isoDate}) downloaded ✓`);
    },
    [store, accessRole]
  );

  // Next-Open Catch-Up Auto-Download for Yesterday's 24-Hour Report
  useEffect(() => {
    if (!cloudHydrated) return;
    const todayIso = getTodayIST2026();
    const yesterdayIso = getYesterdayIST2026();
    const hasAnyRecords =
      store.staffProfiles.length > 0 ||
      store.earningsRoster.length > 0 ||
      (store.editorsRoster || []).length > 0 ||
      store.attendanceRoster.length > 0 ||
      store.salaryPayouts.length > 0;

    if (!hasAnyRecords || yesterdayIso >= todayIso) return;

    const downloaded = new Set(getDownloadedPdfDates());
    if (!downloaded.has(yesterdayIso)) {
      downloadDailyPdfReport(store, yesterdayIso);
      markPdfDateDownloaded(yesterdayIso);
      setPdfToast("Yesterday's 24-Hour Daily Report PDF downloaded automatically ✓");
    }
    // Run once right after initial cloud hydration settles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudHydrated]);

  // Live Midnight / 24-Hour Auto-Download Watcher (11:59 PM IST)
  useEffect(() => {
    const checkMidnightIST = () => {
      const { hour, minute } = getISTHourMinute(new Date());
      if (hour === 23 && minute === 59) {
        const todayIso = getTodayIST2026();
        const downloaded = new Set(getDownloadedPdfDates());
        const hasAnyRecords =
          store.staffProfiles.length > 0 ||
          store.earningsRoster.length > 0 ||
          (store.editorsRoster || []).length > 0 ||
          store.attendanceRoster.length > 0 ||
          store.salaryPayouts.length > 0;
        if (hasAnyRecords && !downloaded.has(todayIso)) {
          downloadDailyPdfReport(store, todayIso);
          markPdfDateDownloaded(todayIso);
          setPdfToast("Today's 24-Hour Daily Report PDF (11:59 PM IST) downloaded automatically ✓");
        }
      }
    };

    const intervalId = window.setInterval(checkMidnightIST, 20000);
    return () => window.clearInterval(intervalId);
  }, [store]);

  useEffect(() => {
    if (!pdfToast) return;
    const t = window.setTimeout(() => setPdfToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [pdfToast]);

  // Modals State
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPromptState | null>(null);
  const [resignPrompt, setResignPrompt] = useState<ResignPromptState | null>(null);

  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);
  const [viewingStaffDetail, setViewingStaffDetail] = useState<StaffProfile | null>(null);

  const [takeSalaryOpen, setTakeSalaryOpen] = useState(false);
  const [takeSalaryEmp, setTakeSalaryEmp] = useState<EarningsEmployee | null>(null);

  const [statementTarget, setStatementTarget] = useState<{
    employee: EarningsEmployee | null;
    editor: EditorProfile | null;
    staffProfile: StaffProfile | null;
  } | null>(null);

  const openStaffProfileById = (staffId: number) => {
    const found = staffById.get(staffId);
    if (found) setViewingStaffDetail(found);
  };

  const askPasswordToMoveToTrash = (
    title: string,
    description: string,
    onVerified: () => void
  ) => {
    setPasswordPrompt({
      title,
      description,
      confirmLabel: 'Move to Recently Deleted',
      dangerPermanent: false,
      onVerified,
    });
  };

  const askPasswordToRestoreItem = (item: RecentlyDeletedItem) => {
    setPasswordPrompt({
      title: 'Restore Deleted Record?',
      description: `Enter Password to restore "${item.label}" (${item.category}) back to its original section.`,
      confirmLabel: 'Verify & Restore',
      dangerPermanent: false,
      onVerified: () => restoreDeletedItem(item.deleteId),
    });
  };

  const askPasswordToDeleteForever = (item: RecentlyDeletedItem) => {
    setPasswordPrompt({
      title: 'Delete Forever (Irreversible)',
      description: `Enter Password to permanently erase "${item.label}" from Recently Deleted. This cannot be undone.`,
      confirmLabel: 'Delete Forever',
      dangerPermanent: true,
      onVerified: () => permanentlyDeleteItem(item.deleteId),
    });
  };

  const handleSaveStaffForm = (
    data: Omit<StaffProfile, 'id' | 'colorHex' | 'status' | 'createdAt'>,
    editingId?: number
  ) => {
    if (editingId !== undefined) {
      return updateStaffProfile(editingId, data);
    }
    return addStaffProfile(data);
  };

  const getBalanceForEmployee = (employeeId: string) => {
    const earnings = Object.values(store.dailyEarnings[employeeId] || {}).reduce((a, b) => a + b, 0);
    const incentives = Object.values(store.dailyIncentives[employeeId] || {}).reduce(
      (a, b) => a + b,
      0
    );
    const combined = earnings + incentives;
    const taken = store.salaryPayouts
      .filter((p) => p.employeeId === employeeId)
      .reduce((a, p) => a + p.amount, 0);
    return { earnings, incentives, combined, taken, remaining: combined - taken };
  };

  const openStatementForEarningsEmp = (emp: EarningsEmployee) => {
    const staff = emp.staffId !== null ? staffById.get(emp.staffId) || null : null;
    const editor =
      emp.staffId !== null
        ? (store.editorsRoster || []).find((ed) => ed.staffId === emp.staffId) || null
        : null;
    setStatementTarget({ employee: emp, editor, staffProfile: staff });
  };

  const openStatementForEditor = (ed: EditorProfile) => {
    const staff = ed.staffId !== null ? staffById.get(ed.staffId) || null : null;
    const linkedEmp =
      ed.staffId !== null
        ? store.earningsRoster.find((e) => e.staffId === ed.staffId) || null
        : null;
    setStatementTarget({ employee: linkedEmp, editor: ed, staffProfile: staff });
  };

  const openStatementForStaff = (staff: StaffProfile) => {
    const linkedEmp = store.earningsRoster.find((e) => e.staffId === staff.id) || null;
    const linkedEd = (store.editorsRoster || []).find((ed) => ed.staffId === staff.id) || null;
    setStatementTarget({ employee: linkedEmp, editor: linkedEd, staffProfile: staff });
  };

  const openStatementForArchive = (rec: OldEmployeeRecord) => {
    const emp = earningsEmpById.get(rec.employeeId) || null;
    const ed = (store.editorsRoster || []).find((x) => x.id === rec.employeeId) || null;
    const staff = rec.staffId !== null ? staffById.get(rec.staffId) || null : null;
    setStatementTarget({ employee: emp, editor: ed, staffProfile: staff });
  };

  // Resolve statement maps cleanly
  const statementEmpId = statementTarget?.employee?.id || '';
  const statementEditorId = statementTarget?.editor?.id || '';
  const statementStaffId =
    statementTarget?.staffProfile?.id ??
    statementTarget?.employee?.staffId ??
    statementTarget?.editor?.staffId ??
    null;

  const effectivePortalEmpId = portalEmpId ?? (staffApkMode ? staffApkEmpId : null);

  if (staffApkMode && effectivePortalEmpId === null) {
    const handleStaffApkEnter = (e: React.FormEvent) => {
      e.preventDefault();
      setStaffApkError('');
      const num = parseInt(staffApkInput.trim(), 10);
      if (!Number.isInteger(num) || num <= 0) {
        setStaffApkError('Enter a valid Staff ID number (1, 2, 3...).');
        return;
      }
      saveStaffApkEmpId(num);
      setStaffApkEmpId(num);
      setStaffApkInput('');
    };

    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4 text-[#0D0D0D]">
        <div className="bg-white rounded-3xl w-full max-w-md border border-gray-200 shadow-xl overflow-hidden">
          <div className="px-6 py-6 bg-[#F8F9FA] border-b border-gray-200 text-center space-y-2">
            <div className="h-12 w-12 mx-auto rounded-full bg-[#0D0D0D] text-white flex items-center justify-center">
              <Smartphone className="h-5 w-5 text-[#D4AF37]" />
            </div>
            <h1 className="font-display text-lg font-extrabold tracking-tight uppercase">
              WORLDBUILDING — STAFF ATTENDANCE APK
            </h1>
            <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
              ISOLATED STAFF PORTAL &bull; FACE-MATCH ATTENDANCE &amp; OWNER CHAT
            </p>
          </div>
          <form onSubmit={handleStaffApkEnter} className="p-6 space-y-4">
            <DownloadAppButton fullWidth label="MOD APK / Install Staff App" />
            <div>
              <label
                htmlFor="staff-apk-id-input"
                className="block text-xs font-bold uppercase tracking-wider text-[#0D0D0D] mb-2"
              >
                Enter Your Staff ID Number
              </label>
              <input
                id="staff-apk-id-input"
                type="text"
                inputMode="numeric"
                autoFocus
                value={staffApkInput}
                onChange={(e) => {
                  setStaffApkInput(e.target.value.replace(/\D/g, ''));
                  if (staffApkError) setStaffApkError('');
                }}
                placeholder="e.g., 5"
                className="glass-input w-full px-4 py-3 rounded-2xl text-base font-extrabold text-center tabular-nums"
              />
              {staffApkError && (
                <p className="mt-2 text-xs font-bold text-rose-700 text-center">
                  {staffApkError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#0D0D0D] text-white font-display font-bold text-sm hover:bg-neutral-800 cursor-pointer"
            >
              Open My Attendance Portal
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (effectivePortalEmpId !== null) {
    return (
      <EmployeePortalView
        empId={effectivePortalEmpId}
        staff={staffById.get(effectivePortalEmpId)}
        earningsEmployees={store.earningsRoster}
        editors={store.editorsRoster || []}
        dailyEarnings={store.dailyEarnings}
        dailyIncentives={store.dailyIncentives}
        dailyVideos={store.dailyVideos || {}}
        dailyVideoDetails={store.dailyVideoDetails || {}}
        dailyAttendance={store.dailyAttendance}
        salaryPayouts={store.salaryPayouts}
        oldEmployees={store.oldEmployees}
        staffLiveRadar={store.staffLiveRadar || {}}
        settings={store.settings}
        staffApkMode={staffApkMode}
        onSwitchStaffId={() => {
          saveStaffApkEmpId(null);
          setStaffApkEmpId(null);
        }}
        submittedLeads={store.submittedLeads || []}
        staffMessages={store.staffMessages || []}
        yesterdayTopPerformer={yesterdayTopPerformer}
        todayTopIncentiveEarner={todayTopIncentiveEarner}
        todayIncentiveEarners={todayIncentiveEarners}
        dbStatus={dbSyncStatus}
        onSyncNow={() => syncNow(false)}
        onCheckInCapture={checkInStaffAttendance}
        onCheckOutCapture={checkOutStaffAttendance}
        onRecordGpsPing={recordStaffGpsPing}
        onToggleBreak={toggleStaffBreakStatus}
        onSaveEditorVideoBreakdown={setEditorDailyVideoBreakdown}
        onSubmitEditorLead={submitEditorLead}
        onSendStaffChatMessage={sendStaffChatMessage}
        onMarkStaffMessagesReadByStaff={markStaffMessagesReadByStaff}
      />
    );
  }

  if (!accessRole) {
    return (
      <AdminAccessGate
        staffProfiles={store.staffProfiles}
        oldEmployees={store.oldEmployees}
        ownerBiometricEnabled={store.settings.ownerBiometricEnabled}
        onUnlock={(role) => setAccessRole(role)}
      />
    );
  }

  const handleLockOut = () => {
    clearSavedAccessRole();
    setAccessRole(null);
    setActiveSection('daily-earnings');
    setSectionHistory([]);
  };

  // Tier 3: Secret Recovery Vault Access
  // Strictly renders ONLY Recently Deleted & Permanent Vault with zero other menus/dashboards.
  if (accessRole === 'vault') {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-rose-200 px-4 sm:px-6 py-3.5">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleLockOut}
                aria-label="Go Back"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-extrabold text-[#0F172A] shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <div className="h-9 w-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-lg font-extrabold text-[#0F172A] truncate">
                  RECENTLY DELETED &amp; PERMANENT RECOVERY VAULT
                </h1>
                <p className="text-[11px] font-semibold text-rose-800 uppercase tracking-wider truncate">
                  WORLDBUILDING PAYMENTS &bull; RECOVERY VAULT ({store.recentlyDeleted.length} ITEMS)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLockOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock Vault
            </button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <RecentlyDeletedView
            items={store.recentlyDeleted}
            onRestore={askPasswordToRestoreItem}
            onDeleteForever={askPasswordToDeleteForever}
          />
        </main>

        <PasswordModal
          isOpen={Boolean(passwordPrompt)}
          title={passwordPrompt?.title || 'Password Verification'}
          description={
            passwordPrompt?.description || 'Enter Password to confirm.'
          }
          confirmLabel={passwordPrompt?.confirmLabel}
          dangerPermanent={passwordPrompt?.dangerPermanent}
          onClose={() => setPasswordPrompt(null)}
          onVerified={() => passwordPrompt?.onVerified()}
        />
      </div>
    );
  }

  const unreadMessagesCount = (store.staffMessages || []).filter(
    (m) => m.sender === 'staff' && !m.readByOwner
  ).length;

  void thumbEnrolledTick;
  const androidMobile = isAndroidMobile();
  const ownerThumbLinkedOnDevice =
    androidMobile && isOwnerBiometricReadyOnDevice(store.settings.ownerBiometricEnabled);
  const pendingThumbTrial =
    androidMobile && Boolean(getPendingOwnerBiometric()) && !ownerThumbLinkedOnDevice;
  const biometricBlockedByContext =
    typeof window !== 'undefined' && (!window.isSecureContext || isInsideIframe());

  const handleImmediateOwnerThumbVerify = async () => {
    if (!androidMobile || thumbBusy) return;
    setThumbBusy(true);
    setThumbError('');
    try {
      const res = pendingThumbTrial
        ? await completePendingOwnerFingerprintTrial()
        : await setupAndTrialOwnerFingerprint();
      if (res.verified) {
        updateSettings({
          ownerBiometricEnabled: true,
          settingsUpdatedAt: Date.now(),
        });
        playSuccessChime();
        setThumbEnrolledTick((t) => t + 1);
        setThumbToast({ ok: true, text: 'Thumb / Fingerprint Verified & Enabled!' });
        window.setTimeout(() => setThumbToast(null), 8000);
      } else if (res.pendingTrial) {
        playSuccessChime();
        setThumbEnrolledTick((t) => t + 1);
        setThumbToast({ ok: true, text: res.message });
      } else {
        playAlertTone();
        setThumbError(res.message);
        setThumbToast({ ok: false, text: res.message });
      }
    } catch (err) {
      const exactMsg =
        err instanceof Error ? `${err.name}: ${err.message}` : String(err || 'Biometric failed');
      playAlertTone();
      setThumbError(exactMsg);
      setThumbToast({ ok: false, text: exactMsg });
    } finally {
      setThumbBusy(false);
    }
  };

  const effectiveSection: NavSection =
    accessRole === 'manager' &&
    (activeSection === 'salary-payouts' ||
      activeSection === 'recently-deleted' ||
      activeSection === 'old-employees' ||
      activeSection === 'leads-vault' ||
      activeSection === 'staff-messages')
      ? 'daily-earnings'
      : activeSection;

  return (
    <AppShell
      activeSection={effectiveSection}
      onSelectSection={navigateToSection}
      onOpenStaffCategory={(cat) => setStaffCategoryFilter(cat)}
      canGoBack={sectionHistory.length > 0 || effectiveSection !== 'daily-earnings'}
      onBack={handleGoBack}
      accessRole={accessRole}
      onLockOut={handleLockOut}
      coinsPool={homeHeroStats.coinsPool}
      syncStatus={syncStatus}
      syncMessage={syncMessage}
      firebaseStatus={firebaseStatus}
      firebaseMessage={firebaseMessage}
      dbSyncStatus={dbSyncStatus}
      dbSyncMessage={dbSyncMessage}
      lastSyncedAt={store.settings.lastSyncedAt}
      recentlyDeletedCount={store.recentlyDeleted.length}
      oldEmployeesCount={store.oldEmployees.length}
      submittedLeadsCount={(store.submittedLeads || []).length}
      unreadMessagesCount={unreadMessagesCount}
      onSyncNow={() => syncNow(false)}
      onDownloadTodayPdf={() => handleDownloadPdf(effectiveSelectedDate)}
      thumbLinked={ownerThumbLinkedOnDevice}
      onOpenThumbSetup={
        androidMobile
          ? () => {
              if (!ownerThumbLinkedOnDevice) {
                void handleImmediateOwnerThumbVerify();
              } else {
                navigateToSection('sheets-settings');
              }
            }
          : undefined
      }
    >
      {/* Always-Visible Owner Thumb / Fingerprint Card right at top of Owner Workspace (Android Mobile ONLY) */}
      {accessRole === 'owner' && androidMobile && (
        !ownerThumbLinkedOnDevice ? (
          <div className="mb-4 rounded-3xl bg-white border-2 border-[#0D0D0D] p-4 sm:p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-[#0D0D0D] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Fingerprint className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D]">
                    Enable Thumb / Fingerprint Login on This Android Phone
                  </h2>
                  <p className="text-xs text-neutral-600 mt-0.5">
                    Scan your thumb once to unlock the Owner Dashboard directly next time (supports in-display, rear &amp; side fingerprint sensors).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleImmediateOwnerThumbVerify}
                disabled={thumbBusy}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs sm:text-sm font-display font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 active:scale-[0.99] shadow-sm cursor-pointer transition-all shrink-0 disabled:opacity-60"
              >
                <Fingerprint className="h-4 w-4 text-white shrink-0" />
                {thumbBusy
                  ? 'Scanning Thumb / Fingerprint...'
                  : pendingThumbTrial
                    ? 'Confirm Thumb Scan ✓'
                    : 'Verify & Enable Thumb (Fingerprint)'}
              </button>
            </div>
            {biometricBlockedByContext && !thumbError && (
              <p className="mt-3 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
                Open your live Vercel link directly in Chrome to enable Fingerprint.
              </p>
            )}
            {thumbError && (
              <p className="mt-3 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 break-words">
                {thumbError}
              </p>
            )}
          </div>
        ) : (
          <div className="mb-4 rounded-2xl bg-white border border-emerald-300 px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs font-bold text-emerald-900">
              <div className="h-7 w-7 rounded-xl bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
                <Fingerprint className="h-4 w-4 text-white" />
              </div>
              <span>Thumb / Fingerprint Verified &amp; Enabled!</span>
            </div>
            <button
              type="button"
              onClick={handleImmediateOwnerThumbVerify}
              disabled={thumbBusy}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer disabled:opacity-60"
            >
              {thumbBusy ? 'Scanning...' : 'Re-Verify / Reset Thumb'}
            </button>
          </div>
        )
      )}

      {/* Today's Summary Hero Card & Money Matters Horizontal Strip (HOME / Daily Earnings) */}
      {effectiveSection === 'daily-earnings' && (
        <div className="space-y-4">
          {/* Today's Summary Hero Card */}
          <div className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-neutral-500">
                TODAY&rsquo;S SUMMARY &bull; {homeHeroStats.monthLabel} 2026
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#0D0D0D] tabular-nums">
                  {formatINR(homeHeroStats.todayCombined)}
                </span>
                <span className="text-xs font-semibold text-neutral-600 tabular-nums">
                  Earnings {formatINR(homeHeroStats.todayEarnings)} + Incentives{' '}
                  {formatINR(homeHeroStats.todayIncentives)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {yesterdayTopPerformer && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 border border-gray-200 text-xs font-bold text-[#0D0D0D]">
                    <Award className="h-3.5 w-3.5 text-[#B45309]" />
                    Top Performer: {yesterdayTopPerformer.name} ({formatINR(yesterdayTopPerformer.amount)})
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 tabular-nums">
                  {homeHeroStats.activeTelecallers} Telecallers
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-bold text-blue-800 tabular-nums">
                  {homeHeroStats.activeEditors} Editors
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigateToSection('daily-incentives')}
              className="rounded-2xl bg-[#FEF3C7] border border-[#D4AF37] px-4 py-3.5 text-left hover:brightness-95 transition-all cursor-pointer shrink-0"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#92400E]">
                <Coins className="h-3.5 w-3.5 text-[#B45309]" />
                Assured Daily Rewards
              </div>
              <div className="font-display text-xl font-extrabold text-[#78350F] tabular-nums mt-0.5">
                {homeHeroStats.coinsPool.toLocaleString('en-IN')} coins
              </div>
              <div className="text-[11px] font-semibold text-[#92400E]">
                View Leaderboard &rarr;
              </div>
            </button>
          </div>

          {/* Money Matters & Payments Horizontal Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => navigateToSection('daily-earnings')}
              className="rounded-2xl bg-white border border-gray-200 p-3.5 text-left hover:border-[#0D0D0D] transition-all cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                <span>DAILY EARNINGS</span>
                <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="font-display text-lg font-extrabold text-[#0D0D0D] tabular-nums mt-1">
                {formatINR(homeHeroStats.todayEarnings)}
              </div>
              <div className="text-[11px] text-neutral-500 font-semibold mt-0.5">
                Telecallers Revenue Today
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToSection('daily-incentives')}
              className="rounded-2xl bg-white border border-gray-200 p-3.5 text-left hover:border-[#0D0D0D] transition-all cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                <span>INCENTIVES &amp; REWARDS</span>
                <Coins className="h-3.5 w-3.5 text-[#B45309]" />
              </div>
              <div className="font-display text-lg font-extrabold text-[#0D0D0D] tabular-nums mt-1">
                {formatINR(homeHeroStats.todayIncentives)}
              </div>
              <div className="text-[11px] text-neutral-500 font-semibold mt-0.5">
                Today&rsquo;s Coins &amp; Bonuses
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToSection('editors-videos')}
              className="rounded-2xl bg-white border border-gray-200 p-3.5 text-left hover:border-[#0D0D0D] transition-all cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                <span>DAILY VIDEOS LOG</span>
                <Video className="h-3.5 w-3.5 text-blue-600" />
              </div>
              <div className="font-display text-lg font-extrabold text-[#0D0D0D] tabular-nums mt-1">
                {homeHeroStats.todayVideos} Videos
              </div>
              <div className="text-[11px] text-neutral-500 font-semibold mt-0.5">
                Editors Column Tracker
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToSection('staff-attendance')}
              className="rounded-2xl bg-white border border-gray-200 p-3.5 text-left hover:border-[#0D0D0D] transition-all cursor-pointer shadow-2xs"
            >
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                <span>DUAL-BRANCH ATTENDANCE</span>
                <MapPin className="h-3.5 w-3.5 text-[#0D0D0D]" />
              </div>
              <div className="font-display text-lg font-extrabold text-[#0D0D0D] tabular-nums mt-1">
                {homeHeroStats.todayPresent} Present
              </div>
              <div className="text-[11px] text-neutral-500 font-semibold mt-0.5 flex items-center gap-1">
                <CalendarCheck className="h-3 w-3" /> Branch 1 &amp; 2 Live
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Spotlight Banners, Birthday Wishes & 12:30-1:00 PM Lunch Break Banners */}
      {(yesterdayTopPerformer ||
        todayTopIncentiveEarner ||
        todayBirthdays.length > 0 ||
        ownerLunchBanner) && (
        <div className="space-y-2 mb-5">
          {yesterdayTopPerformer && (
            <div className="rounded-2xl px-4 py-2.5 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border border-amber-200 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-950">
              <Award className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Yesterday&rsquo;s Top Performer: {yesterdayTopPerformer.name} &mdash;{' '}
                {formatINR(yesterdayTopPerformer.amount)}
              </span>
            </div>
          )}

          {todayTopIncentiveEarner && (
            <div className="rounded-2xl px-4 py-2.5 bg-gradient-to-r from-cyan-50 via-sky-50 to-indigo-50 border border-cyan-200 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-cyan-950">
              <Gift className="h-4 w-4 text-cyan-700 shrink-0" />
              <span>
                Top Incentive Earner Today: {todayTopIncentiveEarner.name} &mdash;{' '}
                {formatINR(todayTopIncentiveEarner.amount)}
              </span>
            </div>
          )}

          {todayBirthdays.map((bdayStaff) => (
            <div
              key={bdayStaff.id}
              className="rounded-2xl px-4 py-2.5 bg-gradient-to-r from-pink-50 via-rose-50 to-violet-50 border border-rose-200 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-rose-900"
            >
              <Cake className="h-4 w-4 text-rose-600 shrink-0" />
              <span>
                Happy Birthday {bdayStaff.fullName}! Warm Wishes from WORLDBUILDING Company 🎂🎉
              </span>
            </div>
          ))}

          {ownerLunchBanner && (
            <div className="rounded-2xl px-4 py-2.5 bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-emerald-950">
              <div className="flex items-center gap-2">
                <Coffee className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>Lunch Time Reminder! Please have your lunch 🍱</span>
              </div>
              <button
                type="button"
                onClick={() => setOwnerLunchBanner(false)}
                className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {effectiveSection === 'daily-earnings' && (
        <DailyEarningsView
          selectedDate={effectiveSelectedDate}
          onSelectDate={setSelectedDate}
          earningsRoster={store.earningsRoster}
          staffById={staffById}
          staffProfiles={store.staffProfiles}
          dailyEarnings={store.dailyEarnings}
          dailyIncentives={store.dailyIncentives}
          salaryPayouts={store.salaryPayouts}
          oldEmployeesCount={store.oldEmployees.length}
          accessRole={accessRole}
          onAddEmployee={addEarningsEmployee}
          onLinkStaffId={linkEarningsEmployeeToStaff}
          onSetDailyEarning={setDailyEarning}
          onDeleteDailyEarning={(employeeId, isoDate) => {
            const amt = store.dailyEarnings[employeeId]?.[isoDate] || 0;
            const emp = earningsEmpById.get(employeeId);
            askPasswordToMoveToTrash(
              'Delete Daily Earning?',
              `Enter Admin Password to move ${
                emp ? formatEmployeeDisplayName(emp.fullName, emp.nickname) : 'this employee'
              }'s earning of ${formatINR(amt)} on ${isoDate} to Recently Deleted.`,
              () => deleteDailyEarning(employeeId, isoDate)
            );
          }}
          onDeleteEmployee={(emp) =>
            askPasswordToMoveToTrash(
              'Delete Employee from Daily Earnings?',
              `Enter Admin Password to move ${formatEmployeeDisplayName(
                emp.fullName,
                emp.nickname
              )} and their earnings/incentives/payouts to Recently Deleted.`,
              () => deleteEarningsEmployee(emp.id)
            )
          }
          onResignEmployee={(emp) =>
            setResignPrompt({
              target: { type: 'earnings', employeeId: emp.id },
              label: formatEmployeeDisplayName(emp.fullName, emp.nickname),
              hasLinked: emp.staffId !== null,
            })
          }
          onOpenTakeSalary={(emp) => {
            setTakeSalaryEmp(emp);
            setTakeSalaryOpen(true);
          }}
          onOpenStatement={openStatementForEarningsEmp}
          onOpenStaffProfile={openStaffProfileById}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {effectiveSection === 'daily-incentives' && (
        <DailyIncentivesView
          selectedDate={effectiveSelectedDate}
          onSelectDate={setSelectedDate}
          earningsRoster={store.earningsRoster}
          staffById={staffById}
          dailyIncentives={store.dailyIncentives}
          accessRole={accessRole}
          onSetDailyIncentive={setDailyIncentive}
          onDeleteDailyIncentive={(employeeId, isoDate) => {
            const amt = store.dailyIncentives[employeeId]?.[isoDate] || 0;
            const emp = earningsEmpById.get(employeeId);
            askPasswordToMoveToTrash(
              'Delete Daily Incentive?',
              `Enter Admin Password to move ${
                emp ? formatEmployeeDisplayName(emp.fullName, emp.nickname) : 'this employee'
              }'s incentive of ${formatINR(amt)} on ${isoDate} to Recently Deleted.`,
              () => deleteDailyIncentive(employeeId, isoDate)
            );
          }}
          onOpenStatement={openStatementForEarningsEmp}
          onOpenStaffProfile={openStaffProfileById}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {effectiveSection === 'editors-videos' && (
        <EditorsVideosView
          selectedDate={effectiveSelectedDate}
          onSelectDate={setSelectedDate}
          editorsRoster={store.editorsRoster || []}
          staffById={staffById}
          staffProfiles={store.staffProfiles}
          dailyVideos={store.dailyVideos || {}}
          dailyVideoDetails={store.dailyVideoDetails || {}}
          submittedLeads={store.submittedLeads || []}
          accessRole={accessRole}
          onSubmitEditorLead={submitEditorLead}
          onAddEditor={addEditorProfile}
          onLinkStaffId={linkEditorToStaff}
          onSetDailyVideos={setDailyVideoCount}
          onDeleteDailyVideo={(editorId, isoDate) => {
            const cnt = store.dailyVideos?.[editorId]?.[isoDate] || 0;
            const ed = (store.editorsRoster || []).find((x) => x.id === editorId);
            askPasswordToMoveToTrash(
              'Delete Video Count?',
              `Enter Admin Password to move ${
                ed ? formatEmployeeDisplayName(ed.fullName, ed.nickname) : 'this editor'
              }'s ${cnt} video(s) on ${isoDate} to Recently Deleted.`,
              () => deleteDailyVideoCount(editorId, isoDate)
            );
          }}
          onDeleteEditor={(ed) =>
            askPasswordToMoveToTrash(
              'Delete Editor from Videos Log?',
              `Enter Admin Password to move ${formatEmployeeDisplayName(
                ed.fullName,
                ed.nickname
              )} and their video history to Recently Deleted.`,
              () => deleteEditorProfile(ed.id)
            )
          }
          onResignEditor={(ed) =>
            setResignPrompt({
              target: { type: 'editors', editorId: ed.id },
              label: formatEmployeeDisplayName(ed.fullName, ed.nickname),
              hasLinked: ed.staffId !== null,
            })
          }
          onOpenStatement={openStatementForEditor}
          onOpenStaffProfile={openStaffProfileById}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {effectiveSection === 'staff-attendance' && (
        <StaffAttendanceView
          selectedDate={effectiveSelectedDate}
          onSelectDate={setSelectedDate}
          attendanceRoster={store.attendanceRoster}
          staffProfiles={store.staffProfiles}
          staffById={staffById}
          dailyAttendance={store.dailyAttendance}
          oldEmployees={store.oldEmployees}
          accessRole={accessRole}
          settings={store.settings}
          yesterdayTopPerformer={yesterdayTopPerformer}
          onAddStaffToAttendance={addStaffToAttendance}
          onPopulateAllStaffToAttendance={populateAllStaffToAttendance}
          onCheckInCapture={checkInStaffAttendance}
          onCheckOutCapture={checkOutStaffAttendance}
          onDeleteAttendanceMark={(staffId, isoDate) => {
            const rec = store.dailyAttendance[String(staffId)]?.[isoDate];
            const sp = staffById.get(staffId);
            askPasswordToMoveToTrash(
              'Delete Attendance Mark?',
              `Enter Admin Password to move ID #${staffId} (${
                sp ? formatEmployeeDisplayName(sp.fullName, sp.nickname) : 'Staff'
              }) "${rec?.status || ''}" on ${isoDate} to Recently Deleted.`,
              () => deleteDailyAttendanceMark(staffId, isoDate)
            );
          }}
          onDeleteRosterEntry={(staffId) => {
            const sp = staffById.get(staffId);
            askPasswordToMoveToTrash(
              'Remove Staff from Attendance Roster?',
              `Enter Admin Password to move ID #${staffId} (${
                sp ? formatEmployeeDisplayName(sp.fullName, sp.nickname) : 'Staff'
              }) and their attendance logs to Recently Deleted.`,
              () => deleteAttendanceRosterEntry(staffId)
            );
          }}
          onResignAttendance={(staffId) => {
            const sp = staffById.get(staffId);
            setResignPrompt({
              target: { type: 'attendance', staffId },
              label: sp
                ? `ID #${sp.id} — ${formatEmployeeDisplayName(sp.fullName, sp.nickname)}`
                : `Staff #${staffId}`,
              hasLinked: true,
            });
          }}
          onOpenStatement={openStatementForStaff}
          onOpenStaffProfile={openStaffProfileById}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {effectiveSection === 'leads-vault' && (
        <OwnerLeadsVaultView
          leads={store.submittedLeads || []}
          onDeleteLead={(lead) =>
            askPasswordToMoveToTrash(
              'Delete Google Maps Lead?',
              `Enter Password to move "${lead.companyName}" (${lead.phone}) to Recently Deleted.`,
              () => deleteSubmittedLead(lead.id)
            )
          }
        />
      )}

      {effectiveSection === 'staff-messages' && (
        <OwnerMessagesInboxView
          messages={store.staffMessages || []}
          staffProfiles={store.staffProfiles}
          staffById={staffById}
          onSendOwnerReply={sendStaffChatMessage}
          onMarkReadByOwner={markStaffMessagesReadByOwner}
          onDeleteMessage={(msg) =>
            askPasswordToMoveToTrash(
              'Delete Staff Chat Message?',
              `Enter Password to move message from ID #${msg.staffId} (${msg.senderName}) to Recently Deleted.`,
              () => deleteStaffChatMessage(msg.id)
            )
          }
        />
      )}

      {effectiveSection === 'own-staff-attendance' && (
        <OwnStaffAttendanceView
          staffProfiles={store.staffProfiles}
          staffById={staffById}
          onOpenStaffProfile={openStaffProfileById}
        />
      )}

      {effectiveSection === 'office-radar' && (
        <OfficeRadarView
          staffProfiles={store.staffProfiles}
          attendanceRoster={store.attendanceRoster}
          dailyAttendance={store.dailyAttendance}
          staffLiveRadar={store.staffLiveRadar || {}}
          settings={store.settings}
          onToggleBreak={toggleStaffBreakStatus}
          onOpenStaffProfile={openStaffProfileById}
          onNavigateToSettings={() => navigateToSection('sheets-settings')}
        />
      )}

      {effectiveSection === 'staff-details' && (
        <StaffPersonalDetailsView
          staffProfiles={store.staffProfiles}
          nextAutoId={store.idSequenceCounter + 1}
          earningsRoster={store.earningsRoster}
          editorsRoster={store.editorsRoster || []}
          dailyEarnings={store.dailyEarnings}
          dailyIncentives={store.dailyIncentives}
          dailyVideos={store.dailyVideos || {}}
          dailyVideoDetails={store.dailyVideoDetails || {}}
          dailyAttendance={store.dailyAttendance}
          selectedDate={effectiveSelectedDate}
          categoryFilter={staffCategoryFilter}
          onCategoryFilterChange={setStaffCategoryFilter}
          onOpenProfileClick={(staff) => openStaffProfileById(staff.id)}
          onAddNewClick={() => {
            setEditingStaff(null);
            setStaffFormOpen(true);
          }}
          onEditClick={(staff) => {
            setEditingStaff(staff);
            setStaffFormOpen(true);
          }}
          onResignClick={(staff) =>
            setResignPrompt({
              target: { type: 'staff', staffId: staff.id },
              label: `ID #${staff.id} — ${formatEmployeeDisplayName(staff.fullName, staff.nickname)}`,
              hasLinked:
                store.earningsRoster.some((e) => e.staffId === staff.id && e.status === 'active') ||
                store.attendanceRoster.some((a) => a.staffId === staff.id && a.status === 'active'),
            })
          }
          onDeleteClick={(staff) =>
            askPasswordToMoveToTrash(
              'Delete Staff Profile?',
              `Enter Admin Password to move ID #${staff.id} (${formatEmployeeDisplayName(
                staff.fullName,
                staff.nickname
              )}) to Recently Deleted. ID #${staff.id} remains permanently reserved.`,
              () => deleteStaffProfile(staff.id)
            )
          }
          onViewStatementClick={openStatementForStaff}
        />
      )}

      {effectiveSection === 'salary-payouts' && (
        <SalaryPayoutsView
          earningsRoster={store.earningsRoster}
          staffById={staffById}
          dailyEarnings={store.dailyEarnings}
          dailyIncentives={store.dailyIncentives}
          dailyAttendance={store.dailyAttendance}
          salaryPayouts={store.salaryPayouts}
          onOpenTakeSalary={(emp) => {
            setTakeSalaryEmp(emp || null);
            setTakeSalaryOpen(true);
          }}
          onDeletePayout={(payout: SalaryPayout) => {
            const emp = earningsEmpById.get(payout.employeeId);
            askPasswordToMoveToTrash(
              'Delete Salary Payout?',
              `Enter Admin Password to move ${
                emp ? formatEmployeeDisplayName(emp.fullName, emp.nickname) : 'Employee'
              }'s payout of ${formatINR(payout.amount)} (${payout.date}) to Recently Deleted.`,
              () => deleteSalaryPayout(payout.id)
            );
          }}
          onOpenStaffProfile={openStaffProfileById}
        />
      )}

      {effectiveSection === 'old-employees' && (
        <OldEmployeesView
          oldEmployees={store.oldEmployees}
          staffProfiles={store.staffProfiles}
          earningsRoster={store.earningsRoster}
          editorsRoster={store.editorsRoster || []}
          staffById={staffById}
          dailyEarnings={store.dailyEarnings}
          dailyIncentives={store.dailyIncentives}
          dailyVideos={store.dailyVideos || {}}
          dailyAttendance={store.dailyAttendance}
          salaryPayouts={store.salaryPayouts}
          onMoveStaffToOld={(staffId, resignedDate) =>
            resignEmployee({ type: 'staff', staffId }, resignedDate, true)
          }
          onMoveEarningsEmpToOld={(employeeId, resignedDate) =>
            resignEmployee({ type: 'earnings', employeeId }, resignedDate, true)
          }
          onOpenStaffProfile={openStaffProfileById}
          onOpenStatementForArchive={openStatementForArchive}
          onDeleteArchiveRecord={(rec) =>
            askPasswordToMoveToTrash(
              'Delete Old Employee Archive Record?',
              `Enter Password to move ${rec.staffId ? `ID #${rec.staffId} ` : ''}(${formatEmployeeDisplayName(
                rec.fullName,
                rec.nickname
              )}) to Recently Deleted.`,
              () => deleteOldEmployee(rec.archiveId)
            )
          }
        />
      )}

      {effectiveSection === 'recently-deleted' && (
        <RecentlyDeletedView
          items={store.recentlyDeleted}
          onRestore={askPasswordToRestoreItem}
          onDeleteForever={askPasswordToDeleteForever}
        />
      )}

      {effectiveSection === 'sheets-settings' && (
        <GoogleSheetsSettingsView
          accessRole={accessRole}
          settings={store.settings}
          syncStatus={syncStatus}
          firebaseStatus={firebaseStatus}
          firebaseMessage={firebaseMessage}
          dbSyncStatus={dbSyncStatus}
          dbSyncMessage={dbSyncMessage}
          onUpdateSettings={updateSettings}
          onSyncFirebaseNow={syncFirebaseNow}
          onPullFromFirebase={pullFromFirebaseNow}
          onTestFirebase={testFirebaseNow}
          onSyncNow={syncNow}
          onPushSheetsFullNow={pushSheetsFullNow}
          onSyncDbNow={syncDbNow}
          onPullFromDb={pullFromDbNow}
          onExportJson={exportJsonBackup}
          onImportJson={importJsonBackup}
        />
      )}

      {/* Toast Notification for Thumb / Fingerprint Enrollment & Exact WebAuthn Errors */}
      {thumbToast && (
        <div
          className={`fixed bottom-20 sm:bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl text-white border shadow-xl text-xs sm:text-sm font-bold max-w-md ${
            thumbToast.ok
              ? 'bg-emerald-600 border-emerald-500'
              : 'bg-rose-700 border-rose-600'
          }`}
        >
          {thumbToast.ok ? (
            <CheckCircle2 className="h-5 w-5 text-white shrink-0" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-white shrink-0" />
          )}
          <span className="break-words">{thumbToast.text}</span>
          <button
            type="button"
            onClick={() => setThumbToast(null)}
            className="ml-auto p-1 rounded-lg text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Auto PDF Download Toast Notification */}
      {pdfToast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white text-[#0F172A] border border-emerald-300 shadow-lg text-xs sm:text-sm font-semibold max-w-md">
          <FileCheck2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span className="text-emerald-900">{pdfToast}</span>
          <button
            type="button"
            onClick={() => setPdfToast(null)}
            className="p-1 rounded-lg text-slate-500 hover:text-[#0F172A] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Global Modals */}
      <PasswordModal
        isOpen={Boolean(passwordPrompt)}
        title={passwordPrompt?.title || 'Enter Admin Password'}
        description={
          passwordPrompt?.description || 'Enter Admin Password to move to Recently Deleted.'
        }
        confirmLabel={passwordPrompt?.confirmLabel}
        dangerPermanent={passwordPrompt?.dangerPermanent}
        onClose={() => setPasswordPrompt(null)}
        onVerified={() => passwordPrompt?.onVerified()}
      />

      <ResignModal
        isOpen={Boolean(resignPrompt)}
        employeeLabel={resignPrompt?.label || ''}
        hasLinkedModules={resignPrompt?.hasLinked}
        defaultDate={selectedDate}
        onClose={() => setResignPrompt(null)}
        onConfirm={(resignedDate, alsoLinked) => {
          if (resignPrompt) {
            resignEmployee(resignPrompt.target, resignedDate, alsoLinked);
          }
        }}
      />

      <StaffProfileFormModal
        isOpen={staffFormOpen}
        nextAutoId={store.idSequenceCounter + 1}
        editingStaff={editingStaff}
        onClose={() => {
          setStaffFormOpen(false);
          setEditingStaff(null);
        }}
        onSave={handleSaveStaffForm}
      />

      <StaffProfileDetailModal
        staff={viewingStaffDetail}
        onClose={() => setViewingStaffDetail(null)}
        onEdit={(staff) => {
          setEditingStaff(staff);
          setStaffFormOpen(true);
        }}
        onMoveToOld={(staff) =>
          setResignPrompt({
            target: { type: 'staff', staffId: staff.id },
            label: `ID #${staff.id} — ${formatEmployeeDisplayName(staff.fullName, staff.nickname)}`,
            hasLinked:
              store.earningsRoster.some((e) => e.staffId === staff.id && e.status === 'active') ||
              store.attendanceRoster.some((a) => a.staffId === staff.id && a.status === 'active'),
          })
        }
        onDelete={(staff) =>
          askPasswordToMoveToTrash(
            'Delete Staff Profile?',
            `Enter Admin Password to move ID #${staff.id} (${formatEmployeeDisplayName(
              staff.fullName,
              staff.nickname
            )}) to Recently Deleted. ID #${staff.id} remains permanently reserved.`,
            () => deleteStaffProfile(staff.id)
          )
        }
        onViewStatement={openStatementForStaff}
      />

      <TakeSalaryModal
        isOpen={takeSalaryOpen}
        initialEmployee={takeSalaryEmp}
        earningsRoster={store.earningsRoster}
        staffById={staffById}
        salaryPayouts={store.salaryPayouts}
        getBalanceForEmployee={getBalanceForEmployee}
        defaultDate={effectiveSelectedDate}
        onClose={() => {
          setTakeSalaryOpen(false);
          setTakeSalaryEmp(null);
        }}
        onSubmit={addSalaryPayout}
      />

      <EmployeeStatementModal
        isOpen={Boolean(statementTarget)}
        onClose={() => setStatementTarget(null)}
        employee={statementTarget?.employee}
        editor={statementTarget?.editor}
        staffProfile={statementTarget?.staffProfile}
        dailyEarningsMap={statementEmpId ? store.dailyEarnings[statementEmpId] || {} : {}}
        dailyIncentivesMap={statementEmpId ? store.dailyIncentives[statementEmpId] || {} : {}}
        dailyVideosMap={statementEditorId ? store.dailyVideos?.[statementEditorId] || {} : {}}
        dailyAttendanceMap={
          statementStaffId !== null ? store.dailyAttendance[String(statementStaffId)] || {} : {}
        }
        payouts={
          statementEmpId
            ? store.salaryPayouts.filter((p) => p.employeeId === statementEmpId)
            : []
        }
        onOpenStaffProfile={openStaffProfileById}
      />
    </AppShell>
  );
}

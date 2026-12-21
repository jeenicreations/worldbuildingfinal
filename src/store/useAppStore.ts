import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppDataStore,
  AppSettings,
  AttendanceCaptureMethod,
  AttendanceGpsPing,
  AttendanceRecord,
  AttendanceRosterEntry,
  AttendanceStatus,
  DbSyncStatus,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  EditorSubmittedLead,
  OldEmployeeRecord,
  RecentlyDeletedItem,
  SalaryPayout,
  SpecialUnder20VideoType,
  StaffChatMessage,
  StaffLiveRadarStatus,
  StaffProfile,
  SyncStatus,
} from '../types';
import {
  fetchStoreFromBackend,
  isExpressBackendExpected,
  pushStoreToBackend,
} from '../utils/backendApi';
import {
  computeWorkingDuration,
  formatISTTimeOnly,
} from '../utils/calendar2026';
import {
  mergeStoresByUpdatedAt,
  normalizeDailyAttendanceMap,
} from '../utils/cloudMerge';
import { assignUniqueEmployeeColor } from '../utils/colors';
import { formatEmployeeDisplayName } from '../utils/format';
import { migrateStaffIdsSequentially } from '../utils/idMigration';
import {
  DEFAULT_GAS_WEB_APP_URL,
  fetchCloudStateFromSheets,
  isValidCloudSyncUrl,
  pushFullStateToSheets,
} from '../utils/googleSheets';
import {
  DEFAULT_BRANCH2_NAME,
  DEFAULT_OFFICE_LAT,
  DEFAULT_OFFICE_LNG,
  DEFAULT_OFFICE_LOCATION_NAME,
  DEFAULT_OFFICE_RADIUS_METERS,
} from '../utils/gps';
import {
  FirestoreSnapshotCache,
  createEmptyFirestoreCache,
  fetchStoreFromFirebase,
  pushStoreDiffToFirebase,
  subscribeToFirebaseStore,
  testFirebaseConnection,
} from '../utils/firebaseDb';

export const STORAGE_KEY = 'wb_payments_2026_v2';
const LEGACY_STORAGE_KEY = 'wb_payments_2026_v1';
export const OWNER_ACCESS_CODES = ['99080'] as const;
export const MANAGER_ACCESS_CODES = ['369'] as const;
export const ADMIN_DELETE_PASSWORD = '7989736006';
export const ADMIN_DELETE_CODES = ['99080', ADMIN_DELETE_PASSWORD];

const DEFAULT_STORE: AppDataStore = {
  version: 2,
  staffProfiles: [],
  earningsRoster: [],
  dailyEarnings: {},
  dailyEarningsUpdatedAt: {},
  dailyIncentives: {},
  dailyIncentivesUpdatedAt: {},
  editorsRoster: [],
  dailyVideos: {},
  dailyVideosUpdatedAt: {},
  dailyVideoDetails: {},
  attendanceRoster: [],
  dailyAttendance: {},
  staffLiveRadar: {},
  salaryPayouts: [],
  oldEmployees: [],
  recentlyDeleted: [],
  ownerProfile: { photo: '', phone: '', updatedAt: 0 },
  ownerAttendance: {},
  submittedLeads: [],
  staffMessages: [],
  tombstones: {},
  idSequenceCounter: 0,
  settings: {
    googleSheetsUrl: DEFAULT_GAS_WEB_APP_URL,
    sheetTitle: 'WORLDBUILDING PAYMENTS - 2026 Earnings',
    lastSyncedAt: null,
    autoSyncEnabled: true,
    officeLat: DEFAULT_OFFICE_LAT,
    officeLng: DEFAULT_OFFICE_LNG,
    officeRadiusMeters: DEFAULT_OFFICE_RADIUS_METERS,
    officeLocationName: DEFAULT_OFFICE_LOCATION_NAME,
    branch2Lat: null,
    branch2Lng: null,
    branch2RadiusMeters: DEFAULT_OFFICE_RADIUS_METERS,
    branch2Name: DEFAULT_BRANCH2_NAME,
    branch2Address: '',
    settingsUpdatedAt: 1,
  },
};

function loadInitialStore(): AppDataStore {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_STORE;
    const parsed = JSON.parse(raw) as Partial<AppDataStore>;
    const maxStaffId = (parsed.staffProfiles || []).reduce(
      (max, s) => (typeof s.id === 'number' && s.id > max ? s.id : max),
      0
    );
    return migrateStaffIdsSequentially({
      version: 2,
      staffProfiles: Array.isArray(parsed.staffProfiles) ? parsed.staffProfiles : [],
      earningsRoster: Array.isArray(parsed.earningsRoster) ? parsed.earningsRoster : [],
      dailyEarnings: parsed.dailyEarnings && typeof parsed.dailyEarnings === 'object' ? parsed.dailyEarnings : {},
      dailyEarningsUpdatedAt:
        parsed.dailyEarningsUpdatedAt && typeof parsed.dailyEarningsUpdatedAt === 'object'
          ? parsed.dailyEarningsUpdatedAt
          : {},
      dailyIncentives: parsed.dailyIncentives && typeof parsed.dailyIncentives === 'object' ? parsed.dailyIncentives : {},
      dailyIncentivesUpdatedAt:
        parsed.dailyIncentivesUpdatedAt && typeof parsed.dailyIncentivesUpdatedAt === 'object'
          ? parsed.dailyIncentivesUpdatedAt
          : {},
      editorsRoster: Array.isArray(parsed.editorsRoster) ? parsed.editorsRoster : [],
      dailyVideos: parsed.dailyVideos && typeof parsed.dailyVideos === 'object' ? parsed.dailyVideos : {},
      dailyVideosUpdatedAt:
        parsed.dailyVideosUpdatedAt && typeof parsed.dailyVideosUpdatedAt === 'object'
          ? parsed.dailyVideosUpdatedAt
          : {},
      dailyVideoDetails:
        parsed.dailyVideoDetails && typeof parsed.dailyVideoDetails === 'object'
          ? parsed.dailyVideoDetails
          : {},
      attendanceRoster: Array.isArray(parsed.attendanceRoster) ? parsed.attendanceRoster : [],
      dailyAttendance: normalizeDailyAttendanceMap(parsed.dailyAttendance),
      staffLiveRadar:
        parsed.staffLiveRadar && typeof parsed.staffLiveRadar === 'object'
          ? parsed.staffLiveRadar
          : {},
      salaryPayouts: Array.isArray(parsed.salaryPayouts) ? parsed.salaryPayouts : [],
      oldEmployees: Array.isArray(parsed.oldEmployees) ? parsed.oldEmployees : [],
      recentlyDeleted: Array.isArray(parsed.recentlyDeleted) ? parsed.recentlyDeleted : [],
      ownerProfile:
        parsed.ownerProfile && typeof parsed.ownerProfile === 'object'
          ? {
              photo: String(parsed.ownerProfile.photo || ''),
              phone: String(parsed.ownerProfile.phone || ''),
              updatedAt:
                typeof parsed.ownerProfile.updatedAt === 'number'
                  ? parsed.ownerProfile.updatedAt
                  : 0,
            }
          : { photo: '', phone: '', updatedAt: 0 },
      ownerAttendance:
        parsed.ownerAttendance && typeof parsed.ownerAttendance === 'object'
          ? parsed.ownerAttendance
          : {},
      submittedLeads: Array.isArray(parsed.submittedLeads) ? parsed.submittedLeads : [],
      staffMessages: Array.isArray(parsed.staffMessages) ? parsed.staffMessages : [],
      tombstones: parsed.tombstones && typeof parsed.tombstones === 'object' ? parsed.tombstones : {},
      idSequenceCounter: Math.max(
        typeof parsed.idSequenceCounter === 'number' ? parsed.idSequenceCounter : 0,
        maxStaffId
      ),
      settings: {
        googleSheetsUrl: isValidCloudSyncUrl(parsed.settings?.googleSheetsUrl)
          ? parsed.settings!.googleSheetsUrl
          : DEFAULT_GAS_WEB_APP_URL,
        sheetTitle: parsed.settings?.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
        lastSyncedAt: parsed.settings?.lastSyncedAt || null,
        autoSyncEnabled: parsed.settings?.autoSyncEnabled ?? true,
        officeLat:
          typeof parsed.settings?.officeLat === 'number'
            ? parsed.settings.officeLat
            : (parsed.settings?.settingsUpdatedAt ?? 0) === 0
              ? DEFAULT_OFFICE_LAT
              : null,
        officeLng:
          typeof parsed.settings?.officeLng === 'number'
            ? parsed.settings.officeLng
            : (parsed.settings?.settingsUpdatedAt ?? 0) === 0
              ? DEFAULT_OFFICE_LNG
              : null,
        officeRadiusMeters:
          typeof parsed.settings?.officeRadiusMeters === 'number'
            ? parsed.settings.officeRadiusMeters
            : DEFAULT_OFFICE_RADIUS_METERS,
        officeLocationName:
          parsed.settings?.officeLocationName ||
          ((parsed.settings?.settingsUpdatedAt ?? 0) === 0 ? DEFAULT_OFFICE_LOCATION_NAME : ''),
        branch2Lat:
          typeof parsed.settings?.branch2Lat === 'number' ? parsed.settings.branch2Lat : null,
        branch2Lng:
          typeof parsed.settings?.branch2Lng === 'number' ? parsed.settings.branch2Lng : null,
        branch2RadiusMeters:
          typeof parsed.settings?.branch2RadiusMeters === 'number'
            ? parsed.settings.branch2RadiusMeters
            : DEFAULT_OFFICE_RADIUS_METERS,
        branch2Name: parsed.settings?.branch2Name || DEFAULT_BRANCH2_NAME,
        branch2Address: parsed.settings?.branch2Address || '',
        settingsUpdatedAt:
          typeof parsed.settings?.settingsUpdatedAt === 'number' && parsed.settings.settingsUpdatedAt > 0
            ? parsed.settings.settingsUpdatedAt
            : 1,
      },
    });
  } catch {
    return DEFAULT_STORE;
  }
}

function collectAllUsedColors(store: AppDataStore): string[] {
  const colors: string[] = [];
  for (const s of store.staffProfiles) if (s.colorHex) colors.push(s.colorHex);
  for (const e of store.earningsRoster) if (e.colorHex) colors.push(e.colorHex);
  for (const ed of store.editorsRoster || []) if (ed.colorHex) colors.push(ed.colorHex);
  for (const o of store.oldEmployees) if (o.colorHex) colors.push(o.colorHex);
  return colors;
}

function makeUid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isVisibleInMonth(
  status: 'active' | 'resigned',
  resignedMonth: string | undefined,
  selectedMonthKey: string
): boolean {
  if (status !== 'resigned' || !resignedMonth) return true;
  // Month-locked logic: visible in resignation month and prior months; hidden in months AFTER resignation
  return selectedMonthKey <= resignedMonth;
}

function storeHasDomainData(s: AppDataStore): boolean {
  return (
    s.staffProfiles.length > 0 ||
    s.earningsRoster.length > 0 ||
    (s.editorsRoster || []).length > 0 ||
    s.attendanceRoster.length > 0 ||
    s.salaryPayouts.length > 0 ||
    s.oldEmployees.length > 0 ||
    s.recentlyDeleted.length > 0 ||
    s.idSequenceCounter > 0
  );
}

function getDomainFingerprint(s: AppDataStore): string {
  return JSON.stringify({
    staffProfiles: s.staffProfiles,
    earningsRoster: s.earningsRoster,
    dailyEarnings: s.dailyEarnings,
    dailyIncentives: s.dailyIncentives,
    editorsRoster: s.editorsRoster || [],
    dailyVideos: s.dailyVideos || {},
    dailyVideoDetails: s.dailyVideoDetails || {},
    attendanceRoster: s.attendanceRoster,
    dailyAttendance: s.dailyAttendance,
    staffLiveRadar: s.staffLiveRadar || {},
    salaryPayouts: s.salaryPayouts,
    oldEmployees: s.oldEmployees,
    recentlyDeleted: s.recentlyDeleted,
    ownerProfile: s.ownerProfile || { photo: '', phone: '', updatedAt: 0 },
    ownerAttendance: s.ownerAttendance || {},
    submittedLeads: s.submittedLeads || [],
    staffMessages: s.staffMessages || [],
    tombstones: s.tombstones || {},
    idSequenceCounter: s.idSequenceCounter,
    officeLat: s.settings.officeLat ?? null,
    officeLng: s.settings.officeLng ?? null,
    officeRadiusMeters: s.settings.officeRadiusMeters ?? 100,
    officeLocationName: s.settings.officeLocationName || '',
    branch2Address: s.settings.branch2Address || '',
  });
}

export function useAppStore(isUnlocked = true) {
  const [store, setStore] = useState<AppDataStore>(() => loadInitialStore());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isValidCloudSyncUrl(store.settings.googleSheetsUrl) ? 'idle' : 'not-configured'
  );
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [cloudHydrated, setCloudHydrated] = useState<boolean>(false);
  const [firebaseStatus, setFirebaseStatus] = useState<DbSyncStatus>('checking');
  const [firebaseMessage, setFirebaseMessage] = useState<string>('Connecting to Firebase (srikanthmentneo)...');
  const [dbSyncStatus, setDbSyncStatus] = useState<DbSyncStatus>('checking');
  const [dbSyncMessage, setDbSyncMessage] = useState<string>('');
  const syncTimerRef = useRef<number | null>(null);
  const firebaseTimerRef = useRef<number | null>(null);
  const dbTimerRef = useRef<number | null>(null);
  const storeRef = useRef<AppDataStore>(store);
  const firebaseCacheRef = useRef<FirestoreSnapshotCache>(createEmptyFirestoreCache());
  const firebaseReadyRef = useRef(false);
  const skipNextFirebasePushRef = useRef(false);
  const dbReadyRef = useRef(false);
  const backendAvailableRef = useRef(false);
  const skipNextDbPushRef = useRef(false);
  const sheetsReadyRef = useRef(false);
  const skipNextSheetsPushRef = useRef(false);
  const hasPendingSheetsEditRef = useRef(false);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  // Debounced localStorage persistence (350ms) + immediate flush on tab hide/unload for 60fps typing
  const persistTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      } catch (err) {
        console.error('Failed to persist to localStorage:', err);
      }
      persistTimerRef.current = null;
    }, 350);

    return () => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, [store]);

  useEffect(() => {
    const flushNow = () => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(storeRef.current));
      } catch {
        // ignore quota errors
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flushNow();
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Initial Express Backend DB hydration (skipped on static Vercel when no API server is configured)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isExpressBackendExpected()) {
        setDbSyncStatus('synced');
        setDbSyncMessage('Cloud Direct Mode (Firebase + Sheets)');
        dbReadyRef.current = true;
        return;
      }

      const res = await fetchStoreFromBackend();
      if (cancelled) return;

      const backendLabel =
        res.backend === 'mongodb' ? 'MongoDB Backend' : 'Firebase Backend';

      if (res.ok && res.store) {
        backendAvailableRef.current = true;
        const remoteHasData = storeHasDomainData(res.store);
        const localHasData = storeHasDomainData(store);

        if (remoteHasData) {
          skipNextDbPushRef.current = true;
          setStore((prev) => mergeStoresByUpdatedAt(prev, res.store!));
          setDbSyncStatus('synced');
          setDbSyncMessage(`Connected to ${backendLabel}`);
        } else if (localHasData) {
          setDbSyncStatus('syncing');
          const pushRes = await pushStoreToBackend(store);
          if (!cancelled) {
            if (pushRes.ok) {
              setDbSyncStatus('synced');
              setDbSyncMessage(`Migrated local data to ${backendLabel}`);
            } else if (pushRes.code === 'FIREBASE_PERMISSION_DENIED') {
              setDbSyncStatus('not-configured');
              setDbSyncMessage(
                pushRes.error || 'Firebase backend permission denied — check Rules or Service Account'
              );
            } else {
              setDbSyncStatus('error');
              setDbSyncMessage(pushRes.error || `Failed to push local data to ${backendLabel}`);
            }
          }
        } else {
          setDbSyncStatus('synced');
          setDbSyncMessage(`Connected to ${backendLabel}`);
        }
      } else if (res.code === 'MONGO_NOT_CONFIGURED' || res.code === 'FIREBASE_PERMISSION_DENIED') {
        setDbSyncStatus('not-configured');
        setDbSyncMessage(
          res.error ||
            'Backend Firebase needs Firestore Rules or FIREBASE_SERVICE_ACCOUNT_JSON'
        );
      } else {
        setDbSyncStatus('offline');
        setDbSyncMessage(res.error || 'Backend server offline — using localStorage');
      }

      dbReadyRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 1200ms debounced Express Firebase/MongoDB auto-sync (only when Express backend responded OK)
  useEffect(() => {
    if (!dbReadyRef.current || !backendAvailableRef.current) return;
    if (skipNextDbPushRef.current) {
      skipNextDbPushRef.current = false;
      return;
    }
    if (dbSyncStatus === 'not-configured') return;

    if (dbTimerRef.current) {
      window.clearTimeout(dbTimerRef.current);
    }

    setDbSyncStatus('syncing');
    dbTimerRef.current = window.setTimeout(async () => {
      const res = await pushStoreToBackend(storeRef.current);
      if (res.ok) {
        setDbSyncStatus('synced');
        setDbSyncMessage(
          res.backend === 'mongodb'
            ? 'Saved via Express MongoDB API'
            : 'Saved via Express Firebase API'
        );
      } else if (res.code === 'MONGO_NOT_CONFIGURED' || res.code === 'FIREBASE_PERMISSION_DENIED') {
        setDbSyncStatus('not-configured');
        setDbSyncMessage(
          res.error ||
            'Backend Firebase needs Firestore Rules or FIREBASE_SERVICE_ACCOUNT_JSON'
        );
      } else {
        backendAvailableRef.current = false;
        setDbSyncStatus('offline');
        setDbSyncMessage(res.error || 'Could not reach Express Firebase backend');
      }
    }, 1200);

    return () => {
      if (dbTimerRef.current) {
        window.clearTimeout(dbTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const syncDbNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setDbSyncStatus('syncing');
    const res = await pushStoreToBackend(store);
    if (res.ok) {
      setDbSyncStatus('synced');
      const label =
        res.backend === 'mongodb' ? 'Express MongoDB Backend' : 'Express Firebase Backend';
      setDbSyncMessage(`Synced via ${label}`);
      return { ok: true, message: `All 2026 records saved via ${label}.` };
    }
    if (res.code === 'MONGO_NOT_CONFIGURED' || res.code === 'FIREBASE_PERMISSION_DENIED') {
      setDbSyncStatus('not-configured');
    } else {
      setDbSyncStatus('error');
    }
    const msg = res.error || 'Backend Firebase sync failed.';
    setDbSyncMessage(msg);
    return { ok: false, message: msg };
  }, [store]);

  const pullFromDbNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setDbSyncStatus('checking');
    const res = await fetchStoreFromBackend();
    if (res.ok && res.store) {
      skipNextDbPushRef.current = true;
      setStore((prev) => mergeStoresByUpdatedAt(prev, res.store!));
      setDbSyncStatus('synced');
      const label =
        res.backend === 'mongodb' ? 'Express MongoDB Backend' : 'Express Firebase Backend';
      setDbSyncMessage(`Pulled fresh data from ${label}`);
      return { ok: true, message: `Loaded latest records from ${label}.` };
    }
    if (res.code === 'MONGO_NOT_CONFIGURED' || res.code === 'FIREBASE_PERMISSION_DENIED') {
      setDbSyncStatus('not-configured');
    } else {
      setDbSyncStatus('error');
    }
    const msg = res.error || 'Could not load from Express Firebase backend.';
    setDbSyncMessage(msg);
    return { ok: false, message: msg };
  }, []);

  // Initial Two-Way Google Sheets Cloud Hydration immediately on unlock (GET ?action=FETCH_ALL)
  useEffect(() => {
    if (!isUnlocked) return;
    let cancelled = false;

    // 1. Firebase Firestore initial hydration + real-time multi-device listener
    setFirebaseStatus('checking');
    setFirebaseMessage('Connecting to Firebase (srikanthmentneo)...');
    let unsubFirebase: (() => void) | null = null;

    (async () => {
      const fbRes = await fetchStoreFromFirebase(firebaseCacheRef.current);
      if (cancelled) return;

      if (fbRes.ok) {
        if (fbRes.hasData && fbRes.state) {
          const merged = mergeStoresByUpdatedAt(storeRef.current, fbRes.state);
          if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
            skipNextFirebasePushRef.current = true;
            skipNextSheetsPushRef.current = true;
            skipNextDbPushRef.current = true;
            setStore(merged);
          }
          // Push any local-only updates into Firebase right away
          const pushMerged = await pushStoreDiffToFirebase(merged, firebaseCacheRef.current);
          if (!cancelled) {
            if (pushMerged.ok) {
              setFirebaseStatus('synced');
              setFirebaseMessage('Firebase Live Synced (srikanthmentneo) ✓');
            } else {
              setFirebaseStatus(pushMerged.code === 'OFFLINE' ? 'offline' : 'error');
              setFirebaseMessage(pushMerged.message);
            }
          }
        } else if (storeHasDomainData(storeRef.current)) {
          setFirebaseStatus('syncing');
          const seedRes = await pushStoreDiffToFirebase(
            storeRef.current,
            firebaseCacheRef.current
          );
          if (!cancelled) {
            if (seedRes.ok) {
              setFirebaseStatus('synced');
              setFirebaseMessage('Local data saved to Firebase Firestore ✓');
            } else {
              setFirebaseStatus(seedRes.code === 'OFFLINE' ? 'offline' : 'error');
              setFirebaseMessage(seedRes.message);
            }
          }
        } else {
          setFirebaseStatus('synced');
          setFirebaseMessage('Firebase Firestore Connected (srikanthmentneo) ✓');
        }

        firebaseReadyRef.current = true;
        setCloudHydrated(true);

        // Subscribe to real-time cross-device updates from Mobile <-> Laptop
        unsubFirebase = subscribeToFirebaseStore(
          firebaseCacheRef.current,
          (remotePartial) => {
            const merged = mergeStoresByUpdatedAt(storeRef.current, remotePartial);
            if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
              skipNextFirebasePushRef.current = true;
              skipNextSheetsPushRef.current = true;
              skipNextDbPushRef.current = true;
              setStore(merged);
            }
            setFirebaseStatus('synced');
            setFirebaseMessage('Firebase Live Synced ✓');
          },
          (code, message) => {
            setFirebaseStatus(code === 'OFFLINE' ? 'offline' : 'error');
            setFirebaseMessage(message);
          }
        );
      } else {
        firebaseReadyRef.current = true;
        setFirebaseStatus(fbRes.code === 'OFFLINE' ? 'offline' : 'error');
        setFirebaseMessage(fbRes.message);
      }
    })();

    const url = storeRef.current.settings.googleSheetsUrl.trim();
    if (!isValidCloudSyncUrl(url)) {
      sheetsReadyRef.current = true;
      setCloudHydrated(true);
      setSyncStatus('not-configured');
      return () => {
        cancelled = true;
        if (unsubFirebase) unsubFirebase();
      };
    }

    (async () => {
      setSyncStatus('syncing');
      const res = await fetchCloudStateFromSheets(url);
      if (cancelled) return;

      if (res.ok && res.hasCloudData && res.state) {
        const merged = mergeStoresByUpdatedAt(storeRef.current, res.state);
        if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
          skipNextSheetsPushRef.current = true;
          skipNextDbPushRef.current = true;
          setStore(merged);
          // If local had concurrent additions not yet in cloud, push the merged snapshot back
          if (getDomainFingerprint(merged) !== getDomainFingerprint(mergeStoresByUpdatedAt({ ...DEFAULT_STORE, settings: storeRef.current.settings }, res.state))) {
            void pushFullStateToSheets(url, merged, 'SYNC_FULL_STATE');
          }
        }
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
      } else if (res.ok && !res.hasCloudData) {
        if (storeHasDomainData(storeRef.current)) {
          const pushRes = await pushFullStateToSheets(url, storeRef.current, 'SYNC_FULL_STATE');
          if (!cancelled) {
            setSyncStatus(pushRes.ok ? 'synced' : 'error');
            setSyncMessage(pushRes.message);
          }
        } else {
          setSyncStatus('synced');
          setSyncMessage('Google Sheet connected (ready)');
        }
      } else {
        setSyncStatus('error');
        setSyncMessage(res.message);
      }

      sheetsReadyRef.current = true;
      setCloudHydrated(true);
    })();

    return () => {
      cancelled = true;
      if (unsubFirebase) unsubFirebase();
    };
  }, [isUnlocked]);

  // 300ms Coalesced Real-Time Firebase Firestore Diff Push on any local edit
  useEffect(() => {
    if (!isUnlocked || !firebaseReadyRef.current) return;
    if (skipNextFirebasePushRef.current) {
      skipNextFirebasePushRef.current = false;
      return;
    }

    if (firebaseTimerRef.current) {
      window.clearTimeout(firebaseTimerRef.current);
    }

    setFirebaseStatus('syncing');
    firebaseTimerRef.current = window.setTimeout(async () => {
      const res = await pushStoreDiffToFirebase(storeRef.current, firebaseCacheRef.current);
      if (res.ok) {
        setFirebaseStatus('synced');
        setFirebaseMessage('Firebase Live Synced ✓');
      } else {
        setFirebaseStatus(res.code === 'OFFLINE' ? 'offline' : 'error');
        setFirebaseMessage(res.message);
      }
    }, 300);

    return () => {
      if (firebaseTimerRef.current) {
        window.clearTimeout(firebaseTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isUnlocked,
    store.staffProfiles,
    store.earningsRoster,
    store.dailyEarnings,
    store.dailyIncentives,
    store.editorsRoster,
    store.dailyVideos,
    store.dailyVideoDetails,
    store.attendanceRoster,
    store.dailyAttendance,
    store.staffLiveRadar,
    store.salaryPayouts,
    store.oldEmployees,
    store.recentlyDeleted,
    store.ownerProfile,
    store.ownerAttendance,
    store.submittedLeads,
    store.staffMessages,
    store.tombstones,
    store.idSequenceCounter,
    store.settings.googleSheetsUrl,
    store.settings.sheetTitle,
    store.settings.autoSyncEnabled,
    store.settings.settingsUpdatedAt,
  ]);

  const syncFirebaseNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setFirebaseStatus('syncing');
    const fbRes = await fetchStoreFromFirebase(firebaseCacheRef.current);
    if (!fbRes.ok) {
      setFirebaseStatus(fbRes.code === 'OFFLINE' ? 'offline' : 'error');
      setFirebaseMessage(fbRes.message);
      return { ok: false, message: fbRes.message };
    }
    const merged =
      fbRes.hasData && fbRes.state
        ? mergeStoresByUpdatedAt(storeRef.current, fbRes.state)
        : storeRef.current;

    if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
      skipNextFirebasePushRef.current = true;
      skipNextSheetsPushRef.current = true;
      skipNextDbPushRef.current = true;
      setStore(merged);
    }

    const pushRes = await pushStoreDiffToFirebase(merged, firebaseCacheRef.current);
    if (pushRes.ok) {
      setFirebaseStatus('synced');
      setFirebaseMessage('Firebase Live Synced (srikanthmentneo) ✓');
      return {
        ok: true,
        message: 'Two-way Firebase Firestore sync complete (Mobile ↔ Firebase ↔ Laptop) ✓',
      };
    }
    setFirebaseStatus(pushRes.code === 'OFFLINE' ? 'offline' : 'error');
    setFirebaseMessage(pushRes.message);
    return { ok: false, message: pushRes.message };
  }, []);

  const pullFromFirebaseNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setFirebaseStatus('checking');
    const fbRes = await fetchStoreFromFirebase(firebaseCacheRef.current);
    if (!fbRes.ok) {
      setFirebaseStatus(fbRes.code === 'OFFLINE' ? 'offline' : 'error');
      setFirebaseMessage(fbRes.message);
      return { ok: false, message: fbRes.message };
    }
    if (fbRes.hasData && fbRes.state) {
      const merged = mergeStoresByUpdatedAt(storeRef.current, fbRes.state);
      skipNextFirebasePushRef.current = true;
      skipNextSheetsPushRef.current = true;
      skipNextDbPushRef.current = true;
      setStore(merged);
      setFirebaseStatus('synced');
      setFirebaseMessage('Pulled latest records from Firebase ✓');
      return { ok: true, message: 'Loaded latest records from Firebase Firestore ✓' };
    }
    setFirebaseStatus('synced');
    setFirebaseMessage('Firebase Firestore connected (empty)');
    return { ok: true, message: 'Firebase Firestore connected (no remote records yet).' };
  }, []);

  const testFirebaseNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await testFirebaseConnection();
    setFirebaseStatus(res.ok ? 'synced' : res.code === 'OFFLINE' ? 'offline' : 'error');
    setFirebaseMessage(res.message);
    return { ok: res.ok, message: res.message };
  }, []);

  // Live Cross-Device Polling (every 3 seconds + window focus / visibilitychange)
  useEffect(() => {
    if (!isUnlocked) return;
    const url = store.settings.googleSheetsUrl.trim();
    if (!isValidCloudSyncUrl(url)) return;

    const pollCloud = async () => {
      if (!sheetsReadyRef.current || hasPendingSheetsEditRef.current) return;
      if (document.visibilityState === 'hidden') return;

      const res = await fetchCloudStateFromSheets(url);
      if (res.ok && res.hasCloudData && res.state && !hasPendingSheetsEditRef.current) {
        const merged = mergeStoresByUpdatedAt(storeRef.current, res.state);
        if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
          skipNextSheetsPushRef.current = true;
          skipNextDbPushRef.current = true;
          setStore(merged);
        }
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
      }
    };

    const intervalId = window.setInterval(pollCloud, 10_000);
    const handleFocus = () => {
      void pollCloud();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [isUnlocked, store.settings.googleSheetsUrl]);

  // Fast 800ms coalesced Google Sheets push on local edits
  useEffect(() => {
    if (!isUnlocked || !sheetsReadyRef.current) return;
    if (skipNextSheetsPushRef.current) {
      skipNextSheetsPushRef.current = false;
      return;
    }

    const url = store.settings.googleSheetsUrl.trim();
    if (!isValidCloudSyncUrl(url)) {
      setSyncStatus('not-configured');
      return;
    }
    if (!store.settings.autoSyncEnabled) {
      return;
    }

    hasPendingSheetsEditRef.current = true;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    setSyncStatus('syncing');
    syncTimerRef.current = window.setTimeout(async () => {
      const result = await pushFullStateToSheets(url, storeRef.current, 'SYNC_FULL_STATE');
      hasPendingSheetsEditRef.current = false;
      if (result.ok) {
        const nowIso = new Date().toISOString();
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
        skipNextSheetsPushRef.current = true;
        setStore((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastSyncedAt: nowIso },
        }));
      } else {
        setSyncStatus('error');
        setSyncMessage(result.message);
      }
    }, 800);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    store.staffProfiles,
    store.earningsRoster,
    store.dailyEarnings,
    store.dailyIncentives,
    store.editorsRoster,
    store.dailyVideos,
    store.dailyVideoDetails,
    store.attendanceRoster,
    store.dailyAttendance,
    store.staffLiveRadar,
    store.salaryPayouts,
    store.oldEmployees,
    store.recentlyDeleted,
    store.ownerProfile,
    store.ownerAttendance,
    store.submittedLeads,
    store.staffMessages,
    store.tombstones,
    store.idSequenceCounter,
    store.settings.googleSheetsUrl,
    store.settings.autoSyncEnabled,
    store.settings.settingsUpdatedAt,
  ]);

  const syncNow = useCallback(
    async (testOnly = false): Promise<{ ok: boolean; message: string }> => {
      // Always sync Firebase Firestore first
      const fbSync = await syncFirebaseNow();

      const url = storeRef.current.settings.googleSheetsUrl.trim();
      if (!isValidCloudSyncUrl(url)) {
        setSyncStatus('not-configured');
        return fbSync;
      }
      setSyncStatus('syncing');

      const fetchRes = await fetchCloudStateFromSheets(url);
      if (!fetchRes.ok) {
        if (testOnly) {
          setSyncStatus('error');
          setSyncMessage(fetchRes.message);
          return { ok: false, message: fetchRes.message };
        }
        // Fallback push if GET failed transiently
        const pushOnlyRes = await pushFullStateToSheets(url, storeRef.current, 'SYNC_FULL_STATE');
        hasPendingSheetsEditRef.current = false;
        setSyncStatus(pushOnlyRes.ok ? 'synced' : 'error');
        setSyncMessage(pushOnlyRes.message);
        return pushOnlyRes;
      }

      const merged =
        fetchRes.hasCloudData && fetchRes.state
          ? mergeStoresByUpdatedAt(storeRef.current, fetchRes.state)
          : storeRef.current;

      if (getDomainFingerprint(merged) !== getDomainFingerprint(storeRef.current)) {
        skipNextSheetsPushRef.current = true;
        skipNextDbPushRef.current = true;
        setStore(merged);
      }

      if (testOnly) {
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
        return { ok: true, message: fetchRes.message };
      }

      const pushRes = await pushFullStateToSheets(url, merged, 'SYNC_FULL_STATE');
      hasPendingSheetsEditRef.current = false;
      if (pushRes.ok) {
        const nowIso = new Date().toISOString();
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
        skipNextSheetsPushRef.current = true;
        setStore((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastSyncedAt: nowIso },
        }));
        return { ok: true, message: 'Two-way sync complete (Mobile ↔ Google Sheets ↔ Laptop) ✓' };
      }
      setSyncStatus('error');
      setSyncMessage(pushRes.message);
      return pushRes;
    },
    []
  );

  const pushSheetsFullNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const url = storeRef.current.settings.googleSheetsUrl.trim();
    if (!isValidCloudSyncUrl(url)) {
      setSyncStatus('not-configured');
      return { ok: false, message: 'Please enter your Google Apps Script Web App URL first.' };
    }
    setSyncStatus('syncing');
    const res = await pushFullStateToSheets(url, storeRef.current, 'SYNC_FULL_STATE');
    hasPendingSheetsEditRef.current = false;
    if (res.ok) {
      const nowIso = new Date().toISOString();
      setSyncStatus('synced');
      setSyncMessage(res.message);
      skipNextSheetsPushRef.current = true;
      setStore((prev) => ({
        ...prev,
        settings: { ...prev.settings, lastSyncedAt: nowIso },
      }));
    } else {
      setSyncStatus('error');
      setSyncMessage(res.message);
    }
    return res;
  }, []);

  // ---------------- STAFF PERSONAL DETAILS (MASTER STAFF) ----------------
  const reindexStaffIdsNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const cleaned = migrateStaffIdsSequentially(storeRef.current, { force: true });
    storeRef.current = cleaned;
    setStore(cleaned);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore quota
    }

    const activeCount = cleaned.staffProfiles.filter((s) => s.status === 'active').length;
    void pushStoreDiffToFirebase(cleaned, firebaseCacheRef.current);

    const url = cleaned.settings.googleSheetsUrl.trim();
    if (isValidCloudSyncUrl(url)) {
      setSyncStatus('syncing');
      const sheetsRes = await pushFullStateToSheets(url, cleaned, 'SYNC_FULL_STATE');
      hasPendingSheetsEditRef.current = false;
      if (sheetsRes.ok) {
        setSyncStatus('synced');
        setSyncMessage('Live Cloud Synced ✓');
      } else {
        setSyncStatus('error');
        setSyncMessage(sheetsRes.message);
      }
    }

    return {
      ok: true,
      message: `Re-indexed ${activeCount} active staff uniquely (#1–#${activeCount}), saved locally, and pushed to cloud ✓`,
    };
  }, []);

  const addStaffProfile = useCallback(
    (
      input: Omit<StaffProfile, 'id' | 'colorHex' | 'status' | 'createdAt'>
    ): { ok: boolean; staff?: StaffProfile; error?: string } => {
      const cleanPhone = input.phone.replace(/\D/g, '');
      const duplicate = store.staffProfiles.find(
        (s) => cleanPhone && s.phone.replace(/\D/g, '') === cleanPhone
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Phone number ${cleanPhone} is already registered to ID #${duplicate.id} (${duplicate.fullName}).`,
        };
      }

      const maxKnownId = store.staffProfiles.reduce((m, s) => (s.id > m ? s.id : m), 0);
      const nextId = Math.max(store.idSequenceCounter, maxKnownId) + 1;
      const newColor = assignUniqueEmployeeColor(collectAllUsedColors(store));
      const newStaff: StaffProfile = {
        ...input,
        id: nextId,
        colorHex: newColor,
        status: 'active',
        createdAt: new Date().toISOString(),
      };

      setStore((prev) => {
        const now = Date.now();
        const prevMaxId = prev.staffProfiles.reduce((m, s) => (s.id > m ? s.id : m), 0);
        const safeId = Math.max(prev.idSequenceCounter, prevMaxId) + 1;
        const safeColor = assignUniqueEmployeeColor(collectAllUsedColors(prev));
        const created: StaffProfile = {
          ...newStaff,
          id: safeId,
          colorHex: safeColor,
          updatedAt: now,
        };
        return {
          ...prev,
          idSequenceCounter: safeId,
          staffProfiles: [...prev.staffProfiles, created],
        };
      });

      return { ok: true, staff: newStaff };
    },
    [store]
  );

  const updateStaffProfile = useCallback(
    (id: number, updates: Partial<Omit<StaffProfile, 'id' | 'createdAt'>>): { ok: boolean; error?: string } => {
      if (updates.phone) {
        const cleanPhone = updates.phone.replace(/\D/g, '');
        const duplicate = store.staffProfiles.find(
          (s) => s.id !== id && cleanPhone && s.phone.replace(/\D/g, '') === cleanPhone
        );
        if (duplicate) {
          return {
            ok: false,
            error: `Phone number ${cleanPhone} belongs to ID #${duplicate.id} (${duplicate.fullName}).`,
          };
        }
      }

      const now = Date.now();
      setStore((prev) => ({
        ...prev,
        staffProfiles: prev.staffProfiles.map((s) =>
          s.id === id ? { ...s, ...updates, updatedAt: now } : s
        ),
      }));
      return { ok: true };
    },
    [store.staffProfiles]
  );

  const deleteStaffProfile = useCallback((id: number) => {
    const now = Date.now();
    setStore((prev) => {
      const target = prev.staffProfiles.find((s) => s.id === id);
      if (!target) return prev;
      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Staff Profile',
        deletedAt: new Date(now).toISOString(),
        recordDate: target.joiningDate,
        label: `ID #${target.id} — ${formatEmployeeDisplayName(target.fullName, target.nickname)}`,
        originalData: { staff: target },
        updatedAt: now,
        targetKey: `staff:${id}`,
      };
      // Strictly never decrement idSequenceCounter so ID # never repeats
      return {
        ...prev,
        staffProfiles: prev.staffProfiles.filter((s) => s.id !== id),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`staff:${id}`]: now },
      };
    });
  }, []);

  // ---------------- DAILY EARNINGS ROSTER (INDEPENDENT) ----------------
  const addEarningsEmployee = useCallback(
    (input: { fullName: string; nickname: string; staffId: number | null; phone?: string }): {
      ok: boolean;
      error?: string;
    } => {
      if (input.staffId !== null) {
        const linkedStaff = store.staffProfiles.find((s) => s.id === input.staffId);
        if (!linkedStaff) {
          return { ok: false, error: `Staff ID #${input.staffId} was not found in Staff Personal Details.` };
        }
        const alreadyLinked = store.earningsRoster.find(
          (e) => e.staffId === input.staffId && e.status === 'active'
        );
        if (alreadyLinked) {
          return {
            ok: false,
            error: `Staff ID #${input.staffId} is already in Daily Earnings (${alreadyLinked.fullName}).`,
          };
        }
      }

      setStore((prev) => {
        const linkedStaff =
          input.staffId !== null ? prev.staffProfiles.find((s) => s.id === input.staffId) : undefined;
        // Reuse staff's own unique color if linked, otherwise mint a fresh unique color
        const colorHex = linkedStaff
          ? linkedStaff.colorHex
          : assignUniqueEmployeeColor(collectAllUsedColors(prev));

        const now = Date.now();
        const entry: EarningsEmployee = {
          id: makeUid('er'),
          fullName: input.fullName.trim(),
          nickname: input.nickname.trim(),
          staffId: input.staffId,
          phone: (input.phone ?? linkedStaff?.phone ?? '').trim(),
          colorHex,
          status: 'active',
          createdAt: new Date(now).toISOString(),
          updatedAt: now,
        };

        return {
          ...prev,
          earningsRoster: [...prev.earningsRoster, entry],
        };
      });

      return { ok: true };
    },
    [store.earningsRoster, store.staffProfiles]
  );

  const linkEarningsEmployeeToStaff = useCallback(
    (employeeId: string, staffId: number | null): { ok: boolean; error?: string } => {
      if (staffId !== null) {
        const staff = store.staffProfiles.find((s) => s.id === staffId);
        if (!staff) {
          return { ok: false, error: `Staff ID #${staffId} not found in Staff Personal Details.` };
        }
        const conflict = store.earningsRoster.find(
          (e) => e.id !== employeeId && e.staffId === staffId && e.status === 'active'
        );
        if (conflict) {
          return {
            ok: false,
            error: `Staff ID #${staffId} is already linked to ${conflict.fullName}.`,
          };
        }
      }

      setStore((prev) => {
        const now = Date.now();
        const staff =
          staffId !== null ? prev.staffProfiles.find((s) => s.id === staffId) : undefined;
        return {
          ...prev,
          earningsRoster: prev.earningsRoster.map((e) =>
            e.id === employeeId
              ? {
                  ...e,
                  staffId,
                  colorHex: staff ? staff.colorHex : e.colorHex,
                  phone: staff && !e.phone ? staff.phone : e.phone,
                  updatedAt: now,
                }
              : e
          ),
        };
      });
      return { ok: true };
    },
    [store.earningsRoster, store.staffProfiles]
  );

  // Zero-click auto-save for Daily Earnings
  const setDailyEarning = useCallback((employeeId: string, isoDate: string, rawValue: number) => {
    const cleanAmount = Number.isFinite(rawValue) && rawValue > 0 ? Math.round(rawValue) : 0;
    const now = Date.now();
    setStore((prev) => {
      const empMap = { ...(prev.dailyEarnings[employeeId] || {}) };
      const tsMap = { ...(prev.dailyEarningsUpdatedAt?.[employeeId] || {}) };
      const nextTombstones = { ...(prev.tombstones || {}) };
      if (cleanAmount <= 0) {
        delete empMap[isoDate];
        delete tsMap[isoDate];
        nextTombstones[`earning:${employeeId}:${isoDate}`] = now;
      } else {
        empMap[isoDate] = cleanAmount;
        tsMap[isoDate] = now;
      }
      return {
        ...prev,
        dailyEarnings: {
          ...prev.dailyEarnings,
          [employeeId]: empMap,
        },
        dailyEarningsUpdatedAt: {
          ...(prev.dailyEarningsUpdatedAt || {}),
          [employeeId]: tsMap,
        },
        tombstones: nextTombstones,
      };
    });
  }, []);

  // Auto-ensures a linked EarningsEmployee exists for any active staff member before recording earning
  const setTelecallerStaffDailyEarning = useCallback(
    (staff: StaffProfile, isoDate: string, rawValue: number) => {
      const cleanAmount = Number.isFinite(rawValue) && rawValue > 0 ? Math.round(rawValue) : 0;
      const now = Date.now();
      setStore((prev) => {
        const existingEmp = prev.earningsRoster.find(
          (e) => e.staffId === staff.id && e.status === 'active'
        );
        const empId = existingEmp ? existingEmp.id : `er_staff_${staff.id}`;
        const nextRoster = existingEmp
          ? prev.earningsRoster
          : [
              ...prev.earningsRoster,
              {
                id: empId,
                fullName: staff.fullName,
                nickname: staff.nickname,
                staffId: staff.id,
                phone: staff.phone,
                colorHex: staff.colorHex,
                status: 'active' as const,
                createdAt: new Date(now).toISOString(),
                updatedAt: now,
              },
            ];
        const empMap = { ...(prev.dailyEarnings[empId] || {}) };
        const tsMap = { ...(prev.dailyEarningsUpdatedAt?.[empId] || {}) };
        const nextTombstones = { ...(prev.tombstones || {}) };
        if (cleanAmount <= 0) {
          delete empMap[isoDate];
          delete tsMap[isoDate];
          nextTombstones[`earning:${empId}:${isoDate}`] = now;
        } else {
          empMap[isoDate] = cleanAmount;
          tsMap[isoDate] = now;
        }
        return {
          ...prev,
          earningsRoster: nextRoster,
          dailyEarnings: {
            ...prev.dailyEarnings,
            [empId]: empMap,
          },
          dailyEarningsUpdatedAt: {
            ...(prev.dailyEarningsUpdatedAt || {}),
            [empId]: tsMap,
          },
          tombstones: nextTombstones,
        };
      });
    },
    []
  );

  const deleteDailyEarning = useCallback((employeeId: string, isoDate: string) => {
    const now = Date.now();
    setStore((prev) => {
      const amount = prev.dailyEarnings[employeeId]?.[isoDate] || 0;
      if (amount <= 0) return prev;
      const emp = prev.earningsRoster.find((e) => e.id === employeeId);
      const empMap = { ...(prev.dailyEarnings[employeeId] || {}) };
      const tsMap = { ...(prev.dailyEarningsUpdatedAt?.[employeeId] || {}) };
      delete empMap[isoDate];
      delete tsMap[isoDate];

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Daily Earning',
        deletedAt: new Date(now).toISOString(),
        recordDate: isoDate,
        label: emp
          ? `${formatEmployeeDisplayName(emp.fullName, emp.nickname)} — Daily Earning`
          : `Employee ${employeeId} — Daily Earning`,
        amount,
        originalData: { employeeId, isoDate, amount },
        updatedAt: now,
        targetKey: `earning:${employeeId}:${isoDate}`,
      };

      return {
        ...prev,
        dailyEarnings: { ...prev.dailyEarnings, [employeeId]: empMap },
        dailyEarningsUpdatedAt: {
          ...(prev.dailyEarningsUpdatedAt || {}),
          [employeeId]: tsMap,
        },
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`earning:${employeeId}:${isoDate}`]: now },
      };
    });
  }, []);

  // Zero-click auto-save for Daily Incentives
  const setDailyIncentive = useCallback((employeeId: string, isoDate: string, rawValue: number) => {
    const cleanAmount = Number.isFinite(rawValue) && rawValue > 0 ? Math.round(rawValue) : 0;
    const now = Date.now();
    setStore((prev) => {
      const empMap = { ...(prev.dailyIncentives[employeeId] || {}) };
      const tsMap = { ...(prev.dailyIncentivesUpdatedAt?.[employeeId] || {}) };
      const nextTombstones = { ...(prev.tombstones || {}) };
      if (cleanAmount <= 0) {
        delete empMap[isoDate];
        delete tsMap[isoDate];
        nextTombstones[`incentive:${employeeId}:${isoDate}`] = now;
      } else {
        empMap[isoDate] = cleanAmount;
        tsMap[isoDate] = now;
      }
      return {
        ...prev,
        dailyIncentives: {
          ...prev.dailyIncentives,
          [employeeId]: empMap,
        },
        dailyIncentivesUpdatedAt: {
          ...(prev.dailyIncentivesUpdatedAt || {}),
          [employeeId]: tsMap,
        },
        tombstones: nextTombstones,
      };
    });
  }, []);

  const deleteDailyIncentive = useCallback((employeeId: string, isoDate: string) => {
    const now = Date.now();
    setStore((prev) => {
      const amount = prev.dailyIncentives[employeeId]?.[isoDate] || 0;
      if (amount <= 0) return prev;
      const emp = prev.earningsRoster.find((e) => e.id === employeeId);
      const empMap = { ...(prev.dailyIncentives[employeeId] || {}) };
      const tsMap = { ...(prev.dailyIncentivesUpdatedAt?.[employeeId] || {}) };
      delete empMap[isoDate];
      delete tsMap[isoDate];

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Daily Incentive',
        deletedAt: new Date(now).toISOString(),
        recordDate: isoDate,
        label: emp
          ? `${formatEmployeeDisplayName(emp.fullName, emp.nickname)} — Daily Incentive`
          : `Employee ${employeeId} — Daily Incentive`,
        amount,
        originalData: { employeeId, isoDate, amount },
        updatedAt: now,
        targetKey: `incentive:${employeeId}:${isoDate}`,
      };

      return {
        ...prev,
        dailyIncentives: { ...prev.dailyIncentives, [employeeId]: empMap },
        dailyIncentivesUpdatedAt: {
          ...(prev.dailyIncentivesUpdatedAt || {}),
          [employeeId]: tsMap,
        },
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`incentive:${employeeId}:${isoDate}`]: now },
      };
    });
  }, []);

  const deleteEarningsEmployee = useCallback((employeeId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const emp = prev.earningsRoster.find((e) => e.id === employeeId);
      if (!emp) return prev;

      const earningsMap = prev.dailyEarnings[employeeId] || {};
      const incentivesMap = prev.dailyIncentives[employeeId] || {};
      const payouts = prev.salaryPayouts.filter((p) => p.employeeId === employeeId);

      const totalE = Object.values(earningsMap).reduce((a, b) => a + b, 0);
      const totalI = Object.values(incentivesMap).reduce((a, b) => a + b, 0);

      const nextEarnings = { ...prev.dailyEarnings };
      delete nextEarnings[employeeId];
      const nextIncentives = { ...prev.dailyIncentives };
      delete nextIncentives[employeeId];
      const nextEarnTs = { ...(prev.dailyEarningsUpdatedAt || {}) };
      delete nextEarnTs[employeeId];
      const nextIncTs = { ...(prev.dailyIncentivesUpdatedAt || {}) };
      delete nextIncTs[employeeId];

      const nextTombstones = { ...(prev.tombstones || {}), [`emp:${employeeId}`]: now };
      for (const dt of Object.keys(earningsMap)) nextTombstones[`earning:${employeeId}:${dt}`] = now;
      for (const dt of Object.keys(incentivesMap)) nextTombstones[`incentive:${employeeId}:${dt}`] = now;
      for (const p of payouts) nextTombstones[`payout:${p.id}`] = now;

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Earnings Employee',
        deletedAt: new Date(now).toISOString(),
        recordDate: emp.createdAt.slice(0, 10),
        label: `${emp.staffId ? `ID #${emp.staffId} • ` : ''}${formatEmployeeDisplayName(emp.fullName, emp.nickname)}`,
        amount: totalE + totalI,
        originalData: { emp, earningsMap, incentivesMap, payouts },
        updatedAt: now,
        targetKey: `emp:${employeeId}`,
      };

      return {
        ...prev,
        earningsRoster: prev.earningsRoster.filter((e) => e.id !== employeeId),
        dailyEarnings: nextEarnings,
        dailyEarningsUpdatedAt: nextEarnTs,
        dailyIncentives: nextIncentives,
        dailyIncentivesUpdatedAt: nextIncTs,
        salaryPayouts: prev.salaryPayouts.filter((p) => p.employeeId !== employeeId),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: nextTombstones,
      };
    });
  }, []);

  // ---------------- EDITORS (DAILY VIDEOS LOG) ----------------
  const addEditorProfile = useCallback(
    (input: { fullName: string; nickname: string; staffId: number | null; phone?: string }): {
      ok: boolean;
      error?: string;
    } => {
      if (input.staffId !== null) {
        const linkedStaff = store.staffProfiles.find((s) => s.id === input.staffId);
        if (!linkedStaff) {
          return { ok: false, error: `Staff ID #${input.staffId} was not found in Staff Personal Details.` };
        }
        const alreadyLinked = (store.editorsRoster || []).find(
          (ed) => ed.staffId === input.staffId && ed.status === 'active'
        );
        if (alreadyLinked) {
          return {
            ok: false,
            error: `Staff ID #${input.staffId} is already in Editors Log (${alreadyLinked.fullName}).`,
          };
        }
      }

      setStore((prev) => {
        const now = Date.now();
        const linkedStaff =
          input.staffId !== null ? prev.staffProfiles.find((s) => s.id === input.staffId) : undefined;
        const colorHex = linkedStaff
          ? linkedStaff.colorHex
          : assignUniqueEmployeeColor(collectAllUsedColors(prev));

        const entry: EditorProfile = {
          id: makeUid('ed'),
          fullName: input.fullName.trim(),
          nickname: input.nickname.trim(),
          staffId: input.staffId,
          phone: (input.phone ?? linkedStaff?.phone ?? '').trim(),
          colorHex,
          status: 'active',
          createdAt: new Date(now).toISOString(),
          updatedAt: now,
        };

        return {
          ...prev,
          editorsRoster: [...(prev.editorsRoster || []), entry],
        };
      });
      return { ok: true };
    },
    [store.editorsRoster, store.staffProfiles]
  );

  const linkEditorToStaff = useCallback(
    (editorId: string, staffId: number | null): { ok: boolean; error?: string } => {
      if (staffId !== null) {
        const staff = store.staffProfiles.find((s) => s.id === staffId);
        if (!staff) {
          return { ok: false, error: `Staff ID #${staffId} not found in Staff Personal Details.` };
        }
        const conflict = (store.editorsRoster || []).find(
          (ed) => ed.id !== editorId && ed.staffId === staffId && ed.status === 'active'
        );
        if (conflict) {
          return {
            ok: false,
            error: `Staff ID #${staffId} is already linked to Editor ${conflict.fullName}.`,
          };
        }
      }

      setStore((prev) => {
        const now = Date.now();
        const staff =
          staffId !== null ? prev.staffProfiles.find((s) => s.id === staffId) : undefined;
        return {
          ...prev,
          editorsRoster: (prev.editorsRoster || []).map((ed) =>
            ed.id === editorId
              ? {
                  ...ed,
                  staffId,
                  colorHex: staff ? staff.colorHex : ed.colorHex,
                  phone: staff && !ed.phone ? staff.phone : ed.phone,
                  updatedAt: now,
                }
              : ed
          ),
        };
      });
      return { ok: true };
    },
    [store.editorsRoster, store.staffProfiles]
  );

  const setDailyVideoCount = useCallback((editorId: string, isoDate: string, rawValue: number) => {
    const cleanCount = Number.isFinite(rawValue) && rawValue > 0 ? Math.round(rawValue) : 0;
    const now = Date.now();
    setStore((prev) => {
      const edMap = { ...(prev.dailyVideos?.[editorId] || {}) };
      const tsMap = { ...(prev.dailyVideosUpdatedAt?.[editorId] || {}) };
      const detMap = { ...(prev.dailyVideoDetails?.[editorId] || {}) };
      const nextTombstones = { ...(prev.tombstones || {}) };
      if (cleanCount <= 0) {
        delete edMap[isoDate];
        delete tsMap[isoDate];
        delete detMap[isoDate];
        nextTombstones[`video:${editorId}:${isoDate}`] = now;
      } else {
        edMap[isoDate] = cleanCount;
        tsMap[isoDate] = now;
        const prevDet = detMap[isoDate];
        if (prevDet) {
          detMap[isoDate] = { ...prevDet, total: cleanCount, updatedAt: now };
        }
      }
      return {
        ...prev,
        dailyVideos: {
          ...(prev.dailyVideos || {}),
          [editorId]: edMap,
        },
        dailyVideosUpdatedAt: {
          ...(prev.dailyVideosUpdatedAt || {}),
          [editorId]: tsMap,
        },
        dailyVideoDetails: {
          ...(prev.dailyVideoDetails || {}),
          [editorId]: detMap,
        },
        tombstones: nextTombstones,
      };
    });
  }, []);

  const setEditorDailyVideoBreakdown = useCallback(
    (
      target: { editorId?: string; staffId?: number },
      isoDate: string,
      input: {
        visual: number;
        strong: number;
        modelVisual: number;
        specialType?: SpecialUnder20VideoType;
        specialNote?: string;
      }
    ) => {
      const cleanVisual = Number.isFinite(input.visual) && input.visual > 0 ? Math.round(input.visual) : 0;
      const cleanStrong = Number.isFinite(input.strong) && input.strong > 0 ? Math.round(input.strong) : 0;
      const cleanModelVisual =
        Number.isFinite(input.modelVisual) && input.modelVisual > 0
          ? Math.round(input.modelVisual)
          : 0;
      const total = cleanVisual + cleanStrong + cleanModelVisual;
      const specialType: SpecialUnder20VideoType = input.specialType || '';
      const specialNote = (input.specialNote || '').trim();
      const now = Date.now();

      setStore((prev) => {
        let nextEditors = prev.editorsRoster || [];
        let resolvedEditorId = target.editorId || '';

        if (!resolvedEditorId && target.staffId != null) {
          const existing = nextEditors.find((ed) => ed.staffId === target.staffId);
          if (existing) {
            resolvedEditorId = existing.id;
          } else {
            const staff = prev.staffProfiles.find((s) => s.id === target.staffId);
            if (!staff) return prev;
            resolvedEditorId = `ed_staff_${staff.id}`;
            const newEd: EditorProfile = {
              id: resolvedEditorId,
              fullName: staff.fullName,
              nickname: staff.nickname || staff.fullName,
              staffId: staff.id,
              phone: staff.phone,
              colorHex: staff.colorHex,
              status: staff.status,
              resignedDate: staff.resignedDate,
              resignedMonth: staff.resignedMonth,
              createdAt: new Date(now).toISOString(),
              updatedAt: now,
            };
            nextEditors = [...nextEditors, newEd];
          }
        }
        if (!resolvedEditorId) return prev;

        const edMap = { ...(prev.dailyVideos?.[resolvedEditorId] || {}) };
        const tsMap = { ...(prev.dailyVideosUpdatedAt?.[resolvedEditorId] || {}) };
        const detMap = { ...(prev.dailyVideoDetails?.[resolvedEditorId] || {}) };
        const nextTombstones = { ...(prev.tombstones || {}) };

        if (total <= 0) {
          delete edMap[isoDate];
        } else {
          edMap[isoDate] = total;
        }

        if (total <= 0 && !specialType && !specialNote) {
          delete tsMap[isoDate];
          delete detMap[isoDate];
          nextTombstones[`video:${resolvedEditorId}:${isoDate}`] = now;
        } else {
          tsMap[isoDate] = now;
          detMap[isoDate] = {
            visual: cleanVisual,
            strong: cleanStrong,
            modelVisual: cleanModelVisual,
            total,
            specialType: total < 20 ? specialType : '',
            specialNote: total < 20 ? specialNote : '',
            updatedAt: now,
          };
          delete nextTombstones[`video:${resolvedEditorId}:${isoDate}`];
        }

        return {
          ...prev,
          editorsRoster: nextEditors,
          dailyVideos: {
            ...(prev.dailyVideos || {}),
            [resolvedEditorId]: edMap,
          },
          dailyVideosUpdatedAt: {
            ...(prev.dailyVideosUpdatedAt || {}),
            [resolvedEditorId]: tsMap,
          },
          dailyVideoDetails: {
            ...(prev.dailyVideoDetails || {}),
            [resolvedEditorId]: detMap,
          },
          tombstones: nextTombstones,
        };
      });
    },
    []
  );

  const deleteDailyVideoCount = useCallback((editorId: string, isoDate: string) => {
    const now = Date.now();
    setStore((prev) => {
      const count = prev.dailyVideos?.[editorId]?.[isoDate] || 0;
      const detail = prev.dailyVideoDetails?.[editorId]?.[isoDate];
      if (count <= 0 && !detail) return prev;
      const ed = (prev.editorsRoster || []).find((x) => x.id === editorId);
      const edMap = { ...(prev.dailyVideos?.[editorId] || {}) };
      const tsMap = { ...(prev.dailyVideosUpdatedAt?.[editorId] || {}) };
      const detMap = { ...(prev.dailyVideoDetails?.[editorId] || {}) };
      delete edMap[isoDate];
      delete tsMap[isoDate];
      delete detMap[isoDate];

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Daily Video Count',
        deletedAt: new Date(now).toISOString(),
        recordDate: isoDate,
        label: ed
          ? `${formatEmployeeDisplayName(ed.fullName, ed.nickname)} — ${count} Video(s)`
          : `Editor ${editorId} — ${count} Video(s)`,
        amount: count,
        originalData: { editorId, isoDate, count, detail },
        updatedAt: now,
        targetKey: `video:${editorId}:${isoDate}`,
      };

      return {
        ...prev,
        dailyVideos: { ...(prev.dailyVideos || {}), [editorId]: edMap },
        dailyVideosUpdatedAt: { ...(prev.dailyVideosUpdatedAt || {}), [editorId]: tsMap },
        dailyVideoDetails: { ...(prev.dailyVideoDetails || {}), [editorId]: detMap },
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`video:${editorId}:${isoDate}`]: now },
      };
    });
  }, []);

  const deleteEditorProfile = useCallback((editorId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const ed = (prev.editorsRoster || []).find((x) => x.id === editorId);
      if (!ed) return prev;

      const videosMap = prev.dailyVideos?.[editorId] || {};
      const totalVideos = Object.values(videosMap).reduce((a, b) => a + b, 0);

      const nextVideos = { ...(prev.dailyVideos || {}) };
      delete nextVideos[editorId];
      const nextVideosTs = { ...(prev.dailyVideosUpdatedAt || {}) };
      delete nextVideosTs[editorId];

      const nextTombstones = { ...(prev.tombstones || {}), [`editor:${editorId}`]: now };
      for (const dt of Object.keys(videosMap)) nextTombstones[`video:${editorId}:${dt}`] = now;

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Editor',
        deletedAt: new Date(now).toISOString(),
        recordDate: ed.createdAt.slice(0, 10),
        label: `${ed.staffId ? `ID #${ed.staffId} • ` : ''}${formatEmployeeDisplayName(ed.fullName, ed.nickname)} (${totalVideos} videos)`,
        amount: totalVideos,
        originalData: { ed, videosMap },
        updatedAt: now,
        targetKey: `editor:${editorId}`,
      };

      return {
        ...prev,
        editorsRoster: (prev.editorsRoster || []).filter((x) => x.id !== editorId),
        dailyVideos: nextVideos,
        dailyVideosUpdatedAt: nextVideosTs,
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: nextTombstones,
      };
    });
  }, []);

  // ---------------- RESIGN / OLD EMPLOYEES (MONTH-LOCKED) ----------------
  const resignEmployee = useCallback(
    (
      target:
        | { type: 'earnings'; employeeId: string }
        | { type: 'staff'; staffId: number }
        | { type: 'attendance'; staffId: number }
        | { type: 'editors'; editorId: string },
      resignedDate: string,
      alsoResignLinked = true
    ) => {
      const resignedMonth = resignedDate.slice(0, 7);
      const now = Date.now();

      setStore((prev) => {
        let nextStaffProfiles = [...prev.staffProfiles];
        let nextEarningsRoster = [...prev.earningsRoster];
        let nextAttendanceRoster = [...prev.attendanceRoster];
        let nextEditorsRoster = [...(prev.editorsRoster || [])];
        const newArchives: OldEmployeeRecord[] = [];

        const archiveEarningsEmp = (emp: EarningsEmployee) => {
          const earnings2026 = Object.values(prev.dailyEarnings[emp.id] || {}).reduce((a, b) => a + b, 0);
          const incentives2026 = Object.values(prev.dailyIncentives[emp.id] || {}).reduce((a, b) => a + b, 0);
          const combinedEarned2026 = earnings2026 + incentives2026;
          const salaryTaken2026 = prev.salaryPayouts
            .filter((p) => p.employeeId === emp.id)
            .reduce((a, p) => a + p.amount, 0);

          nextEarningsRoster = nextEarningsRoster.map((e) =>
            e.id === emp.id
              ? { ...e, status: 'resigned', resignedDate, resignedMonth, updatedAt: now }
              : e
          );

          if (!prev.oldEmployees.some((o) => o.source === 'earnings' && o.employeeId === emp.id)) {
            newArchives.push({
              archiveId: makeUid('old'),
              source: 'earnings',
              employeeId: emp.id,
              staffId: emp.staffId,
              fullName: emp.fullName,
              nickname: emp.nickname,
              colorHex: emp.colorHex,
              resignedDate,
              resignedMonth,
              updatedAt: now,
              finalTotals: {
                earnings2026,
                incentives2026,
                combinedEarned2026,
                salaryTaken2026,
                remainingBalance: combinedEarned2026 - salaryTaken2026,
              },
            });
          }
        };

        const archiveAttendanceStaff = (staffId: number) => {
          const staff = prev.staffProfiles.find((s) => s.id === staffId);
          const attMap = prev.dailyAttendance[String(staffId)] || {};
          const counts = Object.values(attMap).reduce(
            (acc, rec) => {
              if (rec.status === 'Present') acc.present += 1;
              else acc.absent += 1;
              return acc;
            },
            { present: 0, absent: 0 }
          );

          nextAttendanceRoster = nextAttendanceRoster.map((a) =>
            a.staffId === staffId
              ? { ...a, status: 'resigned', resignedDate, resignedMonth, updatedAt: now }
              : a
          );

          if (
            staff &&
            !prev.oldEmployees.some((o) => o.source === 'attendance' && o.staffId === staffId)
          ) {
            newArchives.push({
              archiveId: makeUid('old'),
              source: 'attendance',
              employeeId: `staff_${staffId}`,
              staffId,
              fullName: staff.fullName,
              nickname: staff.nickname,
              colorHex: staff.colorHex,
              resignedDate,
              resignedMonth,
              updatedAt: now,
              finalTotals: {
                earnings2026: 0,
                incentives2026: 0,
                combinedEarned2026: 0,
                salaryTaken2026: 0,
                remainingBalance: 0,
                attendanceCounts: counts,
              },
            });
          }
        };

        const archiveStaffProfile = (staffId: number) => {
          const staff = prev.staffProfiles.find((s) => s.id === staffId);
          if (!staff) return;
          nextStaffProfiles = nextStaffProfiles.map((s) =>
            s.id === staffId
              ? { ...s, status: 'resigned', resignedDate, resignedMonth, updatedAt: now }
              : s
          );
          if (!prev.oldEmployees.some((o) => o.source === 'staff' && o.staffId === staffId)) {
            newArchives.push({
              archiveId: makeUid('old'),
              source: 'staff',
              employeeId: `staff_${staffId}`,
              staffId,
              fullName: staff.fullName,
              nickname: staff.nickname,
              colorHex: staff.colorHex,
              resignedDate,
              resignedMonth,
              updatedAt: now,
              finalTotals: {
                earnings2026: 0,
                incentives2026: 0,
                combinedEarned2026: 0,
                salaryTaken2026: 0,
                remainingBalance: 0,
              },
            });
          }
        };

        const archiveEditorProfile = (ed: EditorProfile) => {
          const videos2026 = Object.values(prev.dailyVideos?.[ed.id] || {}).reduce(
            (a, b) => a + b,
            0
          );
          nextEditorsRoster = nextEditorsRoster.map((x) =>
            x.id === ed.id
              ? { ...x, status: 'resigned', resignedDate, resignedMonth, updatedAt: now }
              : x
          );
          if (!prev.oldEmployees.some((o) => o.source === 'editors' && o.employeeId === ed.id)) {
            newArchives.push({
              archiveId: makeUid('old'),
              source: 'editors',
              employeeId: ed.id,
              staffId: ed.staffId,
              fullName: ed.fullName,
              nickname: ed.nickname,
              colorHex: ed.colorHex,
              resignedDate,
              resignedMonth,
              updatedAt: now,
              finalTotals: {
                earnings2026: 0,
                incentives2026: 0,
                combinedEarned2026: 0,
                salaryTaken2026: 0,
                remainingBalance: 0,
                videos2026,
              },
            });
          }
        };

        if (target.type === 'earnings') {
          const emp = prev.earningsRoster.find((e) => e.id === target.employeeId);
          if (emp) {
            archiveEarningsEmp(emp);
            if (alsoResignLinked && emp.staffId !== null) {
              archiveAttendanceStaff(emp.staffId);
              archiveStaffProfile(emp.staffId);
              nextEditorsRoster
                .filter((ed) => ed.staffId === emp.staffId && ed.status === 'active')
                .forEach(archiveEditorProfile);
            }
          }
        } else if (target.type === 'staff') {
          archiveStaffProfile(target.staffId);
          if (alsoResignLinked) {
            const linkedE = prev.earningsRoster.filter(
              (e) => e.staffId === target.staffId && e.status === 'active'
            );
            linkedE.forEach(archiveEarningsEmp);
            if (prev.attendanceRoster.some((a) => a.staffId === target.staffId && a.status === 'active')) {
              archiveAttendanceStaff(target.staffId);
            }
            nextEditorsRoster
              .filter((ed) => ed.staffId === target.staffId && ed.status === 'active')
              .forEach(archiveEditorProfile);
          }
        } else if (target.type === 'attendance') {
          archiveAttendanceStaff(target.staffId);
          if (alsoResignLinked) {
            const linkedE = prev.earningsRoster.filter(
              (e) => e.staffId === target.staffId && e.status === 'active'
            );
            linkedE.forEach(archiveEarningsEmp);
            archiveStaffProfile(target.staffId);
            nextEditorsRoster
              .filter((ed) => ed.staffId === target.staffId && ed.status === 'active')
              .forEach(archiveEditorProfile);
          }
        } else if (target.type === 'editors') {
          const ed = (prev.editorsRoster || []).find((x) => x.id === target.editorId);
          if (ed) {
            archiveEditorProfile(ed);
            if (alsoResignLinked && ed.staffId !== null) {
              nextEarningsRoster
                .filter((e) => e.staffId === ed.staffId && e.status === 'active')
                .forEach(archiveEarningsEmp);
              if (prev.attendanceRoster.some((a) => a.staffId === ed.staffId && a.status === 'active')) {
                archiveAttendanceStaff(ed.staffId);
              }
              archiveStaffProfile(ed.staffId);
            }
          }
        }

        return {
          ...prev,
          staffProfiles: nextStaffProfiles,
          earningsRoster: nextEarningsRoster,
          editorsRoster: nextEditorsRoster,
          attendanceRoster: nextAttendanceRoster,
          oldEmployees: [...newArchives, ...prev.oldEmployees],
        };
      });
    },
    []
  );

  // ---------------- STAFF ATTENDANCE (INDEPENDENT) ----------------
  const addStaffToAttendance = useCallback(
    (staffId: number): { ok: boolean; error?: string } => {
      const staff = store.staffProfiles.find((s) => s.id === staffId);
      if (!staff) {
        return { ok: false, error: `Staff ID #${staffId} was not found in Staff Personal Details.` };
      }
      const exists = store.attendanceRoster.find((a) => a.staffId === staffId && a.status === 'active');
      if (exists) {
        return {
          ok: false,
          error: `ID #${staffId} (${staff.fullName}) is already in the Staff Attendance roster.`,
        };
      }

      const now = Date.now();
      setStore((prev) => ({
        ...prev,
        attendanceRoster: [
          ...prev.attendanceRoster.filter((a) => a.staffId !== staffId),
          { staffId, addedAt: new Date(now).toISOString(), status: 'active', updatedAt: now },
        ],
      }));
      return { ok: true };
    },
    [store.attendanceRoster, store.staffProfiles]
  );

  const populateAllStaffToAttendance = useCallback((): number => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const activeIds = storeRef.current.staffProfiles
      .filter((s) => s.status === 'active')
      .map((s) => s.id);
    if (activeIds.length === 0) return 0;

    setStore((prev) => {
      const existingById = new Map(prev.attendanceRoster.map((a) => [a.staffId, a]));
      let changed = false;
      const nextRoster = [...prev.attendanceRoster];
      for (const sp of prev.staffProfiles) {
        if (sp.status !== 'active') continue;
        const existing = existingById.get(sp.id);
        if (!existing) {
          nextRoster.push({ staffId: sp.id, addedAt: nowIso, status: 'active', updatedAt: now });
          changed = true;
        } else if (existing.status === 'resigned') {
          const idx = nextRoster.findIndex((a) => a.staffId === sp.id);
          if (idx >= 0) {
            nextRoster[idx] = { ...existing, status: 'active', updatedAt: now };
            changed = true;
          }
        }
      }
      if (!changed) return prev;
      return {
        ...prev,
        attendanceRoster: nextRoster.sort((a, b) => a.staffId - b.staffId),
      };
    });
    return activeIds.length;
  }, []);

  const checkInStaffAttendance = useCallback(
    (
      staffId: number,
      isoDate: string,
      photoDataUrl: string,
      capturedAt: Date = new Date(),
      method: AttendanceCaptureMethod = 'Manual Snap',
      gps?: AttendanceGpsPing
    ) => {
      const key = String(staffId);
      const checkInTime = formatISTTimeOnly(capturedAt);
      const checkInTimestamp = capturedAt.toISOString();

      setStore((prev) => {
        const now = Date.now();
        const existing = prev.dailyAttendance[key]?.[isoDate];
        const dur = existing?.checkOutTimestamp
          ? computeWorkingDuration(checkInTimestamp, existing.checkOutTimestamp)
          : null;

        const nextRecord: AttendanceRecord = {
          ...(existing?.status === 'Absent' ? {} : existing),
          status: 'Present',
          checkInTime,
          checkInPhoto: photoDataUrl,
          checkInTimestamp,
          checkInMethod: method,
          ...(gps ? { checkInGps: gps } : {}),
          totalDuration: dur ? dur.label : existing?.totalDuration,
          updatedAt: now,
        };

        // Ensure staff appears in attendanceRoster if marked via Personal Link directly
        const inRoster = prev.attendanceRoster.some((a) => a.staffId === staffId);
        const nextRoster = inRoster
          ? prev.attendanceRoster
          : [
              ...prev.attendanceRoster,
              { staffId, addedAt: checkInTimestamp, status: 'active' as const, updatedAt: now },
            ];

        const nextRadar: Record<string, StaffLiveRadarStatus> = {
          ...(prev.staffLiveRadar || {}),
          ...(gps
            ? {
                [key]: {
                  staffId,
                  lat: gps.lat,
                  lng: gps.lng,
                  distanceMeters: gps.distanceMeters,
                  insideOffice: gps.insideOffice,
                  onBreak: prev.staffLiveRadar?.[key]?.onBreak ?? false,
                  updatedAt: now,
                  updatedAtIso: checkInTimestamp,
                },
              }
            : {}),
        };

        return {
          ...prev,
          attendanceRoster: nextRoster,
          staffLiveRadar: nextRadar,
          dailyAttendance: {
            ...prev.dailyAttendance,
            [key]: {
              ...(prev.dailyAttendance[key] || {}),
              [isoDate]: nextRecord,
            },
          },
        };
      });
    },
    []
  );

  const checkOutStaffAttendance = useCallback(
    (
      staffId: number,
      isoDate: string,
      photoDataUrl: string,
      capturedAt: Date = new Date(),
      method: AttendanceCaptureMethod = 'Manual Snap',
      gps?: AttendanceGpsPing
    ) => {
      const key = String(staffId);
      const checkOutTime = formatISTTimeOnly(capturedAt);
      const checkOutTimestamp = capturedAt.toISOString();

      setStore((prev) => {
        const now = Date.now();
        const existing = prev.dailyAttendance[key]?.[isoDate];
        const dur = computeWorkingDuration(existing?.checkInTimestamp, checkOutTimestamp);

        const nextRecord: AttendanceRecord = {
          ...(existing?.status === 'Absent' ? {} : existing),
          status: 'Present',
          checkOutTime,
          checkOutPhoto: photoDataUrl,
          checkOutTimestamp,
          checkOutMethod: method,
          ...(gps ? { checkOutGps: gps } : {}),
          totalDuration: existing?.checkInTimestamp ? dur.label : '—',
          updatedAt: now,
        };

        const nextRadar: Record<string, StaffLiveRadarStatus> = {
          ...(prev.staffLiveRadar || {}),
          ...(gps
            ? {
                [key]: {
                  staffId,
                  lat: gps.lat,
                  lng: gps.lng,
                  distanceMeters: gps.distanceMeters,
                  insideOffice: false, // Left / Checked Out
                  onBreak: false,
                  updatedAt: now,
                  updatedAtIso: checkOutTimestamp,
                },
              }
            : prev.staffLiveRadar?.[key]
            ? {
                [key]: {
                  ...prev.staffLiveRadar[key],
                  insideOffice: false,
                  onBreak: false,
                  updatedAt: now,
                  updatedAtIso: checkOutTimestamp,
                },
              }
            : {}),
        };

        return {
          ...prev,
          staffLiveRadar: nextRadar,
          dailyAttendance: {
            ...prev.dailyAttendance,
            [key]: {
              ...(prev.dailyAttendance[key] || {}),
              [isoDate]: nextRecord,
            },
          },
        };
      });
    },
    []
  );

  const recordStaffGpsPing = useCallback(
    (staffId: number, gps: AttendanceGpsPing, onBreak?: boolean) => {
      const key = String(staffId);
      const now = Date.now();
      setStore((prev) => ({
        ...prev,
        staffLiveRadar: {
          ...(prev.staffLiveRadar || {}),
          [key]: {
            staffId,
            lat: gps.lat,
            lng: gps.lng,
            distanceMeters: gps.distanceMeters,
            insideOffice: gps.insideOffice,
            onBreak: onBreak ?? prev.staffLiveRadar?.[key]?.onBreak ?? false,
            updatedAt: now,
            updatedAtIso: gps.recordedAt,
          },
        },
      }));
    },
    []
  );

  const updateOwnerProfile = useCallback(
    (updates: { photo?: string; phone?: string }) => {
      const now = Date.now();
      setStore((prev) => ({
        ...prev,
        ownerProfile: {
          photo: updates.photo !== undefined ? updates.photo : prev.ownerProfile?.photo || '',
          phone: updates.phone !== undefined ? updates.phone : prev.ownerProfile?.phone || '',
          updatedAt: now,
        },
      }));
    },
    []
  );

  const recordOwnerGpsAttendance = useCallback(
    (
      mode: 'check-in' | 'check-out',
      isoDate: string,
      gps: AttendanceGpsPing,
      capturedAt: Date = new Date()
    ) => {
      const timeLabel = formatISTTimeOnly(capturedAt);
      const isoTimestamp = capturedAt.toISOString();
      const now = Date.now();

      setStore((prev) => {
        const existing = prev.ownerAttendance?.[isoDate];
        const nextCheckInTs = mode === 'check-in' ? isoTimestamp : existing?.checkInTimestamp;
        const nextCheckOutTs = mode === 'check-out' ? isoTimestamp : existing?.checkOutTimestamp;
        const dur = computeWorkingDuration(nextCheckInTs, nextCheckOutTs);

        const updatedRecord = {
          date: isoDate,
          status: 'Live Location Recorded ✓' as const,
          checkInTime: mode === 'check-in' ? timeLabel : existing?.checkInTime,
          checkInTimestamp: nextCheckInTs,
          checkInGps: mode === 'check-in' ? gps : existing?.checkInGps,
          checkOutTime: mode === 'check-out' ? timeLabel : existing?.checkOutTime,
          checkOutTimestamp: nextCheckOutTs,
          checkOutGps: mode === 'check-out' ? gps : existing?.checkOutGps,
          totalDuration:
            nextCheckInTs && nextCheckOutTs ? dur.label : existing?.totalDuration || '—',
          updatedAt: now,
        };

        return {
          ...prev,
          ownerAttendance: {
            ...(prev.ownerAttendance || {}),
            [isoDate]: updatedRecord,
          },
        };
      });
    },
    []
  );

  const toggleStaffBreakStatus = useCallback((staffId: number, onBreak: boolean) => {
    const key = String(staffId);
    const now = Date.now();
    setStore((prev) => {
      const current = prev.staffLiveRadar?.[key];
      return {
        ...prev,
        staffLiveRadar: {
          ...(prev.staffLiveRadar || {}),
          [key]: {
            staffId,
            lat: current?.lat ?? null,
            lng: current?.lng ?? null,
            distanceMeters: current?.distanceMeters ?? null,
            insideOffice: current?.insideOffice ?? true,
            onBreak,
            updatedAt: now,
            updatedAtIso: new Date(now).toISOString(),
          },
        },
      };
    });
  }, []);

  const deleteDailyAttendanceMark = useCallback((staffId: number, isoDate: string) => {
    const key = String(staffId);
    const now = Date.now();
    setStore((prev) => {
      const record = prev.dailyAttendance[key]?.[isoDate];
      if (!record) return prev;
      const staff = prev.staffProfiles.find((s) => s.id === staffId);
      const nextMap = { ...(prev.dailyAttendance[key] || {}) };
      delete nextMap[isoDate];

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Attendance Mark',
        deletedAt: new Date(now).toISOString(),
        recordDate: isoDate,
        label: staff
          ? `ID #${staff.id} ${formatEmployeeDisplayName(staff.fullName, staff.nickname)} — "${record.status}"${record.checkInTime ? ` (In: ${record.checkInTime})` : ''}`
          : `Staff #${staffId} — "${record.status}"`,
        originalData: { staffId, isoDate, record },
        updatedAt: now,
        targetKey: `attendance:${staffId}:${isoDate}`,
      };

      return {
        ...prev,
        dailyAttendance: { ...prev.dailyAttendance, [key]: nextMap },
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`attendance:${staffId}:${isoDate}`]: now },
      };
    });
  }, []);

  const deleteAttendanceRosterEntry = useCallback((staffId: number) => {
    const key = String(staffId);
    const now = Date.now();
    setStore((prev) => {
      const entry = prev.attendanceRoster.find((a) => a.staffId === staffId);
      if (!entry) return prev;
      const staff = prev.staffProfiles.find((s) => s.id === staffId);
      const attendanceMap = prev.dailyAttendance[key] || {};
      const nextDaily = { ...prev.dailyAttendance };
      delete nextDaily[key];

      const nextTombstones = { ...(prev.tombstones || {}), [`attRoster:${staffId}`]: now };
      for (const dt of Object.keys(attendanceMap)) nextTombstones[`attendance:${staffId}:${dt}`] = now;

      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Attendance Roster Entry',
        deletedAt: new Date(now).toISOString(),
        recordDate: entry.addedAt.slice(0, 10),
        label: staff
          ? `ID #${staff.id} ${formatEmployeeDisplayName(staff.fullName, staff.nickname)} — Attendance Roster`
          : `Staff #${staffId} — Attendance Roster`,
        originalData: { entry, attendanceMap },
        updatedAt: now,
        targetKey: `attRoster:${staffId}`,
      };

      return {
        ...prev,
        attendanceRoster: prev.attendanceRoster.filter((a) => a.staffId !== staffId),
        dailyAttendance: nextDaily,
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: nextTombstones,
      };
    });
  }, []);

  // ---------------- SALARY TAKEN / PAYOUTS ----------------
  const addSalaryPayout = useCallback(
    (input: {
      employeeId: string;
      date: string;
      salaryForMonth?: string;
      amount: number;
      note: string;
    }) => {
      const now = Date.now();
      const payout: SalaryPayout = {
        id: makeUid('pay'),
        employeeId: input.employeeId,
        date: input.date,
        salaryForMonth: input.salaryForMonth || input.date.slice(0, 7),
        amount: Math.round(input.amount),
        note: input.note.trim(),
        timestamp: new Date(now).toISOString(),
        updatedAt: now,
      };
      setStore((prev) => ({
        ...prev,
        salaryPayouts: [payout, ...prev.salaryPayouts].sort((a, b) =>
          b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp)
        ),
      }));
    },
    []
  );

  const deleteSalaryPayout = useCallback((payoutId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const target = prev.salaryPayouts.find((p) => p.id === payoutId);
      if (!target) return prev;
      const emp = prev.earningsRoster.find((e) => e.id === target.employeeId);
      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Salary Payout',
        deletedAt: new Date(now).toISOString(),
        recordDate: target.date,
        label: emp
          ? `${formatEmployeeDisplayName(emp.fullName, emp.nickname)} — Salary Payout${target.note ? ` (${target.note})` : ''}`
          : `Salary Payout (${target.employeeId})`,
        amount: target.amount,
        originalData: { payout: target },
        updatedAt: now,
        targetKey: `payout:${payoutId}`,
      };

      return {
        ...prev,
        salaryPayouts: prev.salaryPayouts.filter((p) => p.id !== payoutId),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`payout:${payoutId}`]: now },
      };
    });
  }, []);

  const deleteOldEmployee = useCallback((archiveId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const target = prev.oldEmployees.find((o) => o.archiveId === archiveId);
      if (!target) return prev;
      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Old Employee',
        deletedAt: new Date(now).toISOString(),
        recordDate: target.resignedDate,
        label: `${target.staffId ? `ID #${target.staffId} • ` : ''}${formatEmployeeDisplayName(
          target.fullName,
          target.nickname
        )} (Archived ${target.source})`,
        amount: target.finalTotals.combinedEarned2026,
        originalData: { record: target },
        updatedAt: now,
        targetKey: `old:${archiveId}`,
      };
      return {
        ...prev,
        oldEmployees: prev.oldEmployees.filter((o) => o.archiveId !== archiveId),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`old:${archiveId}`]: now },
      };
    });
  }, []);

  // ---------------- RECENTLY DELETED RESTORE & PERMANENT ERASE ----------------
  const restoreDeletedItem = useCallback((deleteId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const item = prev.recentlyDeleted.find((d) => d.deleteId === deleteId);
      if (!item) return prev;

      const data = item.originalData;
      let next: AppDataStore = {
        ...prev,
        recentlyDeleted: prev.recentlyDeleted.filter((d) => d.deleteId !== deleteId),
        tombstones: { ...(prev.tombstones || {}), [`trash:${deleteId}`]: now },
      };

      if (item.category === 'Daily Earning') {
        const { employeeId, isoDate, amount } = data as {
          employeeId: string;
          isoDate: string;
          amount: number;
        };
        next = {
          ...next,
          dailyEarnings: {
            ...next.dailyEarnings,
            [employeeId]: {
              ...(next.dailyEarnings[employeeId] || {}),
              [isoDate]: amount,
            },
          },
          dailyEarningsUpdatedAt: {
            ...(next.dailyEarningsUpdatedAt || {}),
            [employeeId]: {
              ...(next.dailyEarningsUpdatedAt?.[employeeId] || {}),
              [isoDate]: now,
            },
          },
        };
      } else if (item.category === 'Daily Incentive') {
        const { employeeId, isoDate, amount } = data as {
          employeeId: string;
          isoDate: string;
          amount: number;
        };
        next = {
          ...next,
          dailyIncentives: {
            ...next.dailyIncentives,
            [employeeId]: {
              ...(next.dailyIncentives[employeeId] || {}),
              [isoDate]: amount,
            },
          },
          dailyIncentivesUpdatedAt: {
            ...(next.dailyIncentivesUpdatedAt || {}),
            [employeeId]: {
              ...(next.dailyIncentivesUpdatedAt?.[employeeId] || {}),
              [isoDate]: now,
            },
          },
        };
      } else if (item.category === 'Attendance Mark') {
        const { staffId, isoDate, record, status } = data as {
          staffId: number;
          isoDate: string;
          record?: AttendanceRecord;
          status?: AttendanceStatus;
        };
        const restoredRecord: AttendanceRecord = {
          ...(record || { status: status === 'Absent' ? 'Absent' : 'Present' }),
          status:
            record &&
            (record.checkInPhoto ||
              record.checkOutPhoto ||
              record.checkInMethod === 'Owner Direct' ||
              record.checkOutMethod === 'Owner Direct')
              ? 'Present'
              : status === 'Absent'
              ? 'Absent'
              : 'Present',
          updatedAt: now,
        };
        const key = String(staffId);
        next = {
          ...next,
          dailyAttendance: {
            ...next.dailyAttendance,
            [key]: {
              ...(next.dailyAttendance[key] || {}),
              [isoDate]: restoredRecord,
            },
          },
        };
      } else if (item.category === 'Salary Payout') {
        const { payout } = data as { payout: SalaryPayout };
        const restoredPayout: SalaryPayout = { ...payout, updatedAt: now };
        const merged = [restoredPayout, ...next.salaryPayouts.filter((p) => p.id !== payout.id)].sort(
          (a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp)
        );
        next = { ...next, salaryPayouts: merged };
      } else if (item.category === 'Earnings Employee') {
        const { emp, earningsMap, incentivesMap, payouts } = data as {
          emp: EarningsEmployee;
          earningsMap: Record<string, number>;
          incentivesMap: Record<string, number>;
          payouts: SalaryPayout[];
        };
        const restoredEarnTs: Record<string, number> = {};
        for (const dt of Object.keys(earningsMap || {})) restoredEarnTs[dt] = now;
        const restoredIncTs: Record<string, number> = {};
        for (const dt of Object.keys(incentivesMap || {})) restoredIncTs[dt] = now;

        next = {
          ...next,
          earningsRoster: [
            ...next.earningsRoster.filter((e) => e.id !== emp.id),
            { ...emp, updatedAt: now },
          ],
          dailyEarnings: { ...next.dailyEarnings, [emp.id]: earningsMap || {} },
          dailyEarningsUpdatedAt: {
            ...(next.dailyEarningsUpdatedAt || {}),
            [emp.id]: restoredEarnTs,
          },
          dailyIncentives: { ...next.dailyIncentives, [emp.id]: incentivesMap || {} },
          dailyIncentivesUpdatedAt: {
            ...(next.dailyIncentivesUpdatedAt || {}),
            [emp.id]: restoredIncTs,
          },
          salaryPayouts: [
            ...next.salaryPayouts,
            ...(payouts || [])
              .filter((p) => !next.salaryPayouts.some((x) => x.id === p.id))
              .map((p) => ({ ...p, updatedAt: now })),
          ].sort((a, b) => b.date.localeCompare(a.date)),
        };
      } else if (item.category === 'Staff Profile') {
        const { staff } = data as { staff: StaffProfile };
        const filtered = next.staffProfiles.filter((s) => s.id !== staff.id);
        next = {
          ...next,
          staffProfiles: [...filtered, { ...staff, updatedAt: now }].sort((a, b) => a.id - b.id),
        };
      } else if (item.category === 'Attendance Roster Entry') {
        const { entry, attendanceMap } = data as {
          entry: AttendanceRosterEntry;
          attendanceMap: Record<string, AttendanceRecord>;
        };
        const key = String(entry.staffId);
        const normalizedMap = normalizeDailyAttendanceMap({ [key]: attendanceMap })[key] || {};
        const stampedMap: Record<string, AttendanceRecord> = {};
        for (const [dt, rec] of Object.entries(normalizedMap)) {
          stampedMap[dt] = { ...rec, updatedAt: now };
        }
        next = {
          ...next,
          attendanceRoster: [
            ...next.attendanceRoster.filter((a) => a.staffId !== entry.staffId),
            { ...entry, updatedAt: now },
          ],
          dailyAttendance: {
            ...next.dailyAttendance,
            [key]: {
              ...stampedMap,
              ...(next.dailyAttendance[key] || {}),
            },
          },
        };
      } else if (item.category === 'Daily Video Count') {
        const { editorId, isoDate, count, detail } = data as {
          editorId: string;
          isoDate: string;
          count: number;
          detail?: EditorDailyVideoDetail;
        };
        next = {
          ...next,
          dailyVideos: {
            ...(next.dailyVideos || {}),
            [editorId]: {
              ...(next.dailyVideos?.[editorId] || {}),
              [isoDate]: count,
            },
          },
          dailyVideosUpdatedAt: {
            ...(next.dailyVideosUpdatedAt || {}),
            [editorId]: {
              ...(next.dailyVideosUpdatedAt?.[editorId] || {}),
              [isoDate]: now,
            },
          },
          ...(detail
            ? {
                dailyVideoDetails: {
                  ...(next.dailyVideoDetails || {}),
                  [editorId]: {
                    ...(next.dailyVideoDetails?.[editorId] || {}),
                    [isoDate]: { ...detail, updatedAt: now },
                  },
                },
              }
            : {}),
        };
      } else if (item.category === 'Editor') {
        const { ed, videosMap } = data as {
          ed: EditorProfile;
          videosMap: Record<string, number>;
        };
        const restoredTs: Record<string, number> = {};
        for (const dt of Object.keys(videosMap || {})) restoredTs[dt] = now;
        next = {
          ...next,
          editorsRoster: [
            ...(next.editorsRoster || []).filter((x) => x.id !== ed.id),
            { ...ed, updatedAt: now },
          ],
          dailyVideos: { ...(next.dailyVideos || {}), [ed.id]: videosMap || {} },
          dailyVideosUpdatedAt: { ...(next.dailyVideosUpdatedAt || {}), [ed.id]: restoredTs },
        };
      } else if (item.category === 'Old Employee') {
        const { record } = data as { record: OldEmployeeRecord };
        const nextTomb = { ...(next.tombstones || {}) };
        delete nextTomb[`old:${record.archiveId}`];
        next = {
          ...next,
          tombstones: nextTomb,
          oldEmployees: [
            ...next.oldEmployees.filter((o) => o.archiveId !== record.archiveId),
            { ...record, updatedAt: now },
          ],
        };
      } else if (item.category === 'Editor Lead') {
        const { lead } = data as { lead: EditorSubmittedLead };
        const nextTomb = { ...(next.tombstones || {}) };
        delete nextTomb[`lead:${lead.id}`];
        next = {
          ...next,
          tombstones: nextTomb,
          submittedLeads: [
            ...(next.submittedLeads || []).filter((l) => l.id !== lead.id),
            { ...lead, updatedAt: now },
          ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        };
      } else if (item.category === 'Staff Chat Message') {
        const { msg } = data as { msg: StaffChatMessage };
        const nextTomb = { ...(next.tombstones || {}) };
        delete nextTomb[`msg:${msg.id}`];
        next = {
          ...next,
          tombstones: nextTomb,
          staffMessages: [
            ...(next.staffMessages || []).filter((m) => m.id !== msg.id),
            { ...msg, updatedAt: now },
          ].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        };
      }

      return next;
    });
  }, []);

  // ---------------- EDITORS RETURN BOX (GOOGLE MAPS LEADS) ----------------
  const submitEditorLead = useCallback(
    (input: {
      editorId: string;
      editorStaffId: number | null;
      editorName: string;
      date: string;
      companyName: string;
      phone: string;
      address: string;
      category: string;
      rawText?: string;
    }): { ok: boolean; error?: string } => {
      const company = input.companyName.trim();
      const phone = input.phone.trim();
      if (!company && !phone) {
        return { ok: false, error: 'Enter at least Company Name or Phone / WhatsApp Number.' };
      }
      const now = Date.now();
      const lead: EditorSubmittedLead = {
        id: makeUid('lead'),
        editorStaffId: input.editorStaffId,
        editorId: input.editorId,
        editorName: input.editorName.trim() || 'Editor',
        date: input.date,
        companyName: company || 'Unnamed Business',
        phone: phone || '-',
        address: input.address.trim() || '-',
        category: input.category.trim() || 'General',
        ...(input.rawText?.trim() ? { rawText: input.rawText.trim() } : {}),
        createdAt: new Date(now).toISOString(),
        updatedAt: now,
      };
      setStore((prev) => ({
        ...prev,
        submittedLeads: [lead, ...(prev.submittedLeads || [])],
      }));
      return { ok: true };
    },
    []
  );

  const deleteSubmittedLead = useCallback((leadId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const target = (prev.submittedLeads || []).find((l) => l.id === leadId);
      if (!target) return prev;
      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Editor Lead',
        deletedAt: new Date(now).toISOString(),
        recordDate: target.date,
        label: `${target.companyName} (${target.phone}) — by ${target.editorName}`,
        originalData: { lead: target },
        updatedAt: now,
        targetKey: `lead:${leadId}`,
      };
      return {
        ...prev,
        submittedLeads: (prev.submittedLeads || []).filter((l) => l.id !== leadId),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`lead:${leadId}`]: now },
      };
    });
  }, []);

  // ---------------- STAFF-TO-OWNER MULTIMODAL CHAT / DOUBT BOX ----------------
  const sendStaffChatMessage = useCallback(
    (input: {
      staffId: number;
      sender: 'staff' | 'owner';
      senderName: string;
      text?: string;
      audioDataUrl?: string;
      audioDurationSec?: number;
      photoDataUrl?: string;
    }): { ok: boolean } => {
      const text = (input.text || '').trim();
      if (!text && !input.audioDataUrl && !input.photoDataUrl) return { ok: false };
      const now = Date.now();
      const msg: StaffChatMessage = {
        id: makeUid('msg'),
        staffId: input.staffId,
        sender: input.sender,
        senderName: input.senderName,
        ...(text ? { text } : {}),
        ...(input.audioDataUrl ? { audioDataUrl: input.audioDataUrl } : {}),
        ...(input.audioDurationSec ? { audioDurationSec: input.audioDurationSec } : {}),
        ...(input.photoDataUrl ? { photoDataUrl: input.photoDataUrl } : {}),
        readByOwner: input.sender === 'owner',
        readByStaff: input.sender === 'staff',
        createdAt: new Date(now).toISOString(),
        updatedAt: now,
      };
      setStore((prev) => ({
        ...prev,
        staffMessages: [...(prev.staffMessages || []), msg],
      }));
      return { ok: true };
    },
    []
  );

  const markStaffMessagesReadByOwner = useCallback((staffId: number) => {
    const now = Date.now();
    setStore((prev) => {
      const list = prev.staffMessages || [];
      let changed = false;
      const nextList = list.map((m) => {
        if (m.staffId === staffId && m.sender === 'staff' && !m.readByOwner) {
          changed = true;
          return { ...m, readByOwner: true, updatedAt: now };
        }
        return m;
      });
      return changed ? { ...prev, staffMessages: nextList } : prev;
    });
  }, []);

  const markStaffMessagesReadByStaff = useCallback((staffId: number) => {
    const now = Date.now();
    setStore((prev) => {
      const list = prev.staffMessages || [];
      let changed = false;
      const nextList = list.map((m) => {
        if (m.staffId === staffId && m.sender === 'owner' && !m.readByStaff) {
          changed = true;
          return { ...m, readByStaff: true, updatedAt: now };
        }
        return m;
      });
      return changed ? { ...prev, staffMessages: nextList } : prev;
    });
  }, []);

  const deleteStaffChatMessage = useCallback((msgId: string) => {
    const now = Date.now();
    setStore((prev) => {
      const target = (prev.staffMessages || []).find((m) => m.id === msgId);
      if (!target) return prev;
      const item: RecentlyDeletedItem = {
        deleteId: makeUid('del'),
        category: 'Staff Chat Message',
        deletedAt: new Date(now).toISOString(),
        recordDate: target.createdAt.slice(0, 10),
        label: `ID #${target.staffId} (${target.senderName}) — ${target.text || 'Voice/Photo Message'}`,
        originalData: { msg: target },
        updatedAt: now,
        targetKey: `msg:${msgId}`,
      };
      return {
        ...prev,
        staffMessages: (prev.staffMessages || []).filter((m) => m.id !== msgId),
        recentlyDeleted: [item, ...prev.recentlyDeleted],
        tombstones: { ...(prev.tombstones || {}), [`msg:${msgId}`]: now },
      };
    });
  }, []);

  const permanentlyDeleteItem = useCallback((deleteId: string) => {
    const now = Date.now();
    setStore((prev) => ({
      ...prev,
      recentlyDeleted: prev.recentlyDeleted.filter((d) => d.deleteId !== deleteId),
      tombstones: { ...(prev.tombstones || {}), [`trash:${deleteId}`]: now },
    }));
  }, []);

  // ---------------- SETTINGS & JSON BACKUP ----------------
  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    const isGeofenceChange =
      'officeLat' in partial ||
      'officeLng' in partial ||
      'officeRadiusMeters' in partial ||
      'officeLocationName' in partial ||
      'branch2Lat' in partial ||
      'branch2Lng' in partial ||
      'branch2RadiusMeters' in partial ||
      'branch2Name' in partial ||
      'branch2Address' in partial;
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...partial,
        ...(isGeofenceChange ? { settingsUpdatedAt: Date.now() } : {}),
      },
    }));
  }, []);

  const exportJsonBackup = useCallback((): string => {
    return JSON.stringify(store, null, 2);
  }, [store]);

  const importJsonBackup = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppDataStore>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.staffProfiles)) {
        return { ok: false, error: 'Invalid WORLDBUILDING PAYMENTS backup JSON file.' };
      }
      const maxStaffId = parsed.staffProfiles.reduce(
        (max, s) => (typeof s.id === 'number' && s.id > max ? s.id : max),
        0
      );
      setStore(
        migrateStaffIdsSequentially({
          version: 2,
          staffProfiles: parsed.staffProfiles || [],
        earningsRoster: Array.isArray(parsed.earningsRoster) ? parsed.earningsRoster : [],
        dailyEarnings: parsed.dailyEarnings || {},
        dailyEarningsUpdatedAt: parsed.dailyEarningsUpdatedAt || {},
        dailyIncentives: parsed.dailyIncentives || {},
        dailyIncentivesUpdatedAt: parsed.dailyIncentivesUpdatedAt || {},
        editorsRoster: Array.isArray(parsed.editorsRoster) ? parsed.editorsRoster : [],
        dailyVideos: parsed.dailyVideos || {},
        dailyVideosUpdatedAt: parsed.dailyVideosUpdatedAt || {},
        dailyVideoDetails: parsed.dailyVideoDetails || {},
        attendanceRoster: Array.isArray(parsed.attendanceRoster) ? parsed.attendanceRoster : [],
        dailyAttendance: normalizeDailyAttendanceMap(parsed.dailyAttendance),
        staffLiveRadar:
          parsed.staffLiveRadar && typeof parsed.staffLiveRadar === 'object'
            ? parsed.staffLiveRadar
            : {},
        salaryPayouts: Array.isArray(parsed.salaryPayouts) ? parsed.salaryPayouts : [],
        oldEmployees: Array.isArray(parsed.oldEmployees) ? parsed.oldEmployees : [],
        recentlyDeleted: Array.isArray(parsed.recentlyDeleted) ? parsed.recentlyDeleted : [],
        ownerProfile:
          parsed.ownerProfile && typeof parsed.ownerProfile === 'object'
            ? {
                photo: String(parsed.ownerProfile.photo || ''),
                phone: String(parsed.ownerProfile.phone || ''),
                updatedAt:
                  typeof parsed.ownerProfile.updatedAt === 'number'
                    ? parsed.ownerProfile.updatedAt
                    : 0,
              }
            : { photo: '', phone: '', updatedAt: 0 },
        ownerAttendance:
          parsed.ownerAttendance && typeof parsed.ownerAttendance === 'object'
            ? parsed.ownerAttendance
            : {},
        submittedLeads: Array.isArray(parsed.submittedLeads) ? parsed.submittedLeads : [],
        staffMessages: Array.isArray(parsed.staffMessages) ? parsed.staffMessages : [],
        tombstones: parsed.tombstones || {},
        idSequenceCounter: Math.max(parsed.idSequenceCounter || 0, maxStaffId),
        settings: {
          googleSheetsUrl: parsed.settings?.googleSheetsUrl || DEFAULT_GAS_WEB_APP_URL,
          sheetTitle: parsed.settings?.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
          lastSyncedAt: parsed.settings?.lastSyncedAt || null,
          autoSyncEnabled: parsed.settings?.autoSyncEnabled ?? true,
          officeLat:
            typeof parsed.settings?.officeLat === 'number' ? parsed.settings.officeLat : null,
          officeLng:
            typeof parsed.settings?.officeLng === 'number' ? parsed.settings.officeLng : null,
          officeRadiusMeters:
            typeof parsed.settings?.officeRadiusMeters === 'number'
              ? parsed.settings.officeRadiusMeters
              : 100,
          officeLocationName: parsed.settings?.officeLocationName || '',
          branch2Lat:
            typeof parsed.settings?.branch2Lat === 'number' ? parsed.settings.branch2Lat : null,
          branch2Lng:
            typeof parsed.settings?.branch2Lng === 'number' ? parsed.settings.branch2Lng : null,
          branch2RadiusMeters:
            typeof parsed.settings?.branch2RadiusMeters === 'number'
              ? parsed.settings.branch2RadiusMeters
              : 100,
          branch2Name: parsed.settings?.branch2Name || DEFAULT_BRANCH2_NAME,
          branch2Address: parsed.settings?.branch2Address || '',
          settingsUpdatedAt: Date.now(),
        },
      })
      );
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to parse JSON file.',
      };
    }
  }, []);

  const staffById = useMemo(
    () => new Map(store.staffProfiles.map((s) => [s.id, s])),
    [store.staffProfiles]
  );

  const earningsEmpById = useMemo(
    () => new Map(store.earningsRoster.map((e) => [e.id, e])),
    [store.earningsRoster]
  );

  return {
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
    reindexStaffIdsNow,
    updateStaffProfile,
    deleteStaffProfile,
    addEarningsEmployee,
    linkEarningsEmployeeToStaff,
    setDailyEarning,
    setTelecallerStaffDailyEarning,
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
    updateOwnerProfile,
    recordOwnerGpsAttendance,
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
  };
}

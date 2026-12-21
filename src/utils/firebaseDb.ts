import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import {
  AppDataStore,
  AttendanceRecord,
  AttendanceRosterEntry,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  OldEmployeeRecord,
  OwnerLiveAttendanceRecord,
  OwnerProfile,
  RecentlyDeletedItem,
  SalaryPayout,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';

// Firebase configuration for project "srikanthmentneo"
export const firebaseConfig = {
  apiKey: 'AIzaSyADtt02r_niVm3M6wApY3RVAnjK-v274ls',
  authDomain: 'srikanthmentneo.firebaseapp.com',
  projectId: 'srikanthmentneo',
  storageBucket: 'srikanthmentneo.firebasestorage.app',
  messagingSenderId: '1015270692015',
  appId: '1:1015270692015:web:e27eac322f23ff7131705a',
  measurementId: 'G-EJSY4WD4YX',
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseDb(): Firestore {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }
  return cachedDb;
}

const COLLECTIONS = {
  meta: 'wb_meta',
  staffProfiles: 'wb_staff_profiles',
  earningsRoster: 'wb_earnings_roster',
  dailyEarnings: 'wb_daily_earnings',
  dailyIncentives: 'wb_daily_incentives',
  editorsRoster: 'wb_editors_roster',
  dailyVideos: 'wb_daily_videos',
  attendanceRoster: 'wb_attendance_roster',
  dailyAttendance: 'wb_daily_attendance',
  salaryPayouts: 'wb_salary_payouts',
  oldEmployees: 'wb_old_employees',
  recentlyDeleted: 'wb_recently_deleted',
  submittedLeads: 'wb_submitted_leads',
  staffMessages: 'wb_staff_messages',
} as const;

export type FirestoreSnapshotCache = Map<string, Map<string, string>>;

export function createEmptyFirestoreCache(): FirestoreSnapshotCache {
  const cache: FirestoreSnapshotCache = new Map();
  for (const colName of Object.values(COLLECTIONS)) {
    cache.set(colName, new Map());
  }
  return cache;
}

function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

function getFriendlyFirebaseError(err: unknown): { code: string; message: string } {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return {
      code: 'PERMISSION_DENIED',
      message:
        'Firestore security rules blocked access. In Firebase Console -> Firestore Database -> Rules, allow read/write for srikanthmentneo.',
    };
  }
  if (code === 'unavailable' || msg.includes('offline')) {
    return {
      code: 'OFFLINE',
      message: 'Device offline — queued changes will sync automatically when back online.',
    };
  }
  return {
    code: code || 'ERROR',
    message: msg || 'Firebase sync error.',
  };
}

interface NumericGridDoc {
  entityId: string;
  dates: Record<string, number>;
  updatedAt: Record<string, number>;
  details?: Record<string, EditorDailyVideoDetail>;
}

interface AttendanceFirestoreDoc extends AttendanceRecord {
  staffId: string;
  isoDate: string;
}

/**
 * Converts AppDataStore into normalized per-collection document maps so each image/row
 * stays well under Firestore's 1 MB document size limit.
 */
export function buildFirestoreCollectionDocs(
  store: AppDataStore
): Map<string, Map<string, Record<string, unknown>>> {
  const map = new Map<string, Map<string, Record<string, unknown>>>();
  const put = (colName: string, docId: string, data: Record<string, unknown>) => {
    let colMap = map.get(colName);
    if (!colMap) {
      colMap = new Map();
      map.set(colName, colMap);
    }
    colMap.set(docId, stripUndefined(data));
  };

  for (const colName of Object.values(COLLECTIONS)) {
    map.set(colName, new Map());
  }

  put(COLLECTIONS.meta, 'main', {
    version: store.version,
    idSequenceCounter: store.idSequenceCounter,
    sheetTitle: store.settings.sheetTitle,
    googleSheetsUrl: store.settings.googleSheetsUrl,
    autoSyncEnabled: store.settings.autoSyncEnabled,
    officeLat: store.settings.officeLat ?? null,
    officeLng: store.settings.officeLng ?? null,
    officeRadiusMeters: store.settings.officeRadiusMeters ?? 100,
    officeLocationName: store.settings.officeLocationName || '',
    branch2Lat: store.settings.branch2Lat ?? null,
    branch2Lng: store.settings.branch2Lng ?? null,
    branch2RadiusMeters: store.settings.branch2RadiusMeters ?? 100,
    branch2Name: store.settings.branch2Name || '',
    branch2Address: store.settings.branch2Address || '',
    settingsUpdatedAt: store.settings.settingsUpdatedAt || 0,
    updatedAt: Date.now(),
  });

  put(COLLECTIONS.meta, 'tombstones', {
    map: store.tombstones || {},
    updatedAt: Date.now(),
  });

  put(COLLECTIONS.meta, 'radar', {
    map: store.staffLiveRadar || {},
    updatedAt: Date.now(),
  });

  if (store.ownerProfile) {
    put(COLLECTIONS.meta, 'ownerProfile', {
      photo: store.ownerProfile.photo || '',
      phone: store.ownerProfile.phone || '',
      updatedAt: store.ownerProfile.updatedAt || 0,
    });
  }

  put(COLLECTIONS.meta, 'ownerAttendance', {
    map: store.ownerAttendance || {},
    updatedAt: Date.now(),
  });

  for (const sp of store.staffProfiles) {
    put(COLLECTIONS.staffProfiles, String(sp.id), sp as unknown as Record<string, unknown>);
  }

  for (const emp of store.earningsRoster) {
    put(COLLECTIONS.earningsRoster, emp.id, emp as unknown as Record<string, unknown>);
  }

  const writeNumericGrid = (
    colName: string,
    grid: Record<string, Record<string, number>>,
    tsGrid: Record<string, Record<string, number>> | undefined
  ) => {
    for (const [entityId, dates] of Object.entries(grid || {})) {
      if (!dates || Object.keys(dates).length === 0) continue;
      put(colName, entityId, {
        entityId,
        dates,
        updatedAt: tsGrid?.[entityId] || {},
      });
    }
  };

  writeNumericGrid(COLLECTIONS.dailyEarnings, store.dailyEarnings, store.dailyEarningsUpdatedAt);
  writeNumericGrid(
    COLLECTIONS.dailyIncentives,
    store.dailyIncentives,
    store.dailyIncentivesUpdatedAt
  );
  const videoEntityIds = new Set([
    ...Object.keys(store.dailyVideos || {}),
    ...Object.keys(store.dailyVideoDetails || {}),
  ]);
  for (const entityId of videoEntityIds) {
    const dates = store.dailyVideos?.[entityId] || {};
    const details = store.dailyVideoDetails?.[entityId] || {};
    if (Object.keys(dates).length === 0 && Object.keys(details).length === 0) continue;
    put(COLLECTIONS.dailyVideos, entityId, {
      entityId,
      dates,
      updatedAt: store.dailyVideosUpdatedAt?.[entityId] || {},
      ...(Object.keys(details).length > 0 ? { details } : {}),
    });
  }

  for (const ed of store.editorsRoster || []) {
    put(COLLECTIONS.editorsRoster, ed.id, ed as unknown as Record<string, unknown>);
  }

  for (const attEntry of store.attendanceRoster) {
    put(
      COLLECTIONS.attendanceRoster,
      String(attEntry.staffId),
      attEntry as unknown as Record<string, unknown>
    );
  }

  for (const [staffId, dateMap] of Object.entries(store.dailyAttendance || {})) {
    for (const [isoDate, rec] of Object.entries(dateMap || {})) {
      if (!rec) continue;
      put(COLLECTIONS.dailyAttendance, `${staffId}_${isoDate}`, {
        staffId: String(staffId),
        isoDate,
        ...rec,
      });
    }
  }

  for (const p of store.salaryPayouts) {
    put(COLLECTIONS.salaryPayouts, p.id, p as unknown as Record<string, unknown>);
  }

  for (const o of store.oldEmployees) {
    put(COLLECTIONS.oldEmployees, o.archiveId, o as unknown as Record<string, unknown>);
  }

  for (const del of store.recentlyDeleted) {
    put(COLLECTIONS.recentlyDeleted, del.deleteId, del as unknown as Record<string, unknown>);
  }

  for (const lead of store.submittedLeads || []) {
    put(COLLECTIONS.submittedLeads, lead.id, lead as unknown as Record<string, unknown>);
  }

  for (const msg of store.staffMessages || []) {
    put(COLLECTIONS.staffMessages, msg.id, msg as unknown as Record<string, unknown>);
  }

  return map;
}

/**
 * Reconstructs Partial<AppDataStore> from raw collection maps pulled from Firestore.
 */
function reconstructStoreFromRawMaps(
  rawCollections: Map<string, Map<string, Record<string, unknown>>>
): { partial: Partial<AppDataStore>; hasData: boolean } {
  const metaMap = rawCollections.get(COLLECTIONS.meta);
  const mainMeta = metaMap?.get('main');
  const tombDoc = metaMap?.get('tombstones');
  const radarDoc = metaMap?.get('radar');
  const ownerProfileDoc = metaMap?.get('ownerProfile');
  const ownerAttendanceDoc = metaMap?.get('ownerAttendance');

  const staffProfiles = Array.from(rawCollections.get(COLLECTIONS.staffProfiles)?.values() || []).map(
    (d) => d as unknown as StaffProfile
  );
  const earningsRoster = Array.from(
    rawCollections.get(COLLECTIONS.earningsRoster)?.values() || []
  ).map((d) => d as unknown as EarningsEmployee);
  const editorsRoster = Array.from(rawCollections.get(COLLECTIONS.editorsRoster)?.values() || []).map(
    (d) => d as unknown as EditorProfile
  );
  const attendanceRoster = Array.from(
    rawCollections.get(COLLECTIONS.attendanceRoster)?.values() || []
  ).map((d) => d as unknown as AttendanceRosterEntry);
  const salaryPayouts = Array.from(rawCollections.get(COLLECTIONS.salaryPayouts)?.values() || []).map(
    (d) => d as unknown as SalaryPayout
  );
  const oldEmployees = Array.from(rawCollections.get(COLLECTIONS.oldEmployees)?.values() || []).map(
    (d) => d as unknown as OldEmployeeRecord
  );
  const recentlyDeleted = Array.from(
    rawCollections.get(COLLECTIONS.recentlyDeleted)?.values() || []
  ).map((d) => d as unknown as RecentlyDeletedItem);
  const submittedLeads = Array.from(
    rawCollections.get(COLLECTIONS.submittedLeads)?.values() || []
  ).map((d) => d as unknown as import('../types').EditorSubmittedLead);
  const staffMessages = Array.from(
    rawCollections.get(COLLECTIONS.staffMessages)?.values() || []
  ).map((d) => d as unknown as import('../types').StaffChatMessage);

  const readNumericGrid = (colName: string) => {
    const values: Record<string, Record<string, number>> = {};
    const timestamps: Record<string, Record<string, number>> = {};
    for (const [docId, docData] of rawCollections.get(colName)?.entries() || []) {
      const typed = docData as unknown as NumericGridDoc;
      const entityId = typed.entityId || docId;
      if (typed.dates && typeof typed.dates === 'object') {
        values[entityId] = typed.dates;
      }
      if (typed.updatedAt && typeof typed.updatedAt === 'object') {
        timestamps[entityId] = typed.updatedAt;
      }
    }
    return { values, timestamps };
  };

  const earnings = readNumericGrid(COLLECTIONS.dailyEarnings);
  const incentives = readNumericGrid(COLLECTIONS.dailyIncentives);
  const videos = readNumericGrid(COLLECTIONS.dailyVideos);
  const dailyVideoDetails: Record<string, Record<string, EditorDailyVideoDetail>> = {};
  for (const [docId, docData] of rawCollections.get(COLLECTIONS.dailyVideos)?.entries() || []) {
    const typed = docData as unknown as NumericGridDoc;
    const entityId = typed.entityId || docId;
    if (typed.details && typeof typed.details === 'object') {
      dailyVideoDetails[entityId] = typed.details;
    }
  }

  const dailyAttendance: Record<string, Record<string, AttendanceRecord>> = {};
  for (const [, rawDoc] of rawCollections.get(COLLECTIONS.dailyAttendance)?.entries() || []) {
    const docData = rawDoc as unknown as AttendanceFirestoreDoc;
    const staffKey = String(docData.staffId);
    const isoDate = docData.isoDate;
    if (!staffKey || !isoDate) continue;
    const { staffId: _sid, isoDate: _dt, ...rec } = docData;
    void _sid;
    void _dt;
    if (!dailyAttendance[staffKey]) dailyAttendance[staffKey] = {};
    dailyAttendance[staffKey][isoDate] = rec as AttendanceRecord;
  }

  const maxStaffId = staffProfiles.reduce((m, s) => (s.id > m ? s.id : m), 0);
  const idSequenceCounter = Math.max(
    typeof mainMeta?.idSequenceCounter === 'number' ? mainMeta.idSequenceCounter : 0,
    maxStaffId
  );

  const hasData =
    Boolean(mainMeta) ||
    staffProfiles.length > 0 ||
    earningsRoster.length > 0 ||
    editorsRoster.length > 0 ||
    attendanceRoster.length > 0 ||
    salaryPayouts.length > 0 ||
    oldEmployees.length > 0 ||
    recentlyDeleted.length > 0;

  return {
    hasData,
    partial: {
      staffProfiles,
      earningsRoster,
      dailyEarnings: earnings.values,
      dailyEarningsUpdatedAt: earnings.timestamps,
      dailyIncentives: incentives.values,
      dailyIncentivesUpdatedAt: incentives.timestamps,
      editorsRoster,
      dailyVideos: videos.values,
      dailyVideosUpdatedAt: videos.timestamps,
      dailyVideoDetails,
      attendanceRoster,
      dailyAttendance,
      staffLiveRadar:
        radarDoc?.map && typeof radarDoc.map === 'object'
          ? (radarDoc.map as Record<string, StaffLiveRadarStatus>)
          : {},
      salaryPayouts,
      oldEmployees,
      recentlyDeleted,
      ...(ownerProfileDoc
        ? {
            ownerProfile: {
              photo: String(ownerProfileDoc.photo || ''),
              phone: String(ownerProfileDoc.phone || ''),
              updatedAt:
                typeof ownerProfileDoc.updatedAt === 'number' ? ownerProfileDoc.updatedAt : 0,
            } as OwnerProfile,
          }
        : {}),
      ownerAttendance:
        ownerAttendanceDoc?.map && typeof ownerAttendanceDoc.map === 'object'
          ? (ownerAttendanceDoc.map as Record<string, OwnerLiveAttendanceRecord>)
          : {},
      submittedLeads,
      staffMessages,
      tombstones:
        tombDoc?.map && typeof tombDoc.map === 'object'
          ? (tombDoc.map as Record<string, number>)
          : {},
      idSequenceCounter,
      ...(mainMeta
        ? {
            settings: {
              googleSheetsUrl: String(mainMeta.googleSheetsUrl || ''),
              sheetTitle: String(mainMeta.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings'),
              lastSyncedAt: null,
              autoSyncEnabled: mainMeta.autoSyncEnabled !== false,
              officeLat: typeof mainMeta.officeLat === 'number' ? mainMeta.officeLat : null,
              officeLng: typeof mainMeta.officeLng === 'number' ? mainMeta.officeLng : null,
              officeRadiusMeters:
                typeof mainMeta.officeRadiusMeters === 'number' ? mainMeta.officeRadiusMeters : 100,
              officeLocationName: String(mainMeta.officeLocationName || ''),
              branch2Lat: typeof mainMeta.branch2Lat === 'number' ? mainMeta.branch2Lat : null,
              branch2Lng: typeof mainMeta.branch2Lng === 'number' ? mainMeta.branch2Lng : null,
              branch2RadiusMeters:
                typeof mainMeta.branch2RadiusMeters === 'number' ? mainMeta.branch2RadiusMeters : 100,
              branch2Name: String(mainMeta.branch2Name || ''),
              branch2Address: String(mainMeta.branch2Address || ''),
              settingsUpdatedAt:
                typeof mainMeta.settingsUpdatedAt === 'number' ? mainMeta.settingsUpdatedAt : 0,
            },
          }
        : {}),
    },
  };
}

function populateCacheFromRawMaps(
  cache: FirestoreSnapshotCache,
  rawCollections: Map<string, Map<string, Record<string, unknown>>>
): void {
  for (const colName of Object.values(COLLECTIONS)) {
    const targetMap = new Map<string, string>();
    const rawMap = rawCollections.get(colName);
    if (rawMap) {
      for (const [docId, docData] of rawMap.entries()) {
        // Ignore updatedAt inside meta docs so pure heartbeat reads don't cause loops
        if (colName === COLLECTIONS.meta && (docId === 'main' || docId === 'radar' || docId === 'tombstones')) {
          const { updatedAt: _u, ...rest } = docData;
          void _u;
          targetMap.set(docId, JSON.stringify(rest));
        } else {
          targetMap.set(docId, JSON.stringify(docData));
        }
      }
    }
    cache.set(colName, targetMap);
  }
}

export async function fetchStoreFromFirebase(
  cacheToSeed?: FirestoreSnapshotCache
): Promise<{
  ok: boolean;
  hasData: boolean;
  state?: Partial<AppDataStore>;
  code?: string;
  message: string;
}> {
  try {
    const db = getFirebaseDb();
    const colNames = Object.values(COLLECTIONS);
    const snapshots = await Promise.all(colNames.map((c) => getDocs(collection(db, c))));

    const rawCollections = new Map<string, Map<string, Record<string, unknown>>>();
    snapshots.forEach((snap, idx) => {
      const colName = colNames[idx];
      const docMap = new Map<string, Record<string, unknown>>();
      snap.forEach((d) => {
        docMap.set(d.id, d.data() as Record<string, unknown>);
      });
      rawCollections.set(colName, docMap);
    });

    if (cacheToSeed) {
      populateCacheFromRawMaps(cacheToSeed, rawCollections);
    }

    const { partial, hasData } = reconstructStoreFromRawMaps(rawCollections);
    return {
      ok: true,
      hasData,
      state: partial,
      message: hasData
        ? 'Connected to Firebase Firestore (srikanthmentneo) ✓'
        : 'Firebase Firestore connected (ready)',
    };
  } catch (err) {
    const friendly = getFriendlyFirebaseError(err);
    return {
      ok: false,
      hasData: false,
      code: friendly.code,
      message: friendly.message,
    };
  }
}

export async function pushStoreDiffToFirebase(
  store: AppDataStore,
  cache: FirestoreSnapshotCache
): Promise<{ ok: boolean; writesCount: number; code?: string; message: string }> {
  try {
    const db = getFirebaseDb();
    const nextDocs = buildFirestoreCollectionDocs(store);

    type PendingOp =
      | { type: 'set'; colName: string; docId: string; data: Record<string, unknown>; sig: string }
      | { type: 'delete'; colName: string; docId: string };

    const ops: PendingOp[] = [];

    for (const colName of Object.values(COLLECTIONS)) {
      const prevMap = cache.get(colName) || new Map<string, string>();
      const nextMap = nextDocs.get(colName) || new Map<string, Record<string, unknown>>();

      for (const [docId, docData] of nextMap.entries()) {
        let sigObj = docData;
        if (colName === COLLECTIONS.meta && (docId === 'main' || docId === 'radar' || docId === 'tombstones')) {
          const { updatedAt: _u, ...rest } = docData;
          void _u;
          sigObj = rest;
        }
        const sig = JSON.stringify(sigObj);
        if (prevMap.get(docId) !== sig) {
          ops.push({ type: 'set', colName, docId, data: docData, sig });
        }
      }

      for (const prevDocId of prevMap.keys()) {
        if (!nextMap.has(prevDocId)) {
          ops.push({ type: 'delete', colName, docId: prevDocId });
        }
      }
    }

    if (ops.length === 0) {
      return { ok: true, writesCount: 0, message: 'Firebase Firestore up to date ✓' };
    }

    // Commit in safe chunks of 400 (Firestore max is 500 ops per batch)
    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const slice = ops.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (const op of slice) {
        const ref = doc(db, op.colName, op.docId);
        if (op.type === 'set') {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();

      // Record committed operations in cache immediately to suppress snapshot echo writes
      for (const op of slice) {
        let colCache = cache.get(op.colName);
        if (!colCache) {
          colCache = new Map();
          cache.set(op.colName, colCache);
        }
        if (op.type === 'set') {
          colCache.set(op.docId, op.sig);
        } else {
          colCache.delete(op.docId);
        }
      }
    }

    return {
      ok: true,
      writesCount: ops.length,
      message: `Firebase Firestore synced (${ops.length} update${ops.length === 1 ? '' : 's'}) ✓`,
    };
  } catch (err) {
    const friendly = getFriendlyFirebaseError(err);
    return {
      ok: false,
      writesCount: 0,
      code: friendly.code,
      message: friendly.message,
    };
  }
}

/**
 * Attaches real-time Firestore onSnapshot listeners across all collections so any change
 * made on a mobile phone or laptop updates every other open browser immediately.
 */
export function subscribeToFirebaseStore(
  cache: FirestoreSnapshotCache,
  onRemoteState: (partial: Partial<AppDataStore>) => void,
  onError: (code: string, message: string) => void
): () => void {
  const db = getFirebaseDb();
  const colNames = Object.values(COLLECTIONS);
  const rawCollections = new Map<string, Map<string, Record<string, unknown>>>();
  const initializedCols = new Set<string>();
  let emitTimer: number | null = null;

  const scheduleEmit = () => {
    if (emitTimer !== null) window.clearTimeout(emitTimer);
    emitTimer = window.setTimeout(() => {
      populateCacheFromRawMaps(cache, rawCollections);
      const { partial, hasData } = reconstructStoreFromRawMaps(rawCollections);
      if (hasData) {
        onRemoteState(partial);
      }
    }, 120);
  };

  const unsubs = colNames.map((colName) =>
    onSnapshot(
      collection(db, colName),
      (snapshot) => {
        const docMap = new Map<string, Record<string, unknown>>();
        snapshot.forEach((d) => {
          docMap.set(d.id, d.data() as Record<string, unknown>);
        });
        rawCollections.set(colName, docMap);

        const isInitialEvent = !initializedCols.has(colName);
        initializedCols.add(colName);

        // Emit once all collections finish initial load OR whenever any real-time change arrives
        if (!isInitialEvent || initializedCols.size === colNames.length) {
          if (!snapshot.metadata.hasPendingWrites) {
            scheduleEmit();
          }
        }
      },
      (err) => {
        const friendly = getFriendlyFirebaseError(err);
        onError(friendly.code, friendly.message);
      }
    )
  );

  return () => {
    if (emitTimer !== null) window.clearTimeout(emitTimer);
    unsubs.forEach((u) => u());
  };
}

export async function testFirebaseConnection(): Promise<{
  ok: boolean;
  code?: string;
  message: string;
}> {
  try {
    const db = getFirebaseDb();
    await getDoc(doc(db, COLLECTIONS.meta, 'main'));
    return {
      ok: true,
      message: `Connected to Firebase Firestore project "${firebaseConfig.projectId}" ✓`,
    };
  } catch (err) {
    const friendly = getFriendlyFirebaseError(err);
    return {
      ok: false,
      code: friendly.code,
      message: friendly.message,
    };
  }
}

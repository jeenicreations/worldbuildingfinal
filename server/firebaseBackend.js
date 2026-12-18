import { getApps as getAdminApps, initializeApp as initializeAdminApp, cert } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  collection as clientCollection,
  doc as clientDoc,
  getDoc as clientGetDoc,
  getDocs as clientGetDocs,
  getFirestore as getClientFirestore,
  writeBatch as clientWriteBatch,
} from 'firebase/firestore';

export const FIREBASE_CONFIG = {
  apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyADtt02r_niVm3M6wApY3RVAnjK-v274ls',
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'srikanthmentneo.firebaseapp.com',
  projectId: process.env.FIREBASE_PROJECT_ID || 'srikanthmentneo',
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'srikanthmentneo.firebasestorage.app',
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '1015270692015',
  appId: process.env.FIREBASE_APP_ID || '1:1015270692015:web:e27eac322f23ff7131705a',
  measurementId: process.env.FIREBASE_MEASUREMENT_ID || 'G-EJSY4WD4YX',
};

export const COLLECTIONS = {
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
};

let adminDb = null;
let clientDb = null;

function parseServiceAccountFromEnv() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch (err) {
      console.warn('Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err instanceof Error ? err.message : err);
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();
  if (clientEmail && privateKey) {
    return {
      projectId: FIREBASE_CONFIG.projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export function isFirebaseAdminConfigured() {
  return Boolean(parseServiceAccountFromEnv());
}

export function getBackendFirestore() {
  const sa = parseServiceAccountFromEnv();
  if (sa) {
    if (!adminDb) {
      const app =
        getAdminApps().length > 0
          ? getAdminApps()[0]
          : initializeAdminApp({
              credential: cert(sa),
              projectId: sa.project_id || sa.projectId || FIREBASE_CONFIG.projectId,
            });
      adminDb = getAdminFirestore(app);
    }
    return { mode: 'admin', db: adminDb };
  }

  if (!clientDb) {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
    clientDb = getClientFirestore(app);
  }
  return { mode: 'client-sdk', db: clientDb };
}

function stripUndefined(input) {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v));
  }
  if (input && typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out;
  }
  return input;
}

export function classifyFirebaseError(err) {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return {
      code: 'FIREBASE_PERMISSION_DENIED',
      message:
        'Firestore security rules blocked backend access. Publish open/test read-write rules in Firebase Console (srikanthmentneo) OR set FIREBASE_SERVICE_ACCOUNT_JSON in .env / Vercel env.',
    };
  }
  return {
    code: code || 'FIREBASE_ERROR',
    message: msg || 'Firebase backend error.',
  };
}

async function readCollectionDocs(backend, colName) {
  const map = new Map();
  if (backend.mode === 'admin') {
    const snap = await backend.db.collection(colName).get();
    snap.forEach((d) => map.set(d.id, d.data()));
  } else {
    const snap = await clientGetDocs(clientCollection(backend.db, colName));
    snap.forEach((d) => map.set(d.id, d.data()));
  }
  return map;
}

export async function readFullStoreFromFirebaseBackend() {
  const backend = getBackendFirestore();
  const colNames = Object.values(COLLECTIONS);
  const colMaps = await Promise.all(colNames.map((c) => readCollectionDocs(backend, c)));

  const raw = new Map();
  colNames.forEach((name, idx) => raw.set(name, colMaps[idx]));

  const metaMap = raw.get(COLLECTIONS.meta);
  const mainMeta = metaMap?.get('main') || {};
  const tombDoc = metaMap?.get('tombstones') || {};
  const radarDoc = metaMap?.get('radar') || {};

  const staffProfiles = Array.from(raw.get(COLLECTIONS.staffProfiles)?.values() || []).sort(
    (a, b) => (a.id || 0) - (b.id || 0)
  );
  const earningsRoster = Array.from(raw.get(COLLECTIONS.earningsRoster)?.values() || []);
  const editorsRoster = Array.from(raw.get(COLLECTIONS.editorsRoster)?.values() || []);
  const attendanceRoster = Array.from(raw.get(COLLECTIONS.attendanceRoster)?.values() || []).sort(
    (a, b) => (a.staffId || 0) - (b.staffId || 0)
  );
  const salaryPayouts = Array.from(raw.get(COLLECTIONS.salaryPayouts)?.values() || []).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );
  const oldEmployees = Array.from(raw.get(COLLECTIONS.oldEmployees)?.values() || []);
  const recentlyDeleted = Array.from(raw.get(COLLECTIONS.recentlyDeleted)?.values() || []).sort(
    (a, b) => String(b.deletedAt || '').localeCompare(String(a.deletedAt || ''))
  );
  const submittedLeads = Array.from(raw.get(COLLECTIONS.submittedLeads)?.values() || []);
  const staffMessages = Array.from(raw.get(COLLECTIONS.staffMessages)?.values() || []);

  const readNumericGrid = (colName) => {
    const values = {};
    const timestamps = {};
    for (const [docId, data] of raw.get(colName)?.entries() || []) {
      const entityId = data.entityId || docId;
      if (data.dates && typeof data.dates === 'object') {
        values[entityId] = data.dates;
      }
      if (data.updatedAt && typeof data.updatedAt === 'object') {
        timestamps[entityId] = data.updatedAt;
      }
    }
    return { values, timestamps };
  };

  const earnings = readNumericGrid(COLLECTIONS.dailyEarnings);
  const incentives = readNumericGrid(COLLECTIONS.dailyIncentives);
  const videos = readNumericGrid(COLLECTIONS.dailyVideos);
  const dailyVideoDetails = {};
  for (const [docId, data] of raw.get(COLLECTIONS.dailyVideos)?.entries() || []) {
    const entityId = data.entityId || docId;
    if (data.details && typeof data.details === 'object') {
      dailyVideoDetails[entityId] = data.details;
    }
  }

  const dailyAttendance = {};
  for (const data of raw.get(COLLECTIONS.dailyAttendance)?.values() || []) {
    const staffKey = String(data.staffId || '');
    const isoDate = data.isoDate;
    if (!staffKey || !isoDate) continue;
    const { staffId: _s, isoDate: _d, ...rec } = data;
    if (!dailyAttendance[staffKey]) dailyAttendance[staffKey] = {};
    dailyAttendance[staffKey][isoDate] = rec;
  }

  const maxStaffId = staffProfiles.reduce((m, s) => (s.id > m ? s.id : m), 0);

  return {
    mode: backend.mode,
    store: {
      version: 2,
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
      staffLiveRadar: radarDoc.map && typeof radarDoc.map === 'object' ? radarDoc.map : {},
      salaryPayouts,
      oldEmployees,
      recentlyDeleted,
      submittedLeads,
      staffMessages,
      tombstones: tombDoc.map && typeof tombDoc.map === 'object' ? tombDoc.map : {},
      idSequenceCounter: Math.max(Number(mainMeta.idSequenceCounter || 0), maxStaffId),
      settings: {
        googleSheetsUrl: mainMeta.googleSheetsUrl || '',
        sheetTitle: mainMeta.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
        lastSyncedAt: mainMeta.lastSyncedAt || null,
        autoSyncEnabled: mainMeta.autoSyncEnabled ?? true,
        officeLat: typeof mainMeta.officeLat === 'number' ? mainMeta.officeLat : null,
        officeLng: typeof mainMeta.officeLng === 'number' ? mainMeta.officeLng : null,
        officeRadiusMeters:
          typeof mainMeta.officeRadiusMeters === 'number' ? mainMeta.officeRadiusMeters : 100,
        officeLocationName: mainMeta.officeLocationName || '',
        branch2Lat: typeof mainMeta.branch2Lat === 'number' ? mainMeta.branch2Lat : null,
        branch2Lng: typeof mainMeta.branch2Lng === 'number' ? mainMeta.branch2Lng : null,
        branch2RadiusMeters:
          typeof mainMeta.branch2RadiusMeters === 'number' ? mainMeta.branch2RadiusMeters : 100,
        branch2Name: mainMeta.branch2Name || '',
        branch2Address: mainMeta.branch2Address || '',
        ownerBiometricEnabled: Boolean(mainMeta.ownerBiometricEnabled),
        settingsUpdatedAt: Number(mainMeta.settingsUpdatedAt || 0),
      },
    },
  };
}

function buildTargetCollectionMap(body) {
  const next = new Map();
  for (const colName of Object.values(COLLECTIONS)) {
    next.set(colName, new Map());
  }
  const put = (colName, docId, data) => {
    next.get(colName).set(String(docId), stripUndefined(data));
  };

  put(COLLECTIONS.meta, 'main', {
    version: 2,
    idSequenceCounter: Number(body.idSequenceCounter || 0),
    sheetTitle: body.settings?.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
    googleSheetsUrl: body.settings?.googleSheetsUrl || '',
    lastSyncedAt: body.settings?.lastSyncedAt || null,
    autoSyncEnabled: body.settings?.autoSyncEnabled ?? true,
    officeLat: body.settings?.officeLat ?? null,
    officeLng: body.settings?.officeLng ?? null,
    officeRadiusMeters: body.settings?.officeRadiusMeters ?? 100,
    officeLocationName: body.settings?.officeLocationName || '',
    branch2Lat: body.settings?.branch2Lat ?? null,
    branch2Lng: body.settings?.branch2Lng ?? null,
    branch2RadiusMeters: body.settings?.branch2RadiusMeters ?? 100,
    branch2Name: body.settings?.branch2Name || '',
    branch2Address: body.settings?.branch2Address || '',
    ownerBiometricEnabled: Boolean(body.settings?.ownerBiometricEnabled),
    settingsUpdatedAt: Number(body.settings?.settingsUpdatedAt || 0),
    updatedAt: Date.now(),
  });

  put(COLLECTIONS.meta, 'tombstones', {
    map: body.tombstones || {},
    updatedAt: Date.now(),
  });

  put(COLLECTIONS.meta, 'radar', {
    map: body.staffLiveRadar || {},
    updatedAt: Date.now(),
  });

  for (const sp of body.staffProfiles || []) {
    put(COLLECTIONS.staffProfiles, String(sp.id), sp);
  }
  for (const emp of body.earningsRoster || []) {
    put(COLLECTIONS.earningsRoster, emp.id, emp);
  }

  const putGrid = (colName, grid, tsGrid) => {
    for (const [entityId, dates] of Object.entries(grid || {})) {
      if (!dates || Object.keys(dates).length === 0) continue;
      put(colName, entityId, {
        entityId,
        dates,
        updatedAt: tsGrid?.[entityId] || {},
      });
    }
  };
  putGrid(COLLECTIONS.dailyEarnings, body.dailyEarnings, body.dailyEarningsUpdatedAt);
  putGrid(COLLECTIONS.dailyIncentives, body.dailyIncentives, body.dailyIncentivesUpdatedAt);
  const videoIds = new Set([
    ...Object.keys(body.dailyVideos || {}),
    ...Object.keys(body.dailyVideoDetails || {}),
  ]);
  for (const entityId of videoIds) {
    const dates = body.dailyVideos?.[entityId] || {};
    const details = body.dailyVideoDetails?.[entityId] || {};
    if (Object.keys(dates).length === 0 && Object.keys(details).length === 0) continue;
    put(COLLECTIONS.dailyVideos, entityId, {
      entityId,
      dates,
      updatedAt: body.dailyVideosUpdatedAt?.[entityId] || {},
      ...(Object.keys(details).length > 0 ? { details } : {}),
    });
  }

  for (const ed of body.editorsRoster || []) {
    put(COLLECTIONS.editorsRoster, ed.id, ed);
  }
  for (const att of body.attendanceRoster || []) {
    put(COLLECTIONS.attendanceRoster, String(att.staffId), att);
  }
  for (const [staffId, dateMap] of Object.entries(body.dailyAttendance || {})) {
    for (const [isoDate, rec] of Object.entries(dateMap || {})) {
      if (!rec) continue;
      put(COLLECTIONS.dailyAttendance, `${staffId}_${isoDate}`, {
        staffId: String(staffId),
        isoDate,
        ...rec,
      });
    }
  }
  for (const p of body.salaryPayouts || []) {
    put(COLLECTIONS.salaryPayouts, p.id, p);
  }
  for (const o of body.oldEmployees || []) {
    put(COLLECTIONS.oldEmployees, o.archiveId, o);
  }
  for (const d of body.recentlyDeleted || []) {
    put(COLLECTIONS.recentlyDeleted, d.deleteId, d);
  }
  for (const lead of body.submittedLeads || []) {
    put(COLLECTIONS.submittedLeads, lead.id, lead);
  }
  for (const msg of body.staffMessages || []) {
    put(COLLECTIONS.staffMessages, msg.id, msg);
  }

  return next;
}

export async function writeFullStoreToFirebaseBackend(body) {
  const backend = getBackendFirestore();
  const target = buildTargetCollectionMap(body);
  const colNames = Object.values(COLLECTIONS);

  const existingMaps = await Promise.all(colNames.map((c) => readCollectionDocs(backend, c)));
  const ops = [];

  colNames.forEach((colName, idx) => {
    const prev = existingMaps[idx];
    const next = target.get(colName);

    for (const [docId, data] of next.entries()) {
      const prevDoc = prev.get(docId);
      if (!prevDoc || JSON.stringify(prevDoc) !== JSON.stringify(data)) {
        ops.push({ type: 'set', colName, docId, data });
      }
    }
    for (const prevDocId of prev.keys()) {
      if (!next.has(prevDocId)) {
        ops.push({ type: 'delete', colName, docId: prevDocId });
      }
    }
  });

  if (ops.length === 0) {
    return { mode: backend.mode, writesCount: 0 };
  }

  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const slice = ops.slice(i, i + CHUNK);
    if (backend.mode === 'admin') {
      const batch = backend.db.batch();
      for (const op of slice) {
        const ref = backend.db.collection(op.colName).doc(op.docId);
        if (op.type === 'set') batch.set(ref, op.data);
        else batch.delete(ref);
      }
      await batch.commit();
    } else {
      const batch = clientWriteBatch(backend.db);
      for (const op of slice) {
        const ref = clientDoc(backend.db, op.colName, op.docId);
        if (op.type === 'set') batch.set(ref, op.data);
        else batch.delete(ref);
      }
      await batch.commit();
    }
  }

  return { mode: backend.mode, writesCount: ops.length };
}

export async function checkFirebaseBackendHealth() {
  const backend = getBackendFirestore();
  try {
    if (backend.mode === 'admin') {
      await backend.db.collection(COLLECTIONS.meta).doc('main').get();
    } else {
      await clientGetDoc(clientDoc(backend.db, COLLECTIONS.meta, 'main'));
    }
    return {
      configured: true,
      connected: true,
      mode: backend.mode,
      projectId: FIREBASE_CONFIG.projectId,
      error: null,
    };
  } catch (err) {
    const friendly = classifyFirebaseError(err);
    return {
      configured: true,
      connected: false,
      mode: backend.mode,
      projectId: FIREBASE_CONFIG.projectId,
      code: friendly.code,
      error: friendly.message,
    };
  }
}

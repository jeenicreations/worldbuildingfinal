import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { connectDB, isMongoConfigured, isMongoConnected } from './db.js';
import {
  FIREBASE_CONFIG,
  checkFirebaseBackendHealth,
  classifyFirebaseError,
  isFirebaseAdminConfigured,
  readFullStoreFromFirebaseBackend,
  writeFullStoreToFirebaseBackend,
} from './firebaseBackend.js';
import {
  AppMetaModel,
  AttendanceRosterModel,
  DailyAttendanceModel,
  DailyEarningModel,
  DailyIncentiveModel,
  DailyVideoModel,
  EarningsEmployeeModel,
  EditorProfileModel,
  OldEmployeeModel,
  RecentlyDeletedModel,
  SalaryPayoutModel,
  StaffProfileModel,
} from './models/index.js';

const app = express();

const allowedOrigin = (process.env.CORS_ORIGIN || '').trim();
app.use(
  cors({
    origin: allowedOrigin
      ? allowedOrigin.split(',').map((o) => o.trim())
      : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '15mb' }));

// Health endpoint reporting Firebase Firestore + optional MongoDB status
app.get('/api/health', async (_req, res) => {
  const configured = isMongoConfigured();
  let connected = isMongoConnected();
  let error = null;

  if (configured && !connected) {
    try {
      await connectDB();
      connected = isMongoConnected();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
  }

  const fb = await checkFirebaseBackendHealth();
  const activeBackend = fb.connected
    ? fb.mode === 'admin'
      ? 'firebase-admin'
      : 'firebase-sdk'
    : connected
    ? 'mongodb'
    : 'firebase-offline';

  res.json({
    ok: true,
    service: 'worldbuilding-payments-api',
    activeBackend,
    firebaseConfigured: fb.configured,
    firebaseConnected: fb.connected,
    firebaseAdminConfigured: isFirebaseAdminConfigured(),
    firebaseProjectId: fb.projectId,
    firebaseMode: fb.mode,
    firebaseError: fb.error,
    mongoConfigured: configured,
    mongoConnected: connected,
    dbName: fb.connected ? fb.projectId : connected ? mongoose.connection.name : null,
    error: error || fb.error,
    timestamp: new Date().toISOString(),
  });
});

async function readFullStoreFromMongo() {
  const [
    staffProfiles,
    earningsRoster,
    dailyEarningDocs,
    dailyIncentiveDocs,
    editorsRoster,
    dailyVideoDocs,
    attendanceRoster,
    dailyAttendanceDocs,
    salaryPayouts,
    oldEmployees,
    recentlyDeleted,
    meta,
  ] = await Promise.all([
    StaffProfileModel.find({}, { _id: 0 }).sort({ id: 1 }).lean(),
    EarningsEmployeeModel.find({}, { _id: 0 }).lean(),
    DailyEarningModel.find({}, { _id: 0 }).lean(),
    DailyIncentiveModel.find({}, { _id: 0 }).lean(),
    EditorProfileModel.find({}, { _id: 0 }).lean(),
    DailyVideoModel.find({}, { _id: 0 }).lean(),
    AttendanceRosterModel.find({}, { _id: 0 }).sort({ staffId: 1 }).lean(),
    DailyAttendanceModel.find({}, { _id: 0 }).lean(),
    SalaryPayoutModel.find({}, { _id: 0 }).sort({ date: -1, timestamp: -1 }).lean(),
    OldEmployeeModel.find({}, { _id: 0 }).lean(),
    RecentlyDeletedModel.find({}, { _id: 0 }).sort({ deletedAt: -1 }).lean(),
    AppMetaModel.findOne({ key: 'main' }, { _id: 0 }).lean(),
  ]);

  const dailyEarnings = {};
  for (const doc of dailyEarningDocs) {
    if (!dailyEarnings[doc.employeeId]) dailyEarnings[doc.employeeId] = {};
    dailyEarnings[doc.employeeId][doc.isoDate] = doc.amount;
  }

  const dailyIncentives = {};
  for (const doc of dailyIncentiveDocs) {
    if (!dailyIncentives[doc.employeeId]) dailyIncentives[doc.employeeId] = {};
    dailyIncentives[doc.employeeId][doc.isoDate] = doc.amount;
  }

  const dailyVideos = {};
  for (const doc of dailyVideoDocs) {
    if (!dailyVideos[doc.editorId]) dailyVideos[doc.editorId] = {};
    dailyVideos[doc.editorId][doc.isoDate] = doc.count;
  }

  const dailyAttendance = {};
  for (const doc of dailyAttendanceDocs) {
    if (!dailyAttendance[doc.staffId]) dailyAttendance[doc.staffId] = {};
    dailyAttendance[doc.staffId][doc.isoDate] = {
      status: doc.status,
      ...(doc.checkInTime ? { checkInTime: doc.checkInTime } : {}),
      ...(doc.checkInPhoto ? { checkInPhoto: doc.checkInPhoto } : {}),
      ...(doc.checkInTimestamp ? { checkInTimestamp: doc.checkInTimestamp } : {}),
      ...(doc.checkInMethod ? { checkInMethod: doc.checkInMethod } : {}),
      ...(doc.checkOutTime ? { checkOutTime: doc.checkOutTime } : {}),
      ...(doc.checkOutPhoto ? { checkOutPhoto: doc.checkOutPhoto } : {}),
      ...(doc.checkOutTimestamp ? { checkOutTimestamp: doc.checkOutTimestamp } : {}),
      ...(doc.checkOutMethod ? { checkOutMethod: doc.checkOutMethod } : {}),
      ...(doc.checkOutGps ? { checkOutGps: doc.checkOutGps } : {}),
      ...(doc.checkInGps ? { checkInGps: doc.checkInGps } : {}),
      ...(doc.totalDuration ? { totalDuration: doc.totalDuration } : {}),
    };
  }

  const maxStaffId = staffProfiles.reduce((m, s) => (s.id > m ? s.id : m), 0);

  return {
    version: 2,
    staffProfiles,
    earningsRoster,
    dailyEarnings,
    dailyIncentives,
    editorsRoster,
    dailyVideos,
    attendanceRoster,
    dailyAttendance,
    staffLiveRadar: meta?.staffLiveRadar || {},
    salaryPayouts,
    oldEmployees,
    recentlyDeleted,
    idSequenceCounter: Math.max(meta?.idSequenceCounter || 0, maxStaffId),
    settings: {
      googleSheetsUrl: meta?.settings?.googleSheetsUrl || '',
      sheetTitle: meta?.settings?.sheetTitle || 'WORLDBUILDING PAYMENTS - 2026 Earnings',
      lastSyncedAt: meta?.settings?.lastSyncedAt || null,
      autoSyncEnabled: meta?.settings?.autoSyncEnabled ?? true,
      officeLat: meta?.settings?.officeLat ?? null,
      officeLng: meta?.settings?.officeLng ?? null,
      officeRadiusMeters: meta?.settings?.officeRadiusMeters ?? 100,
      officeLocationName: meta?.settings?.officeLocationName || '',
      branch2Lat: meta?.settings?.branch2Lat ?? null,
      branch2Lng: meta?.settings?.branch2Lng ?? null,
      branch2RadiusMeters: meta?.settings?.branch2RadiusMeters ?? 100,
      branch2Name: meta?.settings?.branch2Name || '',
      branch2Address: meta?.settings?.branch2Address || '',
      settingsUpdatedAt: meta?.settings?.settingsUpdatedAt || 0,
    },
  };
}

async function syncKeyedCollection(Model, docs, keyField) {
  const keys = docs.map((d) => d[keyField]);
  if (docs.length > 0) {
    await Model.bulkWrite(
      docs.map((doc) => ({
        replaceOne: {
          filter: { [keyField]: doc[keyField] },
          replacement: doc,
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  await Model.deleteMany(keys.length > 0 ? { [keyField]: { $nin: keys } } : {});
}

async function syncCompoundCollection(Model, docs, keyA, keyB) {
  if (docs.length > 0) {
    await Model.bulkWrite(
      docs.map((doc) => ({
        replaceOne: {
          filter: { [keyA]: doc[keyA], [keyB]: doc[keyB] },
          replacement: doc,
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  const activePairs = new Set(docs.map((d) => `${d[keyA]}::${d[keyB]}`));
  const existing = await Model.find({}, { _id: 1, [keyA]: 1, [keyB]: 1 }).lean();
  const staleIds = existing
    .filter((row) => !activePairs.has(`${row[keyA]}::${row[keyB]}`))
    .map((row) => row._id);
  if (staleIds.length > 0) {
    await Model.deleteMany({ _id: { $in: staleIds } });
  }
}

async function writeFullStoreToMongo(body) {
  const dailyEarningDocs = [];
  for (const [employeeId, dateMap] of Object.entries(body.dailyEarnings || {})) {
    for (const [isoDate, amount] of Object.entries(dateMap || {})) {
      if (Number(amount) > 0) {
        dailyEarningDocs.push({ employeeId, isoDate, amount: Number(amount) });
      }
    }
  }

  const dailyIncentiveDocs = [];
  for (const [employeeId, dateMap] of Object.entries(body.dailyIncentives || {})) {
    for (const [isoDate, amount] of Object.entries(dateMap || {})) {
      if (Number(amount) > 0) {
        dailyIncentiveDocs.push({ employeeId, isoDate, amount: Number(amount) });
      }
    }
  }

  const dailyVideoDocs = [];
  for (const [editorId, dateMap] of Object.entries(body.dailyVideos || {})) {
    for (const [isoDate, count] of Object.entries(dateMap || {})) {
      if (Number(count) > 0) {
        dailyVideoDocs.push({ editorId, isoDate, count: Number(count) });
      }
    }
  }

  const dailyAttendanceDocs = [];
  for (const [staffId, dateMap] of Object.entries(body.dailyAttendance || {})) {
    for (const [isoDate, rec] of Object.entries(dateMap || {})) {
      if (typeof rec === 'string') {
        dailyAttendanceDocs.push({
          staffId: String(staffId),
          isoDate,
          status: rec === 'Absent' ? 'Absent' : 'Present',
        });
      } else if (rec && typeof rec === 'object' && rec.status) {
        dailyAttendanceDocs.push({
          staffId: String(staffId),
          isoDate,
          status: rec.status === 'Absent' ? 'Absent' : 'Present',
          ...(rec.checkInTime ? { checkInTime: rec.checkInTime } : {}),
          ...(rec.checkInPhoto ? { checkInPhoto: rec.checkInPhoto } : {}),
          ...(rec.checkInTimestamp ? { checkInTimestamp: rec.checkInTimestamp } : {}),
          ...(rec.checkInMethod ? { checkInMethod: rec.checkInMethod } : {}),
          ...(rec.checkInGps ? { checkInGps: rec.checkInGps } : {}),
          ...(rec.checkOutTime ? { checkOutTime: rec.checkOutTime } : {}),
          ...(rec.checkOutPhoto ? { checkOutPhoto: rec.checkOutPhoto } : {}),
          ...(rec.checkOutTimestamp ? { checkOutTimestamp: rec.checkOutTimestamp } : {}),
          ...(rec.checkOutMethod ? { checkOutMethod: rec.checkOutMethod } : {}),
          ...(rec.checkOutGps ? { checkOutGps: rec.checkOutGps } : {}),
          ...(rec.totalDuration ? { totalDuration: rec.totalDuration } : {}),
        });
      }
    }
  }

  await Promise.all([
    syncKeyedCollection(StaffProfileModel, body.staffProfiles || [], 'id'),
    syncKeyedCollection(EarningsEmployeeModel, body.earningsRoster || [], 'id'),
    syncCompoundCollection(DailyEarningModel, dailyEarningDocs, 'employeeId', 'isoDate'),
    syncCompoundCollection(DailyIncentiveModel, dailyIncentiveDocs, 'employeeId', 'isoDate'),
    syncKeyedCollection(EditorProfileModel, body.editorsRoster || [], 'id'),
    syncCompoundCollection(DailyVideoModel, dailyVideoDocs, 'editorId', 'isoDate'),
    syncKeyedCollection(AttendanceRosterModel, body.attendanceRoster || [], 'staffId'),
    syncCompoundCollection(DailyAttendanceModel, dailyAttendanceDocs, 'staffId', 'isoDate'),
    syncKeyedCollection(SalaryPayoutModel, body.salaryPayouts || [], 'id'),
    syncKeyedCollection(OldEmployeeModel, body.oldEmployees || [], 'archiveId'),
    syncKeyedCollection(RecentlyDeletedModel, body.recentlyDeleted || [], 'deleteId'),
    AppMetaModel.findOneAndUpdate(
      { key: 'main' },
      {
        key: 'main',
        version: 1,
        idSequenceCounter: Number(body.idSequenceCounter || 0),
        settings: body.settings || {},
        staffLiveRadar: body.staffLiveRadar || {},
        updatedAt: new Date().toISOString(),
      },
      { upsert: true, new: true }
    ),
  ]);
}

async function loadUnifiedBackendStore() {
  // Primary: Firebase Firestore backend (srikanthmentneo)
  try {
    const fb = await readFullStoreFromFirebaseBackend();
    return { ok: true, backend: `firebase-${fb.mode}`, store: fb.store };
  } catch (fbErr) {
    const classified = classifyFirebaseError(fbErr);
    // Fallback to MongoDB if configured
    if (isMongoConfigured()) {
      try {
        await connectDB();
        const store = await readFullStoreFromMongo();
        return { ok: true, backend: 'mongodb', store };
      } catch (mongoErr) {
        return {
          ok: false,
          code: classified.code,
          error: `${classified.message} | MongoDB fallback failed: ${
            mongoErr instanceof Error ? mongoErr.message : String(mongoErr)
          }`,
        };
      }
    }
    return {
      ok: false,
      code: classified.code,
      error: classified.message,
    };
  }
}

// GET full 2026 store (Firebase Firestore backend + optional MongoDB fallback)
app.get('/api/store', async (_req, res) => {
  const result = await loadUnifiedBackendStore();
  if (!result.ok) {
    return res.status(503).json({ ok: false, code: result.code, error: result.error });
  }
  return res.json({
    ok: true,
    backend: result.backend,
    projectId: FIREBASE_CONFIG.projectId,
    store: result.store,
  });
});

// PUT full 2026 store into Firebase Firestore (and MongoDB if configured)
app.put('/api/store', async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || !Array.isArray(body.staffProfiles)) {
    return res.status(400).json({ ok: false, error: 'Invalid store payload.' });
  }

  let firebaseResult = null;
  let firebaseError = null;
  try {
    firebaseResult = await writeFullStoreToFirebaseBackend(body);
  } catch (err) {
    firebaseError = classifyFirebaseError(err);
  }

  let mongoSynced = false;
  let mongoError = null;
  if (isMongoConfigured()) {
    try {
      await connectDB();
      await writeFullStoreToMongo(body);
      mongoSynced = true;
    } catch (err) {
      mongoError = err instanceof Error ? err.message : String(err);
    }
  }

  if (firebaseResult || mongoSynced) {
    return res.json({
      ok: true,
      backend: firebaseResult ? `firebase-${firebaseResult.mode}` : 'mongodb',
      firebaseProjectId: FIREBASE_CONFIG.projectId,
      writesCount: firebaseResult?.writesCount ?? 0,
      mongoSynced,
      syncedAt: new Date().toISOString(),
    });
  }

  return res.status(503).json({
    ok: false,
    code: firebaseError?.code || 'DB_WRITE_FAILED',
    error: firebaseError?.message || mongoError || 'Failed to save store to Firebase or MongoDB.',
  });
});

// Individual REST resource routes backed by unified Firebase / MongoDB store
async function withUnifiedStore(res, selector) {
  const result = await loadUnifiedBackendStore();
  if (!result.ok) {
    return res.status(503).json({ ok: false, code: result.code, error: result.error });
  }
  return res.json({ ok: true, backend: result.backend, ...selector(result.store) });
}

app.get('/api/staff', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ items: s.staffProfiles }))
);

app.get('/api/earnings', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ roster: s.earningsRoster, daily: s.dailyEarnings }))
);

app.get('/api/incentives', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ items: s.dailyIncentives }))
);

app.get('/api/editors', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ roster: s.editorsRoster, daily: s.dailyVideos }))
);

app.get('/api/attendance', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ roster: s.attendanceRoster, daily: s.dailyAttendance }))
);

app.get('/api/payouts', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ items: s.salaryPayouts }))
);

app.get('/api/old-employees', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ items: s.oldEmployees }))
);

app.get('/api/recently-deleted', async (_req, res) =>
  withUnifiedStore(res, (s) => ({ items: s.recentlyDeleted }))
);

export default app;

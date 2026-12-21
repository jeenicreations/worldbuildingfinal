import type {
  AppDataStore,
  AttendanceRecord,
  AttendanceStatus,
  EditorDailyVideoDetail,
  OwnerLiveAttendanceRecord,
  OwnerProfile,
  RecentlyDeletedItem,
  StaffLiveRadarStatus,
} from '../types';
import { migrateStaffIdsSequentially } from './idMigration';

export function normalizeDailyAttendanceMap(
  raw: unknown
): Record<string, Record<string, AttendanceRecord>> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, Record<string, AttendanceRecord>> = {};
  for (const [staffId, dateMap] of Object.entries(raw as Record<string, unknown>)) {
    if (!dateMap || typeof dateMap !== 'object') continue;
    const cleanDates: Record<string, AttendanceRecord> = {};
    for (const [isoDate, val] of Object.entries(dateMap as Record<string, unknown>)) {
      if (typeof val === 'string') {
        const mapped: AttendanceStatus = val === 'Absent' ? 'Absent' : 'Present';
        cleanDates[isoDate] = { status: mapped, updatedAt: 1 };
      } else if (val && typeof val === 'object' && 'status' in val) {
        const rec = val as Omit<AttendanceRecord, 'status'> & { status: string };
        const hasProof = Boolean(
          rec.checkInPhoto ||
            rec.checkOutPhoto ||
            rec.checkInMethod === 'Owner Direct' ||
            rec.checkOutMethod === 'Owner Direct' ||
            rec.checkInTime ||
            rec.checkOutTime
        );
        const rawStatus = String(rec.status);
        const mappedStatus: AttendanceStatus =
          (rawStatus === 'Present' || rawStatus === 'Half Day') && hasProof
            ? 'Present'
            : 'Absent';
        cleanDates[isoDate] = {
          ...rec,
          status: mappedStatus,
          updatedAt:
            typeof rec.updatedAt === 'number'
              ? rec.updatedAt
              : rec.checkOutTimestamp
              ? Date.parse(rec.checkOutTimestamp) || 1
              : rec.checkInTimestamp
              ? Date.parse(rec.checkInTimestamp) || 1
              : 1,
        };
      }
    }
    result[staffId] = cleanDates;
  }
  return result;
}

function getItemTs(item: { updatedAt?: number; createdAt?: string; addedAt?: string; timestamp?: string; deletedAt?: string }): number {
  if (typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)) {
    return item.updatedAt;
  }
  const iso = item.createdAt || item.addedAt || item.timestamp || item.deletedAt;
  if (iso) {
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 1;
}

function mergeKeyedEntities<
  T extends { updatedAt?: number; createdAt?: string; addedAt?: string; timestamp?: string }
>(
  localList: T[],
  remoteList: T[],
  getId: (item: T) => string,
  tombstonePrefix: string,
  tombstones: Record<string, number>
): T[] {
  const map = new Map<string, T>();

  const consider = (item: T) => {
    const id = getId(item);
    const tKey = `${tombstonePrefix}:${id}`;
    const tombTs = tombstones[tKey] || 0;
    const itemTs = getItemTs(item);

    if (tombTs >= itemTs) {
      map.delete(id);
      return;
    }

    const existing = map.get(id);
    if (!existing || itemTs > getItemTs(existing)) {
      map.set(id, { ...item, updatedAt: itemTs });
    }
  };

  for (const item of localList) consider(item);
  for (const item of remoteList) consider(item);

  return Array.from(map.values());
}

function mergeNumericDateGrid(
  localGrid: Record<string, Record<string, number>>,
  localTsGrid: Record<string, Record<string, number>>,
  remoteGrid: Record<string, Record<string, number>>,
  remoteTsGrid: Record<string, Record<string, number>>,
  tombstonePrefix: string,
  tombstones: Record<string, number>
): {
  values: Record<string, Record<string, number>>;
  timestamps: Record<string, Record<string, number>>;
} {
  const values: Record<string, Record<string, number>> = {};
  const timestamps: Record<string, Record<string, number>> = {};

  const allEntityIds = new Set([...Object.keys(localGrid), ...Object.keys(remoteGrid)]);

  for (const empId of allEntityIds) {
    const lMap = localGrid[empId] || {};
    const lTs = localTsGrid[empId] || {};
    const rMap = remoteGrid[empId] || {};
    const rTs = remoteTsGrid[empId] || {};
    const allDates = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);

    for (const isoDate of allDates) {
      const hasL = Object.prototype.hasOwnProperty.call(lMap, isoDate) && lMap[isoDate] > 0;
      const hasR = Object.prototype.hasOwnProperty.call(rMap, isoDate) && rMap[isoDate] > 0;
      const tLocal = hasL ? lTs[isoDate] || 1 : 0;
      const tRemote = hasR ? rTs[isoDate] || 1 : 0;
      const tTomb = tombstones[`${tombstonePrefix}:${empId}:${isoDate}`] || 0;

      const bestTs = Math.max(tLocal, tRemote);
      if (bestTs === 0 || tTomb >= bestTs) {
        continue;
      }

      const chosenVal = tRemote > tLocal ? rMap[isoDate] : lMap[isoDate];
      if (!values[empId]) values[empId] = {};
      if (!timestamps[empId]) timestamps[empId] = {};
      values[empId][isoDate] = chosenVal;
      timestamps[empId][isoDate] = bestTs;
    }
  }

  return { values, timestamps };
}

function mergeAttendanceGrid(
  localGrid: Record<string, Record<string, AttendanceRecord>>,
  remoteGrid: Record<string, Record<string, AttendanceRecord>>,
  tombstones: Record<string, number>
): Record<string, Record<string, AttendanceRecord>> {
  const merged: Record<string, Record<string, AttendanceRecord>> = {};
  const allStaffIds = new Set([...Object.keys(localGrid), ...Object.keys(remoteGrid)]);

  for (const staffId of allStaffIds) {
    const lMap = localGrid[staffId] || {};
    const rMap = remoteGrid[staffId] || {};
    const allDates = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);

    for (const isoDate of allDates) {
      const lRec = lMap[isoDate];
      const rRec = rMap[isoDate];
      const tLocal = lRec ? lRec.updatedAt || 1 : 0;
      const tRemote = rRec ? rRec.updatedAt || 1 : 0;
      const tTomb = tombstones[`attendance:${staffId}:${isoDate}`] || 0;

      const bestTs = Math.max(tLocal, tRemote);
      if (bestTs === 0 || tTomb >= bestTs) {
        continue;
      }

      const chosen = tRemote > tLocal ? rRec : lRec;
      if (chosen) {
        if (!merged[staffId]) merged[staffId] = {};
        merged[staffId][isoDate] = { ...chosen, updatedAt: bestTs };
      }
    }
  }

  return merged;
}

function mergeVideoDetailsGrid(
  localGrid: Record<string, Record<string, EditorDailyVideoDetail>>,
  remoteGrid: Record<string, Record<string, EditorDailyVideoDetail>>,
  tombstones: Record<string, number>
): Record<string, Record<string, EditorDailyVideoDetail>> {
  const merged: Record<string, Record<string, EditorDailyVideoDetail>> = {};
  const allEditors = new Set([...Object.keys(localGrid), ...Object.keys(remoteGrid)]);

  for (const editorId of allEditors) {
    const lMap = localGrid[editorId] || {};
    const rMap = remoteGrid[editorId] || {};
    const allDates = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);

    for (const isoDate of allDates) {
      const lRec = lMap[isoDate];
      const rRec = rMap[isoDate];
      const tLocal = lRec ? lRec.updatedAt || 1 : 0;
      const tRemote = rRec ? rRec.updatedAt || 1 : 0;
      const tTomb = tombstones[`video:${editorId}:${isoDate}`] || 0;

      const bestTs = Math.max(tLocal, tRemote);
      if (bestTs === 0 || tTomb >= bestTs) continue;

      const chosen = tRemote > tLocal ? rRec : lRec;
      if (chosen) {
        if (!merged[editorId]) merged[editorId] = {};
        merged[editorId][isoDate] = { ...chosen, updatedAt: bestTs };
      }
    }
  }
  return merged;
}

function mergeRecentlyDeleted(
  localList: RecentlyDeletedItem[],
  remoteList: RecentlyDeletedItem[],
  tombstones: Record<string, number>
): RecentlyDeletedItem[] {
  const map = new Map<string, RecentlyDeletedItem>();
  for (const item of [...localList, ...remoteList]) {
    const itemTs = getItemTs(item);
    const purgedTs = tombstones[`trash:${item.deleteId}`] || 0;
    if (purgedTs >= itemTs) {
      map.delete(item.deleteId);
      continue;
    }
    const existing = map.get(item.deleteId);
    if (!existing || itemTs > getItemTs(existing)) {
      map.set(item.deleteId, { ...item, updatedAt: itemTs });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/**
 * Granular record-level merge between local and remote cloud state.
 * Newest per-record `updatedAt` epoch timestamp always wins, preventing
 * concurrent Mobile <-> Laptop edits from overwriting each other.
 */
export function mergeStoresByUpdatedAt(
  local: AppDataStore,
  rawRemote: Partial<AppDataStore>
): AppDataStore {
  const remote: Partial<AppDataStore> =
    rawRemote.staffProfiles &&
    rawRemote.staffProfiles.length > 0 &&
    !rawRemote.tombstones?.__id_renumber_ceo1_mgr2_v2
      ? migrateStaffIdsSequentially({
          ...local,
          ...rawRemote,
          staffProfiles: rawRemote.staffProfiles,
          earningsRoster: rawRemote.earningsRoster || [],
          editorsRoster: rawRemote.editorsRoster || [],
          attendanceRoster: rawRemote.attendanceRoster || [],
          dailyAttendance: normalizeDailyAttendanceMap(rawRemote.dailyAttendance),
          dailyVideos: rawRemote.dailyVideos || {},
          dailyVideosUpdatedAt: rawRemote.dailyVideosUpdatedAt || {},
          dailyVideoDetails: rawRemote.dailyVideoDetails || {},
          staffLiveRadar: rawRemote.staffLiveRadar || {},
          submittedLeads: rawRemote.submittedLeads || [],
          staffMessages: rawRemote.staffMessages || [],
          oldEmployees: rawRemote.oldEmployees || [],
          tombstones: rawRemote.tombstones || {},
        })
      : rawRemote;

  const tombstones: Record<string, number> = { ...(local.tombstones || {}) };
  for (const [k, v] of Object.entries(remote.tombstones || {})) {
    if (typeof v === 'number' && v > (tombstones[k] || 0)) {
      tombstones[k] = v;
    }
  }

  const staffProfiles = mergeKeyedEntities(
    local.staffProfiles,
    Array.isArray(remote.staffProfiles) ? remote.staffProfiles : [],
    (s) => String(s.id),
    'staff',
    tombstones
  ).sort((a, b) => a.id - b.id);

  const earningsRoster = mergeKeyedEntities(
    local.earningsRoster,
    Array.isArray(remote.earningsRoster) ? remote.earningsRoster : [],
    (e) => e.id,
    'emp',
    tombstones
  );

  const attendanceRoster = mergeKeyedEntities(
    local.attendanceRoster,
    Array.isArray(remote.attendanceRoster) ? remote.attendanceRoster : [],
    (a) => String(a.staffId),
    'attRoster',
    tombstones
  ).sort((a, b) => a.staffId - b.staffId);

  const salaryPayouts = mergeKeyedEntities(
    local.salaryPayouts,
    Array.isArray(remote.salaryPayouts) ? remote.salaryPayouts : [],
    (p) => p.id,
    'payout',
    tombstones
  ).sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp));

  const oldEmployees = mergeKeyedEntities(
    local.oldEmployees,
    Array.isArray(remote.oldEmployees) ? remote.oldEmployees : [],
    (o) => o.archiveId,
    'old',
    tombstones
  );

  const earningsMerged = mergeNumericDateGrid(
    local.dailyEarnings,
    local.dailyEarningsUpdatedAt || {},
    remote.dailyEarnings && typeof remote.dailyEarnings === 'object' ? remote.dailyEarnings : {},
    remote.dailyEarningsUpdatedAt || {},
    'earning',
    tombstones
  );

  const incentivesMerged = mergeNumericDateGrid(
    local.dailyIncentives,
    local.dailyIncentivesUpdatedAt || {},
    remote.dailyIncentives && typeof remote.dailyIncentives === 'object' ? remote.dailyIncentives : {},
    remote.dailyIncentivesUpdatedAt || {},
    'incentive',
    tombstones
  );

  const editorsRoster = mergeKeyedEntities(
    local.editorsRoster || [],
    Array.isArray(remote.editorsRoster) ? remote.editorsRoster : [],
    (ed) => ed.id,
    'editor',
    tombstones
  );

  const staffLiveRadar: Record<string, StaffLiveRadarStatus> = {
    ...(local.staffLiveRadar || {}),
  };
  for (const [k, rStatus] of Object.entries(remote.staffLiveRadar || {})) {
    if (!rStatus || typeof rStatus !== 'object') continue;
    const prev = staffLiveRadar[k];
    if (!prev || (rStatus.updatedAt || 0) > (prev.updatedAt || 0)) {
      staffLiveRadar[k] = rStatus;
    }
  }

  const localSettingsTs = local.settings.settingsUpdatedAt || 0;
  const remoteSettingsTs = remote.settings?.settingsUpdatedAt || 0;
  const useRemoteGeofence =
    remote.settings &&
    (remoteSettingsTs > localSettingsTs ||
      (local.settings.officeLat == null && remote.settings.officeLat != null));

  const videosMerged = mergeNumericDateGrid(
    local.dailyVideos || {},
    local.dailyVideosUpdatedAt || {},
    remote.dailyVideos && typeof remote.dailyVideos === 'object' ? remote.dailyVideos : {},
    remote.dailyVideosUpdatedAt || {},
    'video',
    tombstones
  );

  const videoDetailsMerged = mergeVideoDetailsGrid(
    local.dailyVideoDetails || {},
    remote.dailyVideoDetails && typeof remote.dailyVideoDetails === 'object'
      ? remote.dailyVideoDetails
      : {},
    tombstones
  );

  const dailyAttendance = mergeAttendanceGrid(
    local.dailyAttendance,
    normalizeDailyAttendanceMap(remote.dailyAttendance),
    tombstones
  );

  const recentlyDeleted = mergeRecentlyDeleted(
    local.recentlyDeleted,
    Array.isArray(remote.recentlyDeleted) ? remote.recentlyDeleted : [],
    tombstones
  );

  const submittedLeads = mergeKeyedEntities(
    local.submittedLeads || [],
    Array.isArray(remote.submittedLeads) ? remote.submittedLeads : [],
    (l) => l.id,
    'lead',
    tombstones
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const staffMessages = mergeKeyedEntities(
    local.staffMessages || [],
    Array.isArray(remote.staffMessages) ? remote.staffMessages : [],
    (m) => m.id,
    'msg',
    tombstones
  ).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const localOwnerTs = local.ownerProfile?.updatedAt || 0;
  const remoteOwnerTs = remote.ownerProfile?.updatedAt || 0;
  const ownerProfile: OwnerProfile =
    remote.ownerProfile &&
    (remoteOwnerTs > localOwnerTs ||
      (!local.ownerProfile?.photo &&
        !local.ownerProfile?.phone &&
        Boolean(remote.ownerProfile.photo || remote.ownerProfile.phone)))
      ? {
          photo: remote.ownerProfile.photo ?? local.ownerProfile?.photo ?? '',
          phone: remote.ownerProfile.phone ?? local.ownerProfile?.phone ?? '',
          updatedAt: Math.max(localOwnerTs, remoteOwnerTs),
        }
      : local.ownerProfile || { photo: '', phone: '', updatedAt: 0 };

  const ownerAttendance: Record<string, OwnerLiveAttendanceRecord> = {
    ...(local.ownerAttendance || {}),
  };
  for (const [dt, rRec] of Object.entries(remote.ownerAttendance || {})) {
    if (!rRec || typeof rRec !== 'object') continue;
    const lRec = ownerAttendance[dt];
    if (!lRec || (rRec.updatedAt || 0) > (lRec.updatedAt || 0)) {
      ownerAttendance[dt] = rRec;
    }
  }

  const maxStaffId = staffProfiles.reduce((max, s) => (s.id > max ? s.id : max), 0);

  return migrateStaffIdsSequentially({
    version: 2,
    staffProfiles,
    earningsRoster,
    dailyEarnings: earningsMerged.values,
    dailyEarningsUpdatedAt: earningsMerged.timestamps,
    dailyIncentives: incentivesMerged.values,
    dailyIncentivesUpdatedAt: incentivesMerged.timestamps,
    editorsRoster,
    dailyVideos: videosMerged.values,
    dailyVideosUpdatedAt: videosMerged.timestamps,
    dailyVideoDetails: videoDetailsMerged,
    attendanceRoster,
    dailyAttendance,
    staffLiveRadar,
    salaryPayouts,
    oldEmployees,
    recentlyDeleted,
    ownerProfile,
    ownerAttendance,
    submittedLeads,
    staffMessages,
    tombstones,
    idSequenceCounter: Math.max(
      local.idSequenceCounter || 0,
      typeof remote.idSequenceCounter === 'number' ? remote.idSequenceCounter : 0,
      maxStaffId
    ),
    settings: {
      ...local.settings,
      ...(useRemoteGeofence
        ? {
            officeLat: remote.settings!.officeLat ?? local.settings.officeLat,
            officeLng: remote.settings!.officeLng ?? local.settings.officeLng,
            officeRadiusMeters:
              remote.settings!.officeRadiusMeters ?? local.settings.officeRadiusMeters,
            officeLocationName:
              remote.settings!.officeLocationName ?? local.settings.officeLocationName,
            branch2Lat: remote.settings!.branch2Lat ?? local.settings.branch2Lat,
            branch2Lng: remote.settings!.branch2Lng ?? local.settings.branch2Lng,
            branch2RadiusMeters:
              remote.settings!.branch2RadiusMeters ?? local.settings.branch2RadiusMeters,
            branch2Name: remote.settings!.branch2Name ?? local.settings.branch2Name,
            branch2Address: remote.settings!.branch2Address ?? local.settings.branch2Address,
            settingsUpdatedAt: remoteSettingsTs,
          }
        : {}),
      lastSyncedAt: new Date().toISOString(),
    },
  });
}

import {
  AppDataStore,
  AttendanceRecord,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';

const ID_RENUMBER_MARKER = '__id_renumber_ceo1_mgr2_v2';

export interface ReindexStaffOptions {
  force?: boolean;
}

/**
 * Deterministically eliminates ALL duplicate Staff IDs and assigns strict sequential IDs:
 * - Preserves CEO as ID #1 and Manager as ID #2
 * - Re-numbers all remaining active staff uniquely: #3, #4, #5, #6...
 * - Updates idSequenceCounter so newly added staff always receive maxExistingId + 1
 * - Re-links & preserves earningsRoster, editorsRoster, dailyVideos, dailyAttendance,
 *   staffLiveRadar, submittedLeads, staffMessages, and oldEmployees without losing data.
 */
export function migrateStaffIdsSequentially(
  store: AppDataStore,
  options: ReindexStaffOptions = {}
): AppDataStore {
  if (!store || !Array.isArray(store.staffProfiles) || store.staffProfiles.length === 0) {
    return store;
  }

  const force = Boolean(options.force);

  const activeSorted = store.staffProfiles
    .filter((s) => s.status === 'active')
    .sort((a, b) => {
      if (a.id !== b.id) return a.id - b.id;
      const ct = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (ct !== 0) return ct;
      return a.fullName.localeCompare(b.fullName);
    });

  if (activeSorted.length === 0) return store;

  const activeIdList = activeSorted.map((s) => s.id);
  const activeIdSet = new Set(activeIdList);
  const hasDuplicateActiveIds = activeIdSet.size !== activeIdList.length;

  const resignedStaff = store.staffProfiles.filter((s) => s.status !== 'active');
  const resignedIds = resignedStaff.map((s) => s.id);
  const hasResignedCollision =
    new Set(resignedIds).size !== resignedIds.length ||
    resignedStaff.some((s) => activeIdSet.has(s.id));

  const firstIsCeo =
    activeSorted[0]?.id === 1 && /\bceo\b/i.test(activeSorted[0]?.jobRole || '');
  const secondIsMgrOrOnlyOne =
    activeSorted.length < 2 ||
    (activeSorted[1]?.id === 2 && /\bmanager\b/i.test(activeSorted[1]?.jobRole || ''));
  const strictlySequential =
    !hasDuplicateActiveIds && activeSorted.every((s, idx) => s.id === idx + 1);
  const hasOldFiveOrSeventeen = activeSorted.some((s) => s.id === 5 || s.id === 17);
  const maxExistingAll = store.staffProfiles.reduce((max, s) => (s.id > max ? s.id : max), 0);
  const counterOk = (store.idSequenceCounter || 0) >= maxExistingAll;
  const alreadyMarked = Boolean(store.tombstones?.[ID_RENUMBER_MARKER]);

  if (
    !force &&
    alreadyMarked &&
    strictlySequential &&
    !hasResignedCollision &&
    firstIsCeo &&
    secondIsMgrOrOnlyOne &&
    counterOk &&
    !(hasOldFiveOrSeventeen && !firstIsCeo)
  ) {
    return store;
  }

  // If already completely deduplicated & sequential 1..N with CEO #1 & Manager #2, stamp marker & counter
  if (
    !force &&
    strictlySequential &&
    !hasResignedCollision &&
    firstIsCeo &&
    secondIsMgrOrOnlyOne
  ) {
    if (counterOk && alreadyMarked) return store;
    return {
      ...store,
      idSequenceCounter: Math.max(store.idSequenceCounter || 0, maxExistingAll),
      tombstones: {
        ...(store.tombstones || {}),
        [ID_RENUMBER_MARKER]: Date.now(),
      },
    };
  }

  // Identify CEO (#1 CEO or legacy #5) and Manager (#2 Manager or legacy #17)
  const ceoCandidate =
    activeSorted.find((s) => s.id === 1 && /\bceo\b/i.test(s.jobRole || '')) ||
    activeSorted.find((s) => /\bceo\b/i.test(s.jobRole || '')) ||
    activeSorted.find((s) => s.id === 5) ||
    null;

  const managerCandidate =
    activeSorted.find(
      (s) => s !== ceoCandidate && s.id === 2 && /\bmanager\b/i.test(s.jobRole || '')
    ) ||
    activeSorted.find((s) => s !== ceoCandidate && /\bmanager\b/i.test(s.jobRole || '')) ||
    activeSorted.find((s) => s !== ceoCandidate && s.id === 17) ||
    null;

  // Map by exact StaffProfile object reference so colliding duplicate IDs NEVER skip a person
  const profileToNewId = new Map<StaffProfile, number>();
  const profilesByOldId = new Map<number, StaffProfile[]>();
  for (const s of store.staffProfiles) {
    const bucket = profilesByOldId.get(s.id) || [];
    bucket.push(s);
    profilesByOldId.set(s.id, bucket);
  }

  if (ceoCandidate) {
    profileToNewId.set(ceoCandidate, 1);
  }
  if (managerCandidate) {
    profileToNewId.set(managerCandidate, 2);
  }

  let nextSlot = ceoCandidate ? (managerCandidate ? 3 : 2) : managerCandidate ? 1 : 1;
  const assignedActiveIds = new Set<number>(profileToNewId.values());

  // Deterministically order remaining active staff (existing order -> createdAt -> fullName)
  const remainingActive = activeSorted
    .filter((s) => s !== ceoCandidate && s !== managerCandidate)
    .sort((a, b) => {
      if (a.id !== b.id) return a.id - b.id;
      const ct = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (ct !== 0) return ct;
      return a.fullName.localeCompare(b.fullName);
    });

  for (const s of remainingActive) {
    while (assignedActiveIds.has(nextSlot) || (nextSlot === 1 && ceoCandidate) || (nextSlot === 2 && managerCandidate)) {
      nextSlot++;
    }
    profileToNewId.set(s, nextSlot);
    assignedActiveIds.add(nextSlot);
    nextSlot++;
  }

  const now = Date.now();
  let archiveSafeId = Math.max(nextSlot, ...Array.from(assignedActiveIds), 0) + 1;
  const usedArchiveIds = new Set<number>(assignedActiveIds);

  for (const s of resignedStaff.sort((a, b) => a.id - b.id)) {
    if (!usedArchiveIds.has(s.id) && s.id > 0) {
      profileToNewId.set(s, s.id);
      usedArchiveIds.add(s.id);
      if (s.id >= archiveSafeId) archiveSafeId = s.id + 1;
    } else {
      while (usedArchiveIds.has(archiveSafeId)) archiveSafeId++;
      profileToNewId.set(s, archiveSafeId);
      usedArchiveIds.add(archiveSafeId);
      archiveSafeId++;
    }
  }

  const oldToFirstNewId = new Map<number, number>();
  for (const s of activeSorted) {
    const mapped = profileToNewId.get(s);
    if (mapped !== undefined && !oldToFirstNewId.has(s.id)) {
      oldToFirstNewId.set(s.id, mapped);
    }
  }
  for (const s of resignedStaff) {
    const mapped = profileToNewId.get(s);
    if (mapped !== undefined && !oldToFirstNewId.has(s.id)) {
      oldToFirstNewId.set(s.id, mapped);
    }
  }

  const nextStaffProfiles: StaffProfile[] = store.staffProfiles
    .map((s) => {
      const mappedId = profileToNewId.get(s) ?? s.id;
      let nextRole = s.jobRole;
      if (s.status === 'active') {
        if (mappedId === 1 && ceoCandidate && s === ceoCandidate) {
          nextRole = 'CEO';
        } else if (mappedId === 2 && managerCandidate && s === managerCandidate) {
          nextRole = 'Manager';
        }
      }
      if (mappedId === s.id && nextRole === s.jobRole && !force) {
        return s;
      }
      return {
        ...s,
        id: mappedId,
        jobRole: nextRole,
        updatedAt: now,
      };
    })
    .sort((a, b) => a.id - b.id);

  // Resolve exact target Staff ID using name/nickname match when duplicates existed on oldId
  const resolveNewStaffId = (
    oldId: number | null,
    fullName?: string,
    nickname?: string
  ): number | null => {
    if (oldId === null) return null;
    const candidates = profilesByOldId.get(oldId) || [];
    if (candidates.length === 1) {
      return profileToNewId.get(candidates[0]) ?? oldId;
    }
    if (candidates.length > 1) {
      const normFull = (fullName || '').trim().toLowerCase();
      const normNick = (nickname || '').trim().toLowerCase();
      const matched =
        (normFull &&
          candidates.find((c) => c.fullName.trim().toLowerCase() === normFull)) ||
        (normNick &&
          candidates.find(
            (c) =>
              c.nickname.trim().toLowerCase() === normNick ||
              c.fullName.trim().toLowerCase() === normNick
          )) ||
        candidates[0];
      return profileToNewId.get(matched) ?? oldId;
    }
    return oldToFirstNewId.get(oldId) ?? oldId;
  };

  // Remap editorsRoster & ed_staff_<id> video keys cleanly
  const editorIdRemap = new Map<string, string>();
  const nextEditorsRoster = (store.editorsRoster || []).map((ed) => {
    const newSid = resolveNewStaffId(ed.staffId, ed.fullName, ed.nickname);
    if (ed.staffId !== null && newSid !== null && ed.id === `ed_staff_${ed.staffId}`) {
      const nextEdId = `ed_staff_${newSid}`;
      editorIdRemap.set(ed.id, nextEdId);
      return { ...ed, id: nextEdId, staffId: newSid, updatedAt: now };
    }
    return newSid === ed.staffId ? ed : { ...ed, staffId: newSid, updatedAt: now };
  });

  for (const [oldId, newId] of oldToFirstNewId.entries()) {
    if (!editorIdRemap.has(`ed_staff_${oldId}`)) {
      editorIdRemap.set(`ed_staff_${oldId}`, `ed_staff_${newId}`);
    }
  }

  const remapVideoRecord = <T,>(rec: Record<string, Record<string, T>> | undefined) => {
    const out: Record<string, Record<string, T>> = {};
    for (const [edId, val] of Object.entries(rec || {})) {
      const mappedKey = editorIdRemap.get(edId) || edId;
      out[mappedKey] = { ...(out[mappedKey] || {}), ...val };
    }
    return out;
  };

  const nextEarningsRoster = store.earningsRoster.map((e) => {
    const newSid = resolveNewStaffId(e.staffId, e.fullName, e.nickname);
    return newSid === e.staffId ? e : { ...e, staffId: newSid, updatedAt: now };
  });

  // Deduplicate attendanceRoster cleanly against the new unique IDs
  const attRosterMap = new Map<number, (typeof store.attendanceRoster)[number]>();
  for (const a of store.attendanceRoster) {
    const mappedSid = oldToFirstNewId.get(a.staffId) ?? a.staffId;
    attRosterMap.set(mappedSid, { ...a, staffId: mappedSid, updatedAt: now });
  }
  // Ensure every active staff profile has an entry in attendanceRoster
  for (const sp of nextStaffProfiles) {
    if (sp.status === 'active' && !attRosterMap.has(sp.id)) {
      attRosterMap.set(sp.id, {
        staffId: sp.id,
        status: 'active',
        addedAt: sp.createdAt || new Date(now).toISOString(),
        updatedAt: now,
      });
    }
  }

  // Remap dailyAttendance
  const nextDailyAttendance: Record<string, Record<string, AttendanceRecord>> = {};
  for (const [sidKey, dateMap] of Object.entries(store.dailyAttendance || {})) {
    const oldNum = parseInt(sidKey, 10);
    const newNum = Number.isFinite(oldNum) ? oldToFirstNewId.get(oldNum) ?? oldNum : sidKey;
    const newKey = String(newNum);
    nextDailyAttendance[newKey] = {
      ...(nextDailyAttendance[newKey] || {}),
      ...dateMap,
    };
  }

  // Remap staffLiveRadar
  const nextLiveRadar: Record<string, StaffLiveRadarStatus> = {};
  for (const [sidKey, rad] of Object.entries(store.staffLiveRadar || {})) {
    const oldNum = parseInt(sidKey, 10);
    const newNum = Number.isFinite(oldNum) ? oldToFirstNewId.get(oldNum) ?? oldNum : oldNum;
    nextLiveRadar[String(newNum)] = { ...rad, staffId: Number(newNum) };
  }

  const nextSubmittedLeads = (store.submittedLeads || []).map((l) => ({
    ...l,
    editorStaffId: resolveNewStaffId(l.editorStaffId, l.editorName, l.editorName),
    editorId: editorIdRemap.get(l.editorId) || l.editorId,
  }));

  const nextStaffMessages = (store.staffMessages || []).map((m) => ({
    ...m,
    staffId: oldToFirstNewId.get(m.staffId) ?? m.staffId,
  }));

  const nextOldEmployees = (store.oldEmployees || []).map((o) => ({
    ...o,
    staffId: resolveNewStaffId(o.staffId, o.fullName, o.nickname),
  }));

  const maxNewId = nextStaffProfiles.reduce((max, s) => (s.id > max ? s.id : max), 0);

  return {
    ...store,
    staffProfiles: nextStaffProfiles,
    earningsRoster: nextEarningsRoster,
    editorsRoster: nextEditorsRoster,
    dailyVideos: remapVideoRecord(store.dailyVideos),
    dailyVideosUpdatedAt: remapVideoRecord(store.dailyVideosUpdatedAt),
    dailyVideoDetails: remapVideoRecord(store.dailyVideoDetails),
    attendanceRoster: Array.from(attRosterMap.values()).sort((a, b) => a.staffId - b.staffId),
    dailyAttendance: nextDailyAttendance,
    staffLiveRadar: nextLiveRadar,
    submittedLeads: nextSubmittedLeads,
    staffMessages: nextStaffMessages,
    oldEmployees: nextOldEmployees,
    idSequenceCounter: maxNewId,
    tombstones: {
      ...(store.tombstones || {}),
      [ID_RENUMBER_MARKER]: now,
    },
  };
}

import {
  AppDataStore,
  AttendanceRecord,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';

const ID_RENUMBER_MARKER = '__id_renumber_ceo1_mgr2_v1';

/**
 * Deterministically re-numbers Staff IDs sequentially starting from #1:
 * - Old ID #5  -> ID #1 (CEO)
 * - Old ID #17 -> ID #2 (Manager)
 * - Remaining active staff -> ID #3, #4, #5...
 * Updates every linked roster, attendance map, video log, radar entry, lead, and chat message.
 * Idempotent: skips once already sequentially aligned (#1 CEO, #2 Manager, #3..N) or marked done.
 */
export function migrateStaffIdsSequentially(store: AppDataStore): AppDataStore {
  if (!store || !Array.isArray(store.staffProfiles) || store.staffProfiles.length === 0) {
    return store;
  }

  const activeSorted = store.staffProfiles
    .filter((s) => s.status === 'active')
    .sort((a, b) => a.id - b.id);

  if (activeSorted.length === 0) return store;

  const firstIsCeo = activeSorted[0]?.id === 1 && /\bceo\b/i.test(activeSorted[0]?.jobRole || '');
  const secondIsMgrOrOnlyOne =
    activeSorted.length < 2 ||
    (activeSorted[1]?.id === 2 && /\bmanager\b/i.test(activeSorted[1]?.jobRole || ''));
  const strictlySequential = activeSorted.every((s, idx) => s.id === idx + 1);
  const alreadyMarked = Boolean(store.tombstones?.[ID_RENUMBER_MARKER]);
  const hasOldFiveOrSeventeen = activeSorted.some((s) => s.id === 5 || s.id === 17);

  if (
    alreadyMarked &&
    strictlySequential &&
    firstIsCeo &&
    secondIsMgrOrOnlyOne &&
    !(hasOldFiveOrSeventeen && !firstIsCeo)
  ) {
    return store;
  }

  // If already sequential 1..N and roles match (and #5/#17 weren't unmigrated), just stamp marker
  if (strictlySequential && firstIsCeo && secondIsMgrOrOnlyOne) {
    return {
      ...store,
      idSequenceCounter: Math.max(store.idSequenceCounter || 0, activeSorted.length),
      tombstones: {
        ...(store.tombstones || {}),
        [ID_RENUMBER_MARKER]: Date.now(),
      },
    };
  }

  // Identify CEO (#5 legacy or already #1 CEO) and Manager (#17 legacy or already #2 Manager)
  const ceoCandidate =
    activeSorted.find((s) => s.id === 5) ||
    activeSorted.find((s) => s.id === 1 && /\bceo\b/i.test(s.jobRole || '')) ||
    null;

  const managerCandidate =
    activeSorted.find((s) => s.id === 17 && s !== ceoCandidate) ||
    activeSorted.find(
      (s) => s.id === 2 && /\bmanager\b/i.test(s.jobRole || '') && s !== ceoCandidate
    ) ||
    null;

  const oldToNew = new Map<number, number>();
  let nextSlot = 3;

  if (ceoCandidate) {
    oldToNew.set(ceoCandidate.id, 1);
  }
  if (managerCandidate) {
    oldToNew.set(managerCandidate.id, 2);
  }

  // If no explicit legacy #5/#17 existed, keep sequential starting cleanly from 1 (or 2/3)
  let seqCursor = ceoCandidate ? (managerCandidate ? 3 : 2) : 1;
  if (ceoCandidate && managerCandidate) {
    nextSlot = 3;
  } else {
    nextSlot = seqCursor;
  }

  for (const s of activeSorted) {
    if (oldToNew.has(s.id)) continue;
    while (nextSlot === 1 && ceoCandidate) nextSlot++;
    while (nextSlot === 2 && managerCandidate) nextSlot++;
    oldToNew.set(s.id, nextSlot);
    nextSlot++;
  }

  // Also ensure any inactive/resigned staff IDs don't collide with new active IDs 1..N
  const assignedNewActiveIds = new Set<number>(oldToNew.values());
  const now = Date.now();
  let archiveSafeId = Math.max(nextSlot, ...Array.from(assignedNewActiveIds)) + 1;

  const nextStaffProfiles: StaffProfile[] = store.staffProfiles
    .map((s) => {
      if (s.status === 'active') {
        const mappedId = oldToNew.get(s.id) ?? s.id;
        let nextRole = s.jobRole;
        if (mappedId === 1 && ceoCandidate && s.id === ceoCandidate.id) {
          nextRole = 'CEO';
        } else if (mappedId === 2 && managerCandidate && s.id === managerCandidate.id) {
          nextRole = 'Manager';
        }
        return {
          ...s,
          id: mappedId,
          jobRole: nextRole,
          updatedAt: now,
        };
      }
      // Resigned profile: avoid colliding with new 1..N slots
      if (assignedNewActiveIds.has(s.id)) {
        const newArchId = archiveSafeId++;
        oldToNew.set(s.id, newArchId);
        return { ...s, id: newArchId, updatedAt: now };
      }
      return s;
    })
    .sort((a, b) => a.id - b.id);

  const remapStaffId = (id: number | null): number | null => {
    if (id === null) return null;
    return oldToNew.get(id) ?? id;
  };

  // Remap editorsRoster & ed_staff_<id> video keys cleanly
  const editorIdRemap = new Map<string, string>();
  const nextEditorsRoster = (store.editorsRoster || []).map((ed) => {
    const newSid = remapStaffId(ed.staffId);
    if (ed.staffId !== null && newSid !== null && ed.id === `ed_staff_${ed.staffId}`) {
      const nextEdId = `ed_staff_${newSid}`;
      editorIdRemap.set(ed.id, nextEdId);
      return { ...ed, id: nextEdId, staffId: newSid, updatedAt: now };
    }
    return { ...ed, staffId: newSid, updatedAt: now };
  });

  // Also include potential implicit ed_staff_<oldId> keys
  for (const [oldId, newId] of oldToNew.entries()) {
    editorIdRemap.set(`ed_staff_${oldId}`, `ed_staff_${newId}`);
  }

  const remapVideoRecord = <T,>(rec: Record<string, Record<string, T>> | undefined) => {
    const out: Record<string, Record<string, T>> = {};
    for (const [edId, val] of Object.entries(rec || {})) {
      const mappedKey = editorIdRemap.get(edId) || edId;
      out[mappedKey] = { ...(out[mappedKey] || {}), ...val };
    }
    return out;
  };

  const nextEarningsRoster = store.earningsRoster.map((e) => ({
    ...e,
    staffId: remapStaffId(e.staffId),
    updatedAt: now,
  }));

  // Deduplicate attendanceRoster by remapped staffId
  const attRosterMap = new Map<number, (typeof store.attendanceRoster)[number]>();
  for (const a of store.attendanceRoster) {
    const mappedSid = oldToNew.get(a.staffId) ?? a.staffId;
    attRosterMap.set(mappedSid, { ...a, staffId: mappedSid, updatedAt: now });
  }

  // Remap dailyAttendance
  const nextDailyAttendance: Record<string, Record<string, AttendanceRecord>> = {};
  for (const [sidKey, dateMap] of Object.entries(store.dailyAttendance || {})) {
    const oldNum = parseInt(sidKey, 10);
    const newNum = Number.isFinite(oldNum) ? oldToNew.get(oldNum) ?? oldNum : sidKey;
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
    const newNum = Number.isFinite(oldNum) ? oldToNew.get(oldNum) ?? oldNum : oldNum;
    nextLiveRadar[String(newNum)] = { ...rad, staffId: Number(newNum) };
  }

  const nextSubmittedLeads = (store.submittedLeads || []).map((l) => ({
    ...l,
    editorStaffId: remapStaffId(l.editorStaffId),
    editorId: editorIdRemap.get(l.editorId) || l.editorId,
  }));

  const nextStaffMessages = (store.staffMessages || []).map((m) => ({
    ...m,
    staffId: oldToNew.get(m.staffId) ?? m.staffId,
  }));

  const nextOldEmployees = (store.oldEmployees || []).map((o) => ({
    ...o,
    staffId: remapStaffId(o.staffId),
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
    attendanceRoster: Array.from(attRosterMap.values()),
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

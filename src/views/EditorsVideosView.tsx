import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Link2,
  Plus,
  Search,
  Trash2,
  UserMinus,
  Video,
  X,
} from 'lucide-react';
import { BlindLeadReturnBox } from '../components/BlindLeadReturnBox';
import { DateNav2026 } from '../components/DateNav2026';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { isVisibleInMonth } from '../store/useAppStore';
import {
  AccessRole,
  EditorDailyVideoDetail,
  EditorProfile,
  EditorSubmittedLead,
  StaffProfile,
} from '../types';
import { getCurrentWeekBoundsIST, getDayInfo2026, getMonthMetaFromIso, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName } from '../utils/format';

interface EditorsVideosViewProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  editorsRoster: EditorProfile[];
  staffById: Map<number, StaffProfile>;
  staffProfiles: StaffProfile[];
  dailyVideos: Record<string, Record<string, number>>;
  dailyVideoDetails?: Record<string, Record<string, EditorDailyVideoDetail>>;
  submittedLeads?: EditorSubmittedLead[];
  accessRole?: AccessRole;
  onSubmitEditorLead?: (input: {
    editorId: string;
    editorStaffId: number | null;
    editorName: string;
    date: string;
    companyName: string;
    phone: string;
    address: string;
    category: string;
    rawText?: string;
  }) => { ok: boolean; error?: string };
  onAddEditor: (input: {
    fullName: string;
    nickname: string;
    staffId: number | null;
    phone?: string;
  }) => { ok: boolean; error?: string };
  onLinkStaffId: (editorId: string, staffId: number | null) => { ok: boolean; error?: string };
  onSetDailyVideos: (editorId: string, isoDate: string, count: number) => void;
  onDeleteDailyVideo: (editorId: string, isoDate: string) => void;
  onDeleteEditor: (ed: EditorProfile) => void;
  onResignEditor: (ed: EditorProfile) => void;
  onOpenStatement: (ed: EditorProfile) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onDownloadPdf: (isoDate: string) => void;
}

export const EditorsVideosView: React.FC<EditorsVideosViewProps> = ({
  selectedDate,
  onSelectDate,
  editorsRoster,
  staffById,
  staffProfiles,
  dailyVideos,
  dailyVideoDetails = {},
  submittedLeads = [],
  accessRole = 'owner',
  onSubmitEditorLead,
  onAddEditor,
  onLinkStaffId,
  onSetDailyVideos,
  onDeleteDailyVideo,
  onDeleteEditor,
  onResignEditor,
  onOpenStatement,
  onOpenStaffProfile,
  onDownloadPdf,
}) => {
  const [search, setSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [staffIdInput, setStaffIdInput] = useState('');
  const [addError, setAddError] = useState('');

  const [linkingEd, setLinkingEd] = useState<EditorProfile | null>(null);
  const [linkStaffIdInput, setLinkStaffIdInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [returnBoxEditorIdInput, setReturnBoxEditorIdInput] = useState('');

  const monthMeta = getMonthMetaFromIso(selectedDate);
  const dayInfo = getDayInfo2026(selectedDate);
  const selectedMonthKey = monthMeta.key;
  const hideMonthlyAndYearly = accessRole === 'manager';
  const todayIst = getTodayIST2026();
  const weekBounds = useMemo(() => getCurrentWeekBoundsIST(todayIst), [todayIst]);

  const matchedReturnEditor = useMemo(() => {
    const clean = returnBoxEditorIdInput.trim();
    if (!clean) return null;
    const numId = Number(clean);
    if (Number.isInteger(numId) && numId > 0) {
      const fromRoster = editorsRoster.find((ed) => ed.staffId === numId);
      if (fromRoster) {
        return {
          editorId: fromRoster.id,
          staffId: fromRoster.staffId,
          name: formatEmployeeDisplayName(fromRoster.fullName, fromRoster.nickname),
        };
      }
      const fromStaff = staffById.get(numId);
      if (fromStaff) {
        return {
          editorId: `ed_staff_${fromStaff.id}`,
          staffId: fromStaff.id,
          name: formatEmployeeDisplayName(fromStaff.fullName, fromStaff.nickname),
        };
      }
    }
    const byEdId = editorsRoster.find((ed) => ed.id.toLowerCase() === clean.toLowerCase());
    if (byEdId) {
      return {
        editorId: byEdId.id,
        staffId: byEdId.staffId,
        name: formatEmployeeDisplayName(byEdId.fullName, byEdId.nickname),
      };
    }
    return null;
  }, [returnBoxEditorIdInput, editorsRoster, staffById]);

  const todaySubmittedForMatched = useMemo(() => {
    if (!matchedReturnEditor) return 0;
    return submittedLeads.filter(
      (l) =>
        l.date === todayIst &&
        (l.editorId === matchedReturnEditor.editorId ||
          (matchedReturnEditor.staffId !== null && l.editorStaffId === matchedReturnEditor.staffId))
    ).length;
  }, [matchedReturnEditor, submittedLeads, todayIst]);

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    for (const edMap of Object.values(dailyVideos)) {
      for (const [dt, cnt] of Object.entries(edMap)) {
        if (cnt > 0) set.add(dt);
      }
    }
    return set;
  }, [dailyVideos]);

  const visibleRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return editorsRoster
      .filter((ed) => isVisibleInMonth(ed.status, ed.resignedMonth, selectedMonthKey))
      .filter((ed) => {
        if (!q) return true;
        return (
          ed.fullName.toLowerCase().includes(q) ||
          ed.nickname.toLowerCase().includes(q) ||
          (ed.staffId && String(ed.staffId) === q) ||
          (ed.staffId && `id #${ed.staffId}`.includes(q))
        );
      });
  }, [editorsRoster, selectedMonthKey, search]);

  const summary = useMemo(() => {
    let dateTotal = 0;
    let monthTotal = 0;
    let total2026 = 0;
    let weekTotal = 0;
    for (const ed of editorsRoster) {
      const vMap = dailyVideos[ed.id] || {};
      for (const [dt, cnt] of Object.entries(vMap)) {
        total2026 += cnt;
        if (dt.startsWith(selectedMonthKey)) monthTotal += cnt;
        if (dt === selectedDate) dateTotal += cnt;
        if (dt >= weekBounds.weekStartIso && dt <= weekBounds.weekEndIso) weekTotal += cnt;
      }
    }
    return { dateTotal, monthTotal, total2026, weekTotal };
  }, [
    editorsRoster,
    dailyVideos,
    selectedMonthKey,
    selectedDate,
    weekBounds.weekStartIso,
    weekBounds.weekEndIso,
  ]);

  const parsedAddStaffId = staffIdInput.trim() ? Number(staffIdInput.trim()) : null;
  const matchedAddStaff =
    parsedAddStaffId !== null && Number.isInteger(parsedAddStaffId) && parsedAddStaffId > 0
      ? staffById.get(parsedAddStaffId) || null
      : null;

  const handleStaffIdChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    setStaffIdInput(clean);
    setAddError('');
    if (clean) {
      const found = staffById.get(Number(clean));
      if (found) {
        if (!fullName.trim()) setFullName(found.fullName);
        if (!nickname.trim()) setNickname(found.nickname);
      }
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (!fullName.trim() || !nickname.trim()) {
      setAddError('Editor Full Name and Nickname are required.');
      return;
    }

    let staffIdVal: number | null = null;
    if (staffIdInput.trim()) {
      const n = Number(staffIdInput.trim());
      if (!Number.isInteger(n) || n <= 0) {
        setAddError('Staff ID Number must be a positive integer or left blank.');
        return;
      }
      staffIdVal = n;
    }

    const res = onAddEditor({
      fullName: fullName.trim(),
      nickname: nickname.trim(),
      staffId: staffIdVal,
    });
    if (!res.ok) {
      setAddError(res.error || 'Could not add editor.');
      return;
    }
    setFullName('');
    setNickname('');
    setStaffIdInput('');
    setAddModalOpen(false);
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingEd) return;
    setLinkError('');
    const trimmed = linkStaffIdInput.trim();
    const staffIdVal = trimmed ? Number(trimmed) : null;
    if (trimmed && (!Number.isInteger(staffIdVal) || (staffIdVal ?? 0) <= 0)) {
      setLinkError('Enter a valid Staff ID number or leave empty to unlink.');
      return;
    }
    const res = onLinkStaffId(linkingEd.id, staffIdVal);
    if (!res.ok) {
      setLinkError(res.error || 'Could not link Staff ID.');
      return;
    }
    setLinkingEd(null);
    setLinkStaffIdInput('');
  };

  return (
    <div className="space-y-5">
      {/* Top Summary Cards */}
      <div className={`grid grid-cols-1 ${hideMonthlyAndYearly ? 'max-w-sm' : 'sm:grid-cols-3'} gap-4`}>
        <div className="glass-accent-sky rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
            <Video className="h-3.5 w-3.5" /> Videos Done on Selected Date
          </div>
          <div className="font-display text-2xl font-extrabold text-sky-950 tabular-nums mt-1">
            {summary.dateTotal}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">{dayInfo.readableDate}</div>
        </div>

        {!hideMonthlyAndYearly && (
          <>
            <div className="glass-accent-cyan rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-800">
                {monthMeta.shortName} 2026 Total Videos
              </div>
              <div className="font-display text-2xl font-extrabold text-cyan-950 tabular-nums mt-1">
                {summary.monthTotal}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">{monthMeta.fullName} Total</div>
            </div>

            <div className="glass-accent-emerald rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                2026 Grand Total Videos
              </div>
              <div className="font-display text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {summary.total2026}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">All editors across 2026</div>
            </div>
          </>
        )}
      </div>

      {/* 2026 Calendar Navigator */}
      <DateNav2026
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        loggedDates={loggedDates}
        dotColorClass="bg-sky-500"
        accentLabel="Videos Logged"
        restrictMonthStart={hideMonthlyAndYearly ? `${getMonthMetaFromIso(todayIst).key}-01` : undefined}
        restrictMonthEnd={
          hideMonthlyAndYearly
            ? `${getMonthMetaFromIso(todayIst).key}-${String(
                getMonthMetaFromIso(todayIst).daysCount
              ).padStart(2, '0')}`
            : undefined
        }
        onDownloadPdf={onDownloadPdf}
      />

      {/* Editors Return Box (Blind Google Maps Leads Submission by Editor ID) */}
      {onSubmitEditorLead && (
        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D] uppercase tracking-tight">
                Editors Separate &ldquo;Return Box&rdquo; (Google Maps Leads)
              </h3>
              <p className="text-xs text-neutral-600">
                Enter your Editor Staff ID (1, 2, 3...) to unlock the Blind Google Maps Lead Return Box. Submitted leads go directly to the Owner Vault.
              </p>
            </div>
            <div className="w-full sm:w-56">
              <label className="block text-[10px] font-extrabold uppercase text-neutral-500 mb-1">
                Enter Editor ID
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={returnBoxEditorIdInput}
                onChange={(e) => setReturnBoxEditorIdInput(e.target.value)}
                placeholder="e.g., 9"
                className="glass-input w-full px-3.5 py-2 rounded-xl text-xs font-extrabold tabular-nums"
              />
            </div>
          </div>

          {matchedReturnEditor ? (
            <BlindLeadReturnBox
              editorId={matchedReturnEditor.editorId}
              editorStaffId={matchedReturnEditor.staffId}
              editorName={matchedReturnEditor.name}
              submittedTodayCount={todaySubmittedForMatched}
              onSubmitLead={onSubmitEditorLead}
            />
          ) : (
            returnBoxEditorIdInput.trim() && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                No Editor found matching ID #{returnBoxEditorIdInput.trim()}.
              </p>
            )
          )}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter editors by name, nickname, ID #..."
            className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setAddError('');
            setAddModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Editor to Videos Log
        </button>
      </div>

      {/* Editors Video Count Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {visibleRoster.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-[#0F172A] font-semibold">
              No editors added for {monthMeta.fullName} 2026.
            </p>
            <p className="text-sm text-slate-600 mt-1">
              Click &ldquo;Add Editor to Videos Log&rdquo; to track daily video counts (with optional
              Staff ID photo linking).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <div className={hideMonthlyAndYearly ? 'col-span-7' : 'col-span-5'}>Editor</div>
              <div className={hideMonthlyAndYearly ? 'col-span-5' : 'col-span-3'}>
                {dayInfo.readableDate} Videos Done
              </div>
              {!hideMonthlyAndYearly && (
                <>
                  <div className="col-span-2 text-right">{monthMeta.shortName} 2026 Videos</div>
                  <div className="col-span-2 text-right">Overall 2026 Videos</div>
                </>
              )}
            </div>

            {visibleRoster.map((ed) => {
              const linkedStaff = ed.staffId !== null ? staffById.get(ed.staffId) || null : null;
              const effectiveColor = linkedStaff?.colorHex || ed.colorHex;
              const vMap = dailyVideos[ed.id] || {};
              const detail = dailyVideoDetails[ed.id]?.[selectedDate];
              const dateVal = vMap[selectedDate] || 0;
              const monthTotal = Object.entries(vMap)
                .filter(([dt]) => dt.startsWith(selectedMonthKey))
                .reduce((s, [, v]) => s + v, 0);
              const yearTotal = Object.values(vMap).reduce((s, v) => s + v, 0);

              return (
                <div key={ed.id} className="px-4 sm:px-5 py-4 hover:bg-slate-50/80 transition-colors">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className={hideMonthlyAndYearly ? 'lg:col-span-7 min-w-0' : 'lg:col-span-5 min-w-0'}>
                      <EmployeeBadge
                        fullName={ed.fullName}
                        nickname={ed.nickname}
                        colorHex={effectiveColor}
                        staffProfile={linkedStaff}
                        staffId={ed.staffId}
                        phone={ed.phone || linkedStaff?.phone}
                        onOpenStaffProfile={onOpenStaffProfile}
                        extraTag={
                          ed.status === 'resigned' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                              Resigned
                            </span>
                          ) : undefined
                        }
                      />
                    </div>

                    <div className={hideMonthlyAndYearly ? 'lg:col-span-5' : 'lg:col-span-3'}>
                      <label className="lg:hidden block text-[11px] font-semibold text-slate-600 mb-1">
                        {dayInfo.readableDate} Videos Done
                      </label>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <Video className="h-3.5 w-3.5 text-sky-700 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={1}
                            value={dateVal === 0 ? '' : dateVal}
                            onChange={(e) => {
                              const raw = e.target.value;
                              onSetDailyVideos(ed.id, selectedDate, raw === '' ? 0 : Number(raw));
                            }}
                            placeholder="0"
                            className="glass-input w-full pl-8 pr-3 py-2 rounded-xl text-sm font-bold text-[#0F172A] tabular-nums"
                          />
                        </div>
                        {dateVal > 0 && (
                          <button
                            type="button"
                            onClick={() => onDeleteDailyVideo(ed.id, selectedDate)}
                            title="Delete this date's video count (Password Protected)"
                            className="p-2 rounded-xl text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {!hideMonthlyAndYearly && (
                      <>
                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            {monthMeta.shortName} 2026 Videos
                          </span>
                          <span className="text-sm font-bold text-[#0F172A] tabular-nums">
                            {monthTotal}
                          </span>
                        </div>

                        <div className="lg:col-span-2 lg:text-right flex lg:block items-center justify-between">
                          <span className="lg:hidden text-xs font-semibold text-slate-600">
                            Overall 2026 Videos
                          </span>
                          <span className="text-sm font-extrabold text-sky-800 tabular-nums">
                            {yearTotal}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {detail && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-lg bg-violet-50 text-violet-900 border border-violet-200 font-bold tabular-nums">
                        Visual: {detail.visual}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-900 border border-sky-200 font-bold tabular-nums">
                        Strong: {detail.strong}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold tabular-nums">
                        Model+Visual: {detail.modelVisual}
                      </span>
                      {detail.specialType && dateVal < 20 && (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-300 font-bold">
                          Under 20 Reason:{' '}
                          {detail.specialType === 'Other' && detail.specialNote
                            ? `Other (${detail.specialNote})`
                            : detail.specialType}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Row Actions */}
                  <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStatement(ed)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        Video History Statement
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLinkingEd(ed);
                          setLinkStaffIdInput(ed.staffId !== null ? String(ed.staffId) : '');
                          setLinkError('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200 hover:bg-violet-100 cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        {ed.staffId !== null ? `ID #${ed.staffId} Linked` : 'Link Staff ID'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {ed.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onResignEditor(ed)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 cursor-pointer"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Resign
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEditor(ed)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Editor Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-sky-200">
            <div className="px-5 py-4 bg-sky-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base">
                Add Editor to Videos Log
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {addError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  1. Editor Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Karthik Reddy"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  2. Nickname *
                </label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g., Karthik"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  3. Staff ID Number (Optional)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={staffIdInput}
                  onChange={(e) => handleStaffIdChange(e.target.value)}
                  placeholder="Enter ID (e.g., 1) to pull Face Photo, or leave blank"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm tabular-nums"
                />
              </div>

              {staffIdInput.trim() && (
                <div className="p-3 rounded-xl glass-subcard">
                  {matchedAddStaff ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-emerald-800 uppercase">
                        ✓ Staff Profile Found — Photo Auto-Linked
                      </div>
                      <EmployeeBadge
                        fullName={matchedAddStaff.fullName}
                        nickname={matchedAddStaff.nickname}
                        colorHex={matchedAddStaff.colorHex}
                        staffProfile={matchedAddStaff}
                        phone={matchedAddStaff.phone}
                        size="sm"
                      />
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-amber-800">
                      No staff member found with ID #{staffIdInput.trim()} in Staff Personal Details.
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 cursor-pointer"
                >
                  Add Editor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link Staff ID Modal */}
      {linkingEd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="glass-panel-dark rounded-3xl w-full max-w-md overflow-hidden border border-violet-200">
            <div className="px-5 py-4 bg-violet-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base truncate">
                Link Staff ID — {formatEmployeeDisplayName(linkingEd.fullName, linkingEd.nickname)}
              </h3>
              <button
                type="button"
                onClick={() => setLinkingEd(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLinkSubmit} className="p-5 space-y-4">
              {linkError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {linkError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Staff ID Number (leave blank to unlink)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={linkStaffIdInput}
                  onChange={(e) => setLinkStaffIdInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 1"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              {staffProfiles.length > 0 && (
                <div className="max-h-40 overflow-y-auto glass-subcard rounded-xl divide-y divide-slate-200">
                  {staffProfiles.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setLinkStaffIdInput(String(sp.id))}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#0F172A]">
                        ID #{sp.id} — {formatEmployeeDisplayName(sp.fullName, sp.nickname)}
                      </span>
                      <span className="text-slate-600">{sp.phone}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLinkingEd(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
                >
                  Save Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

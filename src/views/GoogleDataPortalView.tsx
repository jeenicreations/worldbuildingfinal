import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  RefreshCw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DbSyncStatus, StaffProfile } from '../types';
import { formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { formatEmployeeDisplayName, isEditorStaff } from '../utils/format';
import { isSoundEnabled, playAlertTone, playSuccessChime, setSoundEnabled } from '../utils/sound';
import { DownloadAppButton } from '../components/DownloadAppButton';

export const GOOGLE_DATA_SECTORS = [
  'Jewellery',
  'Clothing',
  'Food',
  'Real Estate',
  'Medical',
  'Education',
  'Services',
  'Other',
] as const;

export type GoogleDataSector = (typeof GOOGLE_DATA_SECTORS)[number];

interface ParsedLeadBlock {
  companyName: string;
  phone: string;
  address: string;
  rawText: string;
}

function parseGoogleMapsNotepadBlocks(raw: string): ParsedLeadBlock[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Split multi-entry pastes separated by blank lines OR numbered prefixes (1. / 2) ...)
  let blocks = trimmed
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length === 1) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const linesWithPhones = lines.filter((l) => /(\+?91[-\s]?)?[6-9]\d{9}/.test(l));
    if (lines.length > 1 && linesWithPhones.length >= 2) {
      blocks = lines;
    }
  }

  return blocks.map((block) => {
    const cleaned = block.replace(/^\d+[\.\)\-:\s]+/, '').trim();
    const phoneMatch = cleaned.match(/(\+?91[-\s]?)?([6-9]\d{9})/);
    const phone = phoneMatch ? phoneMatch[2] : '';

    // Split by pipe, tab, or newline to extract company & address cleanly
    const parts = cleaned
      .split(/[\n\|]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    let companyName = parts[0] || cleaned;
    if (phone && companyName.includes(phone) && parts.length === 1) {
      companyName =
        companyName
          .replace(/(\+?91[-\s]?)?[6-9]\d{9}/, '')
          .replace(/[\|\-,:]+$/, '')
          .trim() || `Lead (${phone})`;
    }

    const addressParts = parts.slice(1).filter((p) => p !== phone);
    const address =
      addressParts
        .join(', ')
        .replace(/(\+?91[-\s]?)?[6-9]\d{9}/g, '')
        .replace(/^[,\-\s]+|[,\-\s]+$/g, '')
        .trim() || 'Google Maps Lead';

    return {
      companyName: companyName.slice(0, 140),
      phone: phone || 'N/A',
      address: address.slice(0, 220),
      rawText: block,
    };
  });
}

interface GoogleDataPortalViewProps {
  staffProfiles: StaffProfile[];
  linkedStaff?: StaffProfile;
  dbStatus: DbSyncStatus;
  onSyncNow: () => void;
  onSubmitEditorLead: (input: {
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
}

export const GoogleDataPortalView: React.FC<GoogleDataPortalViewProps> = ({
  staffProfiles,
  linkedStaff,
  dbStatus,
  onSyncNow,
  onSubmitEditorLead,
}) => {
  const todayIst = getTodayIST2026();
  const activeEditors = useMemo(
    () =>
      staffProfiles
        .filter((s) => s.status === 'active' && isEditorStaff(s))
        .sort((a, b) => a.id - b.id),
    [staffProfiles]
  );

  const [selectedEditorStaffId, setSelectedEditorStaffId] = useState<string>(() =>
    linkedStaff ? String(linkedStaff.id) : activeEditors[0] ? String(activeEditors[0].id) : ''
  );
  const [selectedSector, setSelectedSector] = useState<GoogleDataSector>('Jewellery');
  const [notepadText, setNotepadText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());

  const activeEditorObj = useMemo(() => {
    if (linkedStaff) return linkedStaff;
    const idNum = parseInt(selectedEditorStaffId, 10);
    return activeEditors.find((e) => e.id === idNum) || null;
  }, [linkedStaff, activeEditors, selectedEditorStaffId]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGoogleMapsNotepadBlocks(notepadText);
    if (parsed.length === 0) {
      playAlertTone();
      setFeedback({ ok: false, text: 'Paste Google Maps business data in the notepad first.' });
      return;
    }

    const editorId = activeEditorObj ? `ed_staff_${activeEditorObj.id}` : 'ed_google_data';
    const editorStaffId = activeEditorObj ? activeEditorObj.id : null;
    const editorName = activeEditorObj
      ? formatEmployeeDisplayName(activeEditorObj.fullName, activeEditorObj.nickname)
      : 'Editor (Google Data)';

    let savedCount = 0;
    for (const lead of parsed) {
      const res = onSubmitEditorLead({
        editorId,
        editorStaffId,
        editorName,
        date: todayIst,
        companyName: lead.companyName,
        phone: lead.phone,
        address: lead.address,
        category: selectedSector,
        rawText: lead.rawText,
      });
      if (res.ok) savedCount++;
    }

    if (savedCount > 0) {
      playSuccessChime();
      // Blind submission: immediately clear notepad so past submissions cannot be viewed
      setNotepadText('');
      setFeedback({
        ok: true,
        text: `Submitted ${savedCount} ${selectedSector} lead(s) ✓ Notepad cleared.`,
      });
      window.setTimeout(() => setFeedback(null), 5000);
    } else {
      playAlertTone();
      setFeedback({ ok: false, text: 'Unable to submit lead. Please retry.' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0D0D0D] flex flex-col">
      {/* Crisp Minimalist Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200 px-3 sm:px-6 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  window.location.href = '/';
                }
              }}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-gray-300 bg-white hover:bg-gray-100 text-xs font-extrabold text-[#0D0D0D] shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <div className="h-9 w-12 rounded-xl bg-black border border-neutral-800 overflow-hidden shrink-0">
              <img
                src="/worldbuilding-logo.jpg"
                alt="WORLDBUILDING"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-tight truncate">
                GOOGLE DATA &bull; EDITORS NOTEPAD
              </h1>
              <p className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                {formatReadableDate(todayIst)} &bull; Direct Entry (No Scan Required)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <DownloadAppButton compact label="App" />
            <button
              type="button"
              onClick={onSyncNow}
              title="Sync Cloud Data"
              className={`p-2 rounded-full border cursor-pointer ${
                dbStatus === 'synced'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white border-gray-300 text-[#0D0D0D]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-sound="none"
              onClick={handleToggleSound}
              aria-label={soundOn ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              className="p-2 rounded-full border border-gray-300 bg-white text-[#0D0D0D] cursor-pointer"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Minimalist Notepad Card */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8">
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-gray-200 shadow-sm p-5 sm:p-7 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D]">
                  Paste Google Maps Data
                </h2>
                <p className="text-[11px] text-neutral-500 font-medium">
                  Select Sector, paste data below, and tap Submit. Notepad clears automatically after submit.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-red-50 text-[#DC2626] border border-red-200 text-[10px] font-extrabold uppercase tracking-wider">
              Blind Submit • Editors
            </span>
          </div>

          {/* Optional Editor Identity Picker */}
          <div>
            <label
              htmlFor="google-data-editor-select"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 mb-1.5"
            >
              Editor Name / ID
            </label>
            <select
              id="google-data-editor-select"
              value={activeEditorObj ? String(activeEditorObj.id) : ''}
              onChange={(e) => setSelectedEditorStaffId(e.target.value)}
              disabled={Boolean(linkedStaff)}
              className="glass-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-[#F8F9FA]"
            >
              <option value="">-- Select Editor (Optional) --</option>
              {activeEditors.map((ed) => (
                <option key={ed.id} value={String(ed.id)}>
                  ID #{ed.id} — {formatEmployeeDisplayName(ed.fullName, ed.nickname)}
                </option>
              ))}
            </select>
          </div>

          {/* Sector Selector */}
          <div>
            <div className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 mb-2">
              Sector
            </div>
            <div className="flex flex-wrap gap-2">
              {GOOGLE_DATA_SECTORS.map((sector) => {
                const active = selectedSector === sector;
                return (
                  <button
                    key={sector}
                    type="button"
                    onClick={() => setSelectedSector(sector)}
                    className={`px-3.5 py-2 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0D0D0D] text-white border-[#0D0D0D] shadow-xs'
                        : 'bg-[#F8F9FA] text-[#0D0D0D] border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {sector}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minimalist Notepad */}
          <div>
            <label
              htmlFor="google-data-notepad"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 mb-1.5"
            >
              Notepad ({selectedSector})
            </label>
            <textarea
              id="google-data-notepad"
              rows={9}
              value={notepadText}
              onChange={(e) => {
                setNotepadText(e.target.value);
                if (feedback && !feedback.ok) setFeedback(null);
              }}
              placeholder={`Paste ${selectedSector} Google Maps data here...\nExample:\nSri Gold Palace | 9876543210 | Main Road, Ongole\n\n(Supports single or multiple leads)`}
              className="w-full rounded-2xl border border-gray-300 bg-[#F8F9FA] focus:bg-white focus:border-[#0D0D0D] focus:outline-none p-4 text-sm font-medium text-[#0D0D0D] leading-relaxed"
            />
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            data-sound="custom"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#0D0D0D] text-white font-display font-extrabold text-sm hover:bg-neutral-800 cursor-pointer shadow-sm"
          >
            <Send className="h-4 w-4" />
            Submit {selectedSector} Lead(s)
          </button>
        </form>
      </main>
    </div>
  );
};

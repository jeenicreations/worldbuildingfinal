import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Link2,
  MessageCircle,
  Play,
  Search,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { DownloadAppButton } from '../components/DownloadAppButton';
import { EmployeeBadge } from '../components/EmployeeBadge';
import { AttendanceRecord, StaffProfile } from '../types';
import { formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { buildEmployeePortalUrl, buildGoogleDataUrl, buildStaffApkUrl } from '../utils/empLink';
import {
  cleanDigits,
  formatEmployeeDisplayName,
  getAttendanceDaySummary,
} from '../utils/format';

interface OwnStaffAttendanceViewProps {
  staffProfiles: StaffProfile[];
  staffById: Map<number, StaffProfile>;
  dailyAttendance?: Record<string, Record<string, AttendanceRecord>>;
  selectedDate?: string;
  onOpenStaffProfile: (staffId: number) => void;
  onStartStaffData?: (staffId: number) => void;
  onDeleteDailyAttendance?: (staffId: number, isoDate: string) => void;
}

export const OwnStaffAttendanceView: React.FC<OwnStaffAttendanceViewProps> = ({
  staffProfiles,
  staffById,
  dailyAttendance = {},
  selectedDate,
  onOpenStaffProfile,
  onStartStaffData,
  onDeleteDailyAttendance,
}) => {
  const effectiveDate = selectedDate || getTodayIST2026();
  const activeStaff = useMemo(
    () => staffProfiles.filter((s) => s.status === 'active').sort((a, b) => a.id - b.id),
    [staffProfiles]
  );

  const [staffIdInput, setStaffIdInput] = useState<string>(() =>
    activeStaff.length > 0 ? String(activeStaff[0].id) : ''
  );
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedApkId, setCopiedApkId] = useState<number | 'generic' | null>(null);
  const [copiedGoogleData, setCopiedGoogleData] = useState(false);

  const parsedId = useMemo(() => {
    const n = parseInt(staffIdInput.trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [staffIdInput]);

  const matchedStaff = parsedId !== null ? staffById.get(parsedId) : undefined;
  const googleDataUrl = buildGoogleDataUrl();

  const handleCopyGoogleData = async () => {
    try {
      await navigator.clipboard.writeText(googleDataUrl);
    } catch {
      // Fallback
    }
    setCopiedGoogleData(true);
    window.setTimeout(() => setCopiedGoogleData(false), 2500);
  };

  const handleCopy = async (staff: StaffProfile) => {
    const url = buildEmployeePortalUrl(staff);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback if clipboard blocked
    }
    setCopiedId(staff.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === staff.id ? null : prev)), 2500);
  };

  const handleCopyStaffApk = async (staff?: StaffProfile) => {
    const url = buildStaffApkUrl(staff);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback
    }
    setCopiedApkId(staff ? staff.id : 'generic');
    window.setTimeout(() => setCopiedApkId(null), 2500);
  };

  const buildWhatsAppHref = (staff: StaffProfile) => {
    const url = buildEmployeePortalUrl(staff);
    const digits = cleanDigits(staff.phone || '', 10);
    const msg = encodeURIComponent(
      `Hello ${staff.fullName}, here is your personal WORLDBUILDING Own Attendance & Portal Link (opens Front Camera + GPS verification): ${url}`
    );
    return digits.length === 10
      ? `https://wa.me/91${digits}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
  };

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeStaff.filter((s) => {
      if (!q) return true;
      return (
        String(s.id) === q ||
        `id #${s.id}`.includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.nickname.toLowerCase().includes(q) ||
        (s.jobRole || '').toLowerCase().includes(q)
      );
    });
  }, [activeStaff, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight flex items-center gap-2">
          <Link2 className="h-6 w-6 text-emerald-600" />
          Own Staff Attendance (ID-to-Link Generator)
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">
          Enter any Staff ID (1, 2, 3...) to generate their private self-service link (?empId=...). Opening their link auto-launches their Front Camera + GPS verification with zero data leakage.
        </p>
      </div>

      {/* ID-to-Link Lookup Generator Card */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5 border border-emerald-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label
              htmlFor="own-att-staff-id"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
            >
              Enter Staff ID (1, 2, 3...)
            </label>
            <input
              id="own-att-staff-id"
              type="text"
              inputMode="numeric"
              value={staffIdInput}
              onChange={(e) => setStaffIdInput(cleanDigits(e.target.value, 6))}
              placeholder="e.g., 1"
              className="glass-input w-full px-4 py-3 rounded-2xl text-base font-extrabold tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Or Select Active Employee
            </label>
            <select
              value={matchedStaff ? String(matchedStaff.id) : ''}
              onChange={(e) => setStaffIdInput(e.target.value)}
              className="glass-input w-full px-4 py-3 rounded-2xl text-sm font-semibold"
            >
              <option value="">-- Choose Employee from Staff Personal Details --</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  ID #{s.id} — {formatEmployeeDisplayName(s.fullName, s.nickname)} ({s.jobRole || 'Staff'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Lookup Result */}
        {matchedStaff ? (
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <EmployeeBadge
                fullName={matchedStaff.fullName}
                nickname={matchedStaff.nickname}
                staffId={matchedStaff.id}
                staffProfile={matchedStaff}
                colorHex={matchedStaff.colorHex}
                onOpenStaffProfile={onOpenStaffProfile}
                extraTag={
                  <span className="text-[11px] font-semibold text-slate-600">
                    {matchedStaff.jobRole || 'Staff'} &bull; {matchedStaff.phone || 'No Phone'}
                  </span>
                }
              />

              {matchedStaff.facePhoto ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-center">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Reference Face Ready
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 self-start sm:self-center">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Upload Reference Face Photo in Staff Profile first
                </span>
              )}
            </div>

            <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Generated Personal Own-Attendance URL
                </div>
                <code className="text-xs sm:text-sm font-bold text-indigo-700 break-all">
                  {buildEmployeePortalUrl(matchedStaff)}
                </code>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onStartStaffData && (
                  <button
                    type="button"
                    onClick={() => onStartStaffData(matchedStaff.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopy(matchedStaff)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 cursor-pointer"
                >
                  {copiedId === matchedStaff.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied ✓
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>

                <a
                  href={buildWhatsAppHref(matchedStaff)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Share to WhatsApp
                </a>

                <a
                  href={buildEmployeePortalUrl(matchedStaff)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </a>

                <DownloadAppButton compact />
              </div>
            </div>

            {/* Dedicated Isolated Staff-Only APK / PWA (?mode=staff_apk) */}
            <div className="p-3 rounded-xl bg-[#0D0D0D] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" />
                  Isolated Staff-Only APK / PWA Link (Zero Admin Access)
                </div>
                <code className="text-xs font-mono text-neutral-200 break-all">
                  {buildStaffApkUrl(matchedStaff)}
                </code>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyStaffApk(matchedStaff)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-[#0D0D0D] hover:bg-neutral-200 cursor-pointer"
                >
                  {copiedApkId === matchedStaff.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied Staff APK ✓
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Staff APK Link
                    </>
                  )}
                </button>
                <a
                  href={buildStaffApkUrl(matchedStaff)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#D4AF37] text-[#0D0D0D] hover:brightness-95"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Staff APK
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-slate-500 shrink-0" />
            <span>
              {staffIdInput
                ? `No active staff member found with ID #${staffIdInput}. Create the profile in Staff Personal Details first.`
                : 'Enter a Staff ID above to auto-generate their personal attendance & earnings link.'}
            </span>
          </div>
        )}
      </div>

      {/* Universal Staff-Only APK Portal Banner (?mode=staff_apk) */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#0D0D0D] flex items-center gap-1.5">
            <Smartphone className="h-4 w-4 text-emerald-600" />
            Universal Staff-Only APK Mode (?mode=staff_apk)
          </div>
          <p className="text-xs text-neutral-600">
            Share this link with any employee to install a standalone Staff-Only App (asks only their Staff ID — hides all admin dashboards, staff lists &amp; revenue totals).
          </p>
          <code className="block text-xs font-mono text-neutral-700 break-all pt-1">
            {buildStaffApkUrl()}
          </code>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyStaffApk()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
          >
            {copiedApkId === 'generic' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied ✓
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Universal Staff APK
              </>
            )}
          </button>
          <a
            href={buildStaffApkUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-gray-100 text-[#0D0D0D] border border-gray-300 hover:bg-gray-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Launch
          </a>
        </div>
      </div>

      {/* Dedicated Google Data Link for Editors (Separate from Face-Scan Attendance) */}
      <div className="rounded-3xl bg-white border-2 border-[#DC2626] p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#DC2626] text-white">
              GOOGLE DATA • EDITORS
            </span>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0D0D0D] flex items-center gap-1">
              <Database className="h-3.5 w-3.5 text-[#DC2626]" />
              Separate Google Data Notepad Link (No Face-Scan)
            </span>
          </div>
          <p className="text-xs text-neutral-600">
            Share this link exclusively with Editors for fast sector-wise Google Maps business data submission. Clears immediately after submit.
          </p>
          <code className="block text-xs font-mono text-[#DC2626] break-all pt-1">
            {googleDataUrl}
          </code>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyGoogleData()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
          >
            {copiedGoogleData ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied Link ✓
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Google Data Link
              </>
            )}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Editors Google Data Submission Link (No Face-Scan Required): ${googleDataUrl}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </a>
          <a
            href={googleDataUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-rose-50 text-[#DC2626] border border-rose-200 hover:bg-rose-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open
          </a>
        </div>
      </div>

      {/* Quick Directory of All Staff Attendance Links */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            All Active Staff Attendance Links ({filteredStaff.length})
          </h3>
          <div className="relative max-w-xs w-full">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID #, Name, Role..."
              className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="glass-card rounded-2xl overflow-hidden">
          {filteredStaff.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              No active staff members found. Add staff in Staff Personal Details first.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredStaff.map((staff) => {
                const dayRec = dailyAttendance[String(staff.id)]?.[effectiveDate];
                const daySummary = getAttendanceDaySummary(dayRec);
                const hasScanData = Boolean(
                  dayRec &&
                    (dayRec.checkInPhoto ||
                      dayRec.checkOutPhoto ||
                      dayRec.checkInTime ||
                      dayRec.checkOutTime)
                );

                return (
                <div
                  key={staff.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/80"
                >
                  <div className="min-w-0">
                    <EmployeeBadge
                      fullName={staff.fullName}
                      nickname={staff.nickname}
                      staffId={staff.id}
                      staffProfile={staff}
                      colorHex={staff.colorHex}
                      onOpenStaffProfile={onOpenStaffProfile}
                      size="sm"
                      extraTag={
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {staff.jobRole || 'Staff'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              daySummary.code === 'P'
                                ? 'bg-[#16A34A] text-white border-[#16A34A]'
                                : daySummary.checkOutPending
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {daySummary.code === 'P'
                              ? `P ✓ (${dayRec?.checkInTime || ''} - ${dayRec?.checkOutTime || ''})`
                              : daySummary.checkOutPending
                              ? `In (${dayRec?.checkInTime || ''}) • Out Pending`
                              : `Absent (${formatReadableDate(effectiveDate)})`}
                          </span>
                        </div>
                      }
                    />
                    <div className="text-[11px] font-mono text-indigo-700 mt-1 truncate">
                      {buildEmployeePortalUrl(staff)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onStartStaffData && (
                      <button
                        type="button"
                        onClick={() => onStartStaffData(staff.id)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Start
                      </button>
                    )}

                    {hasScanData && onDeleteDailyAttendance && (
                      <button
                        type="button"
                        onClick={() => onDeleteDailyAttendance(staff.id, effectiveDate)}
                        title={`Delete mistaken face-scan on ${effectiveDate}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopy(staff)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-[#0F172A] border border-slate-300 hover:bg-slate-200 cursor-pointer"
                    >
                      {copiedId === staff.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied ✓
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>

                    <a
                      href={buildWhatsAppHref(staff)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Check, Copy, Plus, Search, UserMinus } from 'lucide-react';
import { StaffProfile } from '../types';
import { formatReadableDate } from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import { buildEmployeePortalUrl } from '../utils/empLink';
import { formatEmployeeDisplayName, getInitials } from '../utils/format';

interface StaffPersonalDetailsViewProps {
  staffProfiles: StaffProfile[];
  nextAutoId: number;
  onAddNewClick: () => void;
  onOpenProfileClick: (staff: StaffProfile) => void;
  onEditClick: (staff: StaffProfile) => void;
  onResignClick: (staff: StaffProfile) => void;
  onDeleteClick: (staff: StaffProfile) => void;
  onViewStatementClick: (staff: StaffProfile) => void;
}

export const StaffPersonalDetailsView: React.FC<StaffPersonalDetailsViewProps> = ({
  staffProfiles,
  nextAutoId,
  onAddNewClick,
  onOpenProfileClick,
  onResignClick,
}) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'resigned'>('active');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleCopyPersonalLink = async (e: React.MouseEvent, staff: StaffProfile) => {
    e.stopPropagation();
    const url = buildEmployeePortalUrl(staff);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(staff.id);
      setTimeout(() => setCopiedId((prev) => (prev === staff.id ? null : prev)), 2000);
    } catch {
      window.prompt('Copy Personal Employee Link:', url);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffProfiles
      .filter((s) => (filterStatus === 'all' ? true : s.status === filterStatus))
      .filter((s) => {
        if (!q) return true;
        return (
          String(s.id) === q ||
          `id #${s.id}`.includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.nickname.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          (s.caste || '').toLowerCase().includes(q) ||
          (s.subCaste || '').toLowerCase().includes(q) ||
          s.villageCity.toLowerCase().includes(q) ||
          `${s.mobileDeviceBrand} ${s.mobileDeviceModel}`.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.id - b.id);
  }, [staffProfiles, search, filterStatus]);

  const activeCount = staffProfiles.filter((s) => s.status === 'active').length;
  const resignedCount = staffProfiles.filter((s) => s.status === 'resigned').length;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="glass-accent-violet rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              STAFF PERSONAL DETAILS (HR &amp; ID)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-100 text-violet-900 border border-violet-200 tabular-nums">
              Next Auto ID: #{nextAutoId}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Click any employee&rsquo;s square photo card to view full HR profile, Call/WhatsApp actions, Aadhaar photos, Caste/Sub-Caste, Copy Link, or Move to Old.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddNewClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-bold hover:bg-violet-800 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Staff Member (ID #{nextAutoId})
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID #, Name, Phone, Caste, Device..."
            className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilterStatus('active')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
              filterStatus === 'active'
                ? 'bg-violet-700 text-white'
                : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('resigned')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
              filterStatus === 'resigned'
                ? 'bg-violet-700 text-white'
                : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            Resigned ({resignedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
              filterStatus === 'all'
                ? 'bg-violet-700 text-white'
                : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({staffProfiles.length})
          </button>
        </div>
      </div>

      {/* 4-Per-Row Compact Square Photo Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="text-[#0F172A] font-semibold">No staff profiles found.</p>
          <p className="text-sm text-slate-600 mt-1">
            Click &ldquo;Add Staff Member (ID #{nextAutoId})&rdquo; to create your first master HR record.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filtered.map((staff) => {
            const displayName = formatEmployeeDisplayName(staff.fullName, staff.nickname);
            const badgeHex = staff.colorHex || '#0284C7';

            return (
              <div
                key={staff.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpenProfileClick(staff)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenProfileClick(staff);
                  }
                }}
                className="group glass-card rounded-2xl p-3 flex flex-col gap-2.5 hover:border-violet-400 hover:shadow-md transition-all cursor-pointer text-left"
              >
                {/* Square Face Photo */}
                <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {staff.facePhoto ? (
                    <img
                      src={staff.facePhoto}
                      alt={displayName}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div
                      className="h-full w-full flex items-center justify-center text-2xl sm:text-3xl font-extrabold"
                      style={{
                        backgroundColor: hexToSoftBg(badgeHex, 0.22),
                        color: '#0f172a',
                      }}
                    >
                      {getInitials(staff.fullName, staff.nickname)}
                    </div>
                  )}

                  {/* Top Left ID # Pill */}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-white/95 border border-slate-200 text-[#0F172A] text-[11px] font-extrabold font-display shadow-xs">
                    ID #{staff.id}
                  </span>

                  {/* Status Pill if Resigned */}
                  {staff.status === 'resigned' && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold shadow-xs">
                      Resigned
                    </span>
                  )}

                  {/* Color Accent Strip */}
                  <span
                    className="absolute bottom-2 right-2 h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs"
                    style={{ backgroundColor: badgeHex }}
                  />
                </div>

                {/* Compact Name / Role & Quick Actions below photo */}
                <div className="min-w-0 space-y-1">
                  <div className="font-display font-bold text-xs sm:text-sm text-[#0F172A] truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {staff.jobRole || 'Staff Member'}
                    {staff.status === 'resigned' && staff.resignedDate
                      ? ` • ${formatReadableDate(staff.resignedDate)}`
                      : ''}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={(e) => void handleCopyPersonalLink(e, staff)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 text-[11px] font-bold cursor-pointer"
                    >
                      {copiedId === staff.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-700" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Link
                        </>
                      )}
                    </button>

                    {staff.status === 'active' && (
                      <button
                        type="button"
                        title="Move to Old Employees"
                        onClick={(e) => {
                          e.stopPropagation();
                          onResignClick(staff);
                        }}
                        className="p-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 cursor-pointer"
                      >
                        <UserMinus className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

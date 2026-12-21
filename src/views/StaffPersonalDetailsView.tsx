import React, { useMemo, useState } from 'react';
import {
  Check,
  Columns2,
  Copy,
  Eye,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Phone,
  Play,
  Plus,
  Search,
  UserMinus,
} from 'lucide-react';
import {
  AttendanceRecord,
  EarningsEmployee,
  EditorDailyVideoDetail,
  EditorProfile,
  StaffProfile,
} from '../types';
import { formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import { buildEmployeePortalUrl } from '../utils/empLink';
import {
  formatEmployeeDisplayName,
  formatINR,
  getInitials,
  isAttendanceRecordPresent,
  isEditorStaff,
} from '../utils/format';
import { getStaffRoleDisplayBadge } from './StaffWorkingDataView';

export type StaffCategoryFilter = 'all' | 'telecaller' | 'editor';

interface StaffPersonalDetailsViewProps {
  staffProfiles: StaffProfile[];
  nextAutoId: number;
  earningsRoster?: EarningsEmployee[];
  editorsRoster?: EditorProfile[];
  dailyEarnings?: Record<string, Record<string, number>>;
  dailyIncentives?: Record<string, Record<string, number>>;
  dailyVideos?: Record<string, Record<string, number>>;
  dailyVideoDetails?: Record<string, Record<string, EditorDailyVideoDetail>>;
  dailyAttendance?: Record<string, Record<string, AttendanceRecord>>;
  selectedDate?: string;
  categoryFilter?: StaffCategoryFilter;
  onCategoryFilterChange?: (cat: StaffCategoryFilter) => void;
  onAddNewClick: () => void;
  onOpenProfileClick: (staff: StaffProfile) => void;
  onStartStaffData?: (staff: StaffProfile) => void;
  onEditClick: (staff: StaffProfile) => void;
  onResignClick: (staff: StaffProfile) => void;
  onDeleteClick: (staff: StaffProfile) => void;
  onViewStatementClick: (staff: StaffProfile) => void;
}

export const StaffPersonalDetailsView: React.FC<StaffPersonalDetailsViewProps> = ({
  staffProfiles,
  nextAutoId,
  earningsRoster = [],
  editorsRoster = [],
  dailyEarnings = {},
  dailyIncentives = {},
  dailyVideos = {},
  dailyVideoDetails = {},
  dailyAttendance = {},
  selectedDate,
  categoryFilter: controlledCategory,
  onCategoryFilterChange,
  onAddNewClick,
  onOpenProfileClick,
  onStartStaffData,
  onResignClick,
}) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'resigned'>('active');
  const [localCategory, setLocalCategory] = useState<StaffCategoryFilter>('all');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'columns'>('grid');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const categoryFilter = controlledCategory ?? localCategory;
  const setCategoryFilter = (cat: StaffCategoryFilter) => {
    if (onCategoryFilterChange) {
      onCategoryFilterChange(cat);
    } else {
      setLocalCategory(cat);
    }
  };

  const activeDate = selectedDate || getTodayIST2026();
  const activeMonthKey = activeDate.slice(0, 7);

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

  const getStaffStatsLine = (staff: StaffProfile) => {
    const isEditor = isEditorStaff(staff);
    const linkedEd = editorsRoster.find((ed) => ed.staffId === staff.id);
    const linkedEmp = earningsRoster.find((emp) => emp.staffId === staff.id);

    const attMap = dailyAttendance[String(staff.id)] || {};
    const monthPresent = Object.entries(attMap).filter(
      ([dt, rec]) => dt.startsWith(activeMonthKey) && isAttendanceRecordPresent(rec)
    ).length;

    if (isEditor || (linkedEd && !linkedEmp)) {
      const edId = linkedEd?.id || `ed_staff_${staff.id}`;
      const vMap = dailyVideos[edId] || {};
      const monthVideos = Object.entries(vMap)
        .filter(([dt]) => dt.startsWith(activeMonthKey))
        .reduce((s, [, v]) => s + (Number(v) || 0), 0);
      const todayDetail = dailyVideoDetails[edId]?.[activeDate];
      const tag =
        todayDetail && todayDetail.total > 0
          ? todayDetail.modelVisual > 0
            ? 'Model & Visual'
            : todayDetail.strong > 0
              ? 'Strong'
              : 'Visual'
          : `${monthPresent} present`;
      return `${monthVideos} videos • ${tag}`;
    }

    const earnToday = linkedEmp ? Number(dailyEarnings[linkedEmp.id]?.[activeDate]) || 0 : 0;
    const earnMonth = linkedEmp
      ? Object.entries(dailyEarnings[linkedEmp.id] || {})
          .filter(([dt]) => dt.startsWith(activeMonthKey))
          .reduce((s, [, v]) => s + (Number(v) || 0), 0)
      : 0;
    const incMonth = linkedEmp
      ? Object.entries(dailyIncentives[linkedEmp.id] || {})
          .filter(([dt]) => dt.startsWith(activeMonthKey))
          .reduce((s, [, v]) => s + (Number(v) || 0), 0)
      : 0;
    const displayAmt = earnToday > 0 ? earnToday : earnMonth + incMonth;
    return `${formatINR(displayAmt)} | ${monthPresent} present`;
  };

  const statusFiltered = useMemo(() => {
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
          (s.jobRole || '').toLowerCase().includes(q) ||
          (s.caste || '').toLowerCase().includes(q) ||
          (s.subCaste || '').toLowerCase().includes(q) ||
          s.villageCity.toLowerCase().includes(q) ||
          `${s.mobileDeviceBrand} ${s.mobileDeviceModel}`.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.id - b.id);
  }, [staffProfiles, search, filterStatus]);

  const telecallerList = useMemo(
    () => statusFiltered.filter((s) => !isEditorStaff(s)),
    [statusFiltered]
  );
  const editorList = useMemo(
    () => statusFiltered.filter((s) => isEditorStaff(s)),
    [statusFiltered]
  );

  const filtered = useMemo(() => {
    if (categoryFilter === 'telecaller') return telecallerList;
    if (categoryFilter === 'editor') return editorList;
    return statusFiltered;
  }, [categoryFilter, telecallerList, editorList, statusFiltered]);

  const activeCount = staffProfiles.filter((s) => s.status === 'active').length;
  const resignedCount = staffProfiles.filter((s) => s.status === 'resigned').length;

  const renderStaffCard = (staff: StaffProfile) => {
    const displayName = formatEmployeeDisplayName(staff.fullName, staff.nickname);
    const badgeHex = staff.colorHex || '#0D0D0D';
    const cleanPhone = (staff.phone || '').replace(/\D/g, '').slice(-10);
    const statsLine = getStaffStatsLine(staff);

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
        className="group rounded-2xl bg-white border border-gray-200 p-3 flex flex-col gap-2.5 shadow-sm hover:shadow-md hover:border-gray-300 transition-all cursor-pointer text-left"
      >
        {/* Framed Portrait / Square Photo */}
        <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-gray-200 bg-[#F8F9FA]">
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
                backgroundColor: hexToSoftBg(badgeHex, 0.16),
                color: '#0D0D0D',
              }}
            >
              {getInitials(staff.fullName, staff.nickname)}
            </div>
          )}

          {/* Top Left ID # Pill */}
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/95 border border-gray-200 text-[#0D0D0D] text-[11px] font-extrabold font-display shadow-xs tabular-nums">
            ID #{staff.id}
          </span>

          {/* Top Right Resigned Pill */}
          {staff.status === 'resigned' && (
            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-xs">
              Resigned
            </span>
          )}

          {/* Unique Employee Color Dot */}
          <span
            className="absolute bottom-2 right-2 h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs"
            style={{ backgroundColor: badgeHex }}
          />
        </div>

        {/* Details & Role Badge */}
        <div className="min-w-0 space-y-1.5">
          <div className="font-display font-extrabold text-xs sm:text-sm text-[#0D0D0D] truncate">
            {displayName}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(() => {
              const badge = getStaffRoleDisplayBadge(staff);
              return (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${badge.className}`}
                >
                  {badge.label}
                </span>
              );
            })()}
            {staff.status === 'resigned' && staff.resignedDate && (
              <span className="text-[10px] font-semibold text-neutral-500 truncate">
                {formatReadableDate(staff.resignedDate)}
              </span>
            )}
          </div>

          <div className="text-[11px] font-semibold text-neutral-600 tabular-nums truncate">
            {statsLine}
          </div>

          {/* Primary Action + Quick Call / SMS / WhatsApp + Link */}
          <div className="flex items-center gap-1 pt-1">
            {onStartStaffData && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStartStaffData(staff);
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0D0D0D] text-white hover:bg-neutral-800 text-[11px] font-extrabold cursor-pointer shrink-0"
              >
                <Play className="h-3 w-3 fill-current shrink-0" />
                <span>Start</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenProfileClick(staff);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200 text-[11px] font-bold cursor-pointer"
            >
              <Eye className="h-3 w-3 shrink-0" />
              <span className="truncate">{onStartStaffData ? 'Profile' : 'View Profile'}</span>
            </button>

            {cleanPhone && (
              <>
                <a
                  href={`tel:${cleanPhone}`}
                  onClick={(e) => e.stopPropagation()}
                  title={`Call ${cleanPhone}`}
                  className="p-1.5 rounded-xl bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200"
                >
                  <Phone className="h-3 w-3" />
                </a>
                <a
                  href={`sms:${cleanPhone}`}
                  onClick={(e) => e.stopPropagation()}
                  title={`SMS ${cleanPhone}`}
                  className="p-1.5 rounded-xl bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200"
                >
                  <MessageSquare className="h-3 w-3" />
                </a>
                <a
                  href={`https://wa.me/91${cleanPhone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="WhatsApp"
                  className="p-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3 w-3" />
                </a>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => void handleCopyPersonalLink(e, staff)}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl bg-[#F8F9FA] text-[#0D0D0D] border border-gray-200 hover:bg-gray-100 text-[10px] font-bold cursor-pointer"
            >
              {copiedId === staff.id ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" /> Copied Link
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Link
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
                className="p-1.5 rounded-xl bg-gray-100 text-neutral-700 border border-gray-200 hover:bg-gray-200 cursor-pointer"
              >
                <UserMinus className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-28">
      {/* Header Bar */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              STAFF DIRECTORY &amp; PROFILES
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF3C7] text-[#78350F] border border-[#D4AF37] tabular-nums">
              Next Auto ID: #{nextAutoId}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Organized into <strong>Telecallers</strong> and <strong>Editors</strong>. Tap any card to view full profile, Call/SMS/WhatsApp, Aadhaar, Caste, Copy Link, or Move to Old.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddNewClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs sm:text-sm font-bold hover:bg-neutral-800 shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Staff Member (ID #{nextAutoId})
        </button>
      </div>

      {/* Category Filter Pills (ALL STAFF / TELECALLERS / EDITORS) + Status + Layout */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 text-xs font-extrabold shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setLayoutMode('grid');
                setCategoryFilter('all');
              }}
              className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-all ${
                layoutMode === 'grid' && categoryFilter === 'all'
                  ? 'bg-[#0D0D0D] text-white'
                  : 'text-neutral-700 hover:bg-gray-100'
              }`}
            >
              ALL STAFF ({statusFiltered.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setLayoutMode('grid');
                setCategoryFilter('telecaller');
              }}
              className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-all ${
                layoutMode === 'grid' && categoryFilter === 'telecaller'
                  ? 'bg-emerald-600 text-white'
                  : 'text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              TELECALLERS ({telecallerList.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setLayoutMode('grid');
                setCategoryFilter('editor');
              }}
              className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-all ${
                layoutMode === 'grid' && categoryFilter === 'editor'
                  ? 'bg-blue-600 text-white'
                  : 'text-blue-800 hover:bg-blue-50'
              }`}
            >
              EDITORS ({editorList.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'grid' ? 'columns' : 'grid'))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-bold cursor-pointer transition-all ${
              layoutMode === 'columns'
                ? 'bg-[#0D0D0D] text-white border-[#0D0D0D]'
                : 'bg-white text-[#0D0D0D] border-gray-200 hover:bg-gray-100'
            }`}
          >
            {layoutMode === 'columns' ? (
              <>
                <LayoutGrid className="h-3.5 w-3.5" /> 4-Col Grid
              </>
            ) : (
              <>
                <Columns2 className="h-3.5 w-3.5" /> Split Role Columns
              </>
            )}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID #, Name, Phone, Role..."
              className="glass-input w-full pl-10 pr-4 py-2 rounded-full text-xs sm:text-sm"
            />
          </div>

          <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 text-xs font-bold shrink-0">
            <button
              type="button"
              onClick={() => setFilterStatus('active')}
              className={`px-3 py-1 rounded-full cursor-pointer transition-all ${
                filterStatus === 'active'
                  ? 'bg-[#0D0D0D] text-white'
                  : 'text-neutral-700 hover:bg-gray-100'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('resigned')}
              className={`px-3 py-1 rounded-full cursor-pointer transition-all ${
                filterStatus === 'resigned'
                  ? 'bg-[#0D0D0D] text-white'
                  : 'text-neutral-700 hover:bg-gray-100'
              }`}
            >
              Resigned ({resignedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1 rounded-full cursor-pointer transition-all ${
                filterStatus === 'all'
                  ? 'bg-[#0D0D0D] text-white'
                  : 'text-neutral-700 hover:bg-gray-100'
              }`}
            >
              All ({staffProfiles.length})
            </button>
          </div>
        </div>
      </div>

      {/* Staff Grid or Split Two-Column Role Layout */}
      {statusFiltered.length === 0 ? (
        <div className="rounded-3xl bg-white border border-gray-200 p-12 text-center shadow-xs">
          <p className="text-[#0D0D0D] font-bold">No staff profiles found.</p>
          <p className="text-sm text-neutral-600 mt-1">
            Click &ldquo;Add Staff Member (ID #{nextAutoId})&rdquo; to create your first master staff profile.
          </p>
        </div>
      ) : layoutMode === 'columns' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Column 1: TELECALLERS */}
          <div className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  TELECALLERS
                </span>
                <span className="text-xs font-bold text-neutral-500 tabular-nums">
                  {telecallerList.length} Staff
                </span>
              </div>
            </div>
            {telecallerList.length === 0 ? (
              <p className="text-xs text-neutral-500 py-6 text-center">No telecallers match this filter.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">{telecallerList.map(renderStaffCard)}</div>
            )}
          </div>

          {/* Column 2: EDITORS */}
          <div className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-blue-50 text-blue-800 border border-blue-200">
                  EDITORS
                </span>
                <span className="text-xs font-bold text-neutral-500 tabular-nums">
                  {editorList.length} Staff
                </span>
              </div>
            </div>
            {editorList.length === 0 ? (
              <p className="text-xs text-neutral-500 py-6 text-center">No editors match this filter.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">{editorList.map(renderStaffCard)}</div>
            )}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl bg-white border border-gray-200 p-12 text-center shadow-xs">
          <p className="text-[#0D0D0D] font-bold">No staff match this category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filtered.map(renderStaffCard)}
        </div>
      )}
    </div>
  );
};

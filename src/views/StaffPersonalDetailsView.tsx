import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserMinus,
  X,
  ZoomIn,
} from 'lucide-react';
import { StaffProfile } from '../types';
import { calculateAgeFromDOB, formatReadableDate } from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import { formatAadhaar, formatEmployeeDisplayName, getInitials } from '../utils/format';

interface StaffPersonalDetailsViewProps {
  staffProfiles: StaffProfile[];
  nextAutoId: number;
  onAddNewClick: () => void;
  onEditClick: (staff: StaffProfile) => void;
  onResignClick: (staff: StaffProfile) => void;
  onDeleteClick: (staff: StaffProfile) => void;
  onViewStatementClick: (staff: StaffProfile) => void;
}

export const StaffPersonalDetailsView: React.FC<StaffPersonalDetailsViewProps> = ({
  staffProfiles,
  nextAutoId,
  onAddNewClick,
  onEditClick,
  onResignClick,
  onDeleteClick,
  onViewStatementClick,
}) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'resigned'>('active');
  const [zoomDoc, setZoomDoc] = useState<{ src: string; title: string } | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const getPersonalLink = (staffId: number) =>
    typeof window !== 'undefined'
      ? `${window.location.origin}/?empId=${staffId}`
      : `/?empId=${staffId}`;

  const handleCopyPersonalLink = async (staffId: number) => {
    const url = getPersonalLink(staffId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(staffId);
      setTimeout(() => setCopiedId((prev) => (prev === staffId ? null : prev)), 2000);
    } catch {
      window.prompt('Copy Personal Employee Link:', url);
    }
  };

  const handleSharePersonalLink = async (staff: StaffProfile) => {
    const url = getPersonalLink(staff.id);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `WORLDBUILDING PAYMENTS — ${formatEmployeeDisplayName(
            staff.fullName,
            staff.nickname
          )}`,
          text: `Your personal attendance & earnings link (ID #${staff.id}):`,
          url,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyPersonalLink(staff.id);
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
            <h2 className="text-lg sm:text-xl font-bold font-display text-violet-950">
              STAFF PERSONAL DETAILS (HR &amp; ID)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-100 text-violet-900 border border-violet-200 font-display">
              Next Auto ID: #{nextAutoId}
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Central Master HR Directory with sequential IDs, Caste/Sub-Caste, Aadhaar Front &amp; Back photos,
            and Mobile Device tracking.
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

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID #, Name, Phone, Caste, Device, Village..."
            className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 glass-card p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setFilterStatus('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              filterStatus === 'active'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('resigned')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              filterStatus === 'resigned'
                ? 'bg-teal-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Resigned ({resignedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              filterStatus === 'all'
                ? 'bg-violet-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            All ({staffProfiles.length})
          </button>
        </div>
      </div>

      {/* Staff Cards Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="text-[#0F172A] font-semibold">No staff profiles found.</p>
          <p className="text-sm text-slate-600 mt-1">
            Click &ldquo;Add Staff Member (ID #{nextAutoId})&rdquo; to create your first master HR record.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((staff) => {
            const age = calculateAgeFromDOB(staff.dob);
            const displayName = formatEmployeeDisplayName(staff.fullName, staff.nickname);
            const badgeHex = staff.colorHex || '#0284C7';

            return (
              <div
                key={staff.id}
                className="glass-card rounded-2xl p-5 flex flex-col gap-4 hover:border-slate-300 transition-colors"
              >
                {/* Top Identity Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {staff.facePhoto ? (
                      <img
                        src={staff.facePhoto}
                        alt={displayName}
                        className="h-16 w-16 rounded-full object-cover border-2 shrink-0"
                        style={{ borderColor: badgeHex }}
                      />
                    ) : (
                      <div
                        className="h-16 w-16 rounded-full flex items-center justify-center text-lg font-bold border-2 shrink-0"
                        style={{
                          backgroundColor: hexToSoftBg(badgeHex, 0.2),
                          borderColor: badgeHex,
                          color: '#0f172a',
                        }}
                      >
                        {getInitials(staff.fullName, staff.nickname)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[#0F172A] text-xs font-bold font-display">
                          ID #{staff.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPersonalLink(staff.id)}
                          title={`Copy personal link /?empId=${staff.id}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 text-[11px] font-bold cursor-pointer"
                        >
                          {copiedId === staff.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy Personal Link
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSharePersonalLink(staff)}
                          title="Share personal link"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 text-[11px] font-bold cursor-pointer"
                        >
                          <Share2 className="h-3 w-3" /> Share
                        </button>
                        {staff.status === 'resigned' && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-semibold">
                            Resigned {formatReadableDate(staff.resignedDate || '')}
                          </span>
                        )}
                        {staff.bloodGroup && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
                            {staff.bloodGroup}
                          </span>
                        )}
                      </div>
                      <div
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-bold border max-w-full"
                        style={{
                          backgroundColor: hexToSoftBg(badgeHex, 0.18),
                          borderColor: badgeHex,
                          color: '#0f172a',
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full mr-1.5 shrink-0 border border-black/15"
                          style={{ backgroundColor: badgeHex }}
                        />
                        <span className="truncate">{displayName}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-sky-700" />
                        {staff.jobRole || 'Staff Member'} • Joined {formatReadableDate(staff.joiningDate)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* One-Tap Quick Action Bar (Call, Message, Email, WhatsApp) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {staff.phone && (
                    <>
                      <a
                        href={`tel:+91${staff.phone.replace(/\D/g, '').slice(-10)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                      >
                        <Phone className="h-3 w-3" /> Call
                      </a>
                      <a
                        href={`sms:+91${staff.phone.replace(/\D/g, '').slice(-10)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
                      >
                        <MessageSquare className="h-3 w-3" /> Message
                      </a>
                      <a
                        href={`https://wa.me/91${staff.phone.replace(/\D/g, '').slice(-10)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3 w-3" /> WhatsApp
                      </a>
                    </>
                  )}
                  {staff.email && (
                    <a
                      href={`mailto:${staff.email}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100"
                    >
                      <Mail className="h-3 w-3" /> Email
                    </a>
                  )}
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <Phone className="h-3 w-3 text-emerald-700" /> Employee Phone
                    </div>
                    <a
                      href={`tel:${staff.phone}`}
                      className="text-emerald-700 font-bold text-sm hover:underline tabular-nums"
                    >
                      {staff.phone}
                    </a>
                  </div>

                  <div className="p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <Smartphone className="h-3 w-3 text-sky-700" /> Mobile Device
                    </div>
                    <div className="text-[#0F172A] font-bold text-sm truncate">
                      {staff.mobileDeviceBrand} {staff.mobileDeviceModel}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl glass-accent-cyan">
                    <div className="text-sky-800 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <Shield className="h-3 w-3" /> Caste &amp; Sub-Caste
                    </div>
                    <div className="text-[#0F172A] font-bold truncate">
                      {staff.caste || '—'}
                      {staff.subCaste ? ` • ${staff.subCaste}` : ''}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-violet-700" /> Aadhaar Number
                    </div>
                    <div className="text-[#0F172A] font-mono font-semibold tabular-nums">
                      {staff.aadhaar ? formatAadhaar(staff.aadhaar) : '—'}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <Phone className="h-3 w-3 text-amber-700" />{' '}
                      {staff.guardianRelation || 'Father'} / Guardian
                    </div>
                    {staff.guardianName && (
                      <div className="text-[#0F172A] font-bold truncate">{staff.guardianName}</div>
                    )}
                    {staff.fatherPhone ? (
                      <a
                        href={`tel:${staff.fatherPhone}`}
                        className="text-[#0F172A] font-semibold hover:underline tabular-nums"
                      >
                        {staff.fatherPhone}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-rose-700" /> Village / City
                    </div>
                    <div className="text-[#0F172A] font-semibold truncate">
                      {staff.villageCity || '—'}
                    </div>
                    {staff.address && (
                      <div className="text-slate-600 text-[11px] truncate">{staff.address}</div>
                    )}
                  </div>

                  <div className="sm:col-span-2 p-2.5 rounded-xl glass-subcard">
                    <div className="text-slate-500 font-semibold uppercase text-[10px] flex items-center gap-1">
                      <GraduationCap className="h-3 w-3 text-sky-700" /> Education &amp; Status
                    </div>
                    <div className="text-[#0F172A] font-semibold truncate">
                      {staff.degreeStatus}
                      {staff.courseSpecialization ? ` (${staff.courseSpecialization})` : ''}
                    </div>
                    <div className="text-slate-600 text-[11px]">
                      {staff.maritalStatus}
                      {staff.dob ? ` • ${age ?? '—'} Yrs (${formatReadableDate(staff.dob)})` : ''}
                    </div>
                  </div>

                  {staff.upiId && (
                    <div className="sm:col-span-2 p-2.5 rounded-xl glass-subcard flex items-center gap-2">
                      <CreditCard className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                      <span className="text-slate-500 font-medium">UPI:</span>
                      <span className="text-[#0F172A] font-semibold">{staff.upiId}</span>
                    </div>
                  )}

                  {(staff.aadhaarFrontPhoto || staff.aadhaarBackPhoto) && (
                    <div className="sm:col-span-2 p-2.5 rounded-xl glass-accent-violet flex items-center justify-between gap-3">
                      <span className="text-[11px] font-bold text-violet-900 uppercase">
                        Aadhaar Photos
                      </span>
                      <div className="flex items-center gap-2">
                        {staff.aadhaarFrontPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomDoc({
                                src: staff.aadhaarFrontPhoto,
                                title: `ID #${staff.id} — Aadhaar Front`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-lg bg-white border border-violet-200 hover:bg-violet-50 cursor-pointer"
                          >
                            <img
                              src={staff.aadhaarFrontPhoto}
                              alt="Front"
                              className="h-7 w-10 rounded object-cover"
                            />
                            <span className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                              Front <ZoomIn className="h-3 w-3 text-violet-700" />
                            </span>
                          </button>
                        )}
                        {staff.aadhaarBackPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomDoc({
                                src: staff.aadhaarBackPhoto,
                                title: `ID #${staff.id} — Aadhaar Back`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-lg bg-white border border-violet-200 hover:bg-violet-50 cursor-pointer"
                          >
                            <img
                              src={staff.aadhaarBackPhoto}
                              alt="Back"
                              className="h-7 w-10 rounded object-cover"
                            />
                            <span className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                              Back <ZoomIn className="h-3 w-3 text-violet-700" />
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => onViewStatementClick(staff)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 cursor-pointer"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    2026 Statement
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditClick(staff)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    {staff.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onResignClick(staff)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-teal-800 border border-teal-200 bg-teal-50 hover:bg-teal-100 cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Resign
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteClick(staff)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-800 border border-rose-200 bg-rose-50 hover:bg-rose-100 cursor-pointer"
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

      {zoomDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setZoomDoc(null)}
        >
          <div
            className="glass-panel-dark rounded-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-bold text-[#0F172A] text-sm">{zoomDoc.title}</h4>
              <button
                type="button"
                onClick={() => setZoomDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100">
              <img
                src={zoomDoc.src}
                alt={zoomDoc.title}
                className="w-full max-h-[70vh] object-contain rounded-xl mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

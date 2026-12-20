import React, { useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Droplets,
  GraduationCap,
  Heart,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Play,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  UserMinus,
  X,
  ZoomIn,
} from 'lucide-react';
import { StaffProfile } from '../types';
import { calculateAgeFromDOB, formatReadableDate } from '../utils/calendar2026';
import { hexToSoftBg } from '../utils/colors';
import { buildEmployeePortalUrl } from '../utils/empLink';
import { formatAadhaar, formatEmployeeDisplayName, getInitials } from '../utils/format';
import { playTapSound } from '../utils/sound';
import { DownloadAppButton } from './DownloadAppButton';

interface StaffProfileDetailModalProps {
  staff: StaffProfile | null;
  onClose: () => void;
  onEdit: (staff: StaffProfile) => void;
  onMoveToOld?: (staff: StaffProfile) => void;
  onDelete?: (staff: StaffProfile) => void;
  onViewStatement?: (staff: StaffProfile) => void;
  onStartCompleteData?: (staff: StaffProfile) => void;
}

export const StaffProfileDetailModal: React.FC<StaffProfileDetailModalProps> = ({
  staff,
  onClose,
  onEdit,
  onMoveToOld,
  onDelete,
  onViewStatement,
  onStartCompleteData,
}) => {
  const [zoomDoc, setZoomDoc] = useState<{ src: string; title: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  if (!staff) return null;
  const age = calculateAgeFromDOB(staff.dob);
  const badgeHex = staff.colorHex || '#0284C7';
  const cleanPhone = (staff.phone || '').replace(/\D/g, '').slice(-10);
  const personalPortalUrl = buildEmployeePortalUrl(staff);

  const handleCopyPersonalLink = async () => {
    try {
      await navigator.clipboard.writeText(personalPortalUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      window.prompt('Copy Personal Employee Link:', personalPortalUrl);
    }
  };

  const handleSharePersonalLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `WORLDBUILDING PAYMENTS — ${formatEmployeeDisplayName(
            staff.fullName,
            staff.nickname
          )}`,
          text: `Open your personal attendance & earnings portal (ID #${staff.id}):`,
          url: personalPortalUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyPersonalLink();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-violet-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-extrabold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <span className="px-3 py-1 rounded-full bg-violet-100 border border-violet-200 text-violet-800 text-xs font-bold font-display">
              ID #{staff.id}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Master Staff Profile
            </span>
            {staff.status === 'resigned' && (
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
                Resigned ({formatReadableDate(staff.resignedDate || '')})
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onStartCompleteData && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onStartCompleteData(staff);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#0D0D0D] text-white hover:bg-neutral-800 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start (Full Data)
              </button>
            )}
            {onViewStatement && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onViewStatement(staff);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Statement
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
                onEdit(staff);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
            {onMoveToOld && staff.status !== 'resigned' && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onMoveToOld(staff);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5" />
                Move to Old
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  onDelete(staff);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {/* Identity Banner */}
          <div className="flex items-center gap-4">
            {staff.facePhoto ? (
              <img
                src={staff.facePhoto}
                alt={staff.fullName}
                className="h-20 w-20 rounded-full object-cover border-2 shrink-0"
                style={{
                  borderColor: badgeHex,
                }}
              />
            ) : (
              <div
                className="h-20 w-20 rounded-full flex items-center justify-center text-xl font-bold border-2 shrink-0"
                style={{
                  backgroundColor: hexToSoftBg(badgeHex, 0.2),
                  borderColor: badgeHex,
                  color: '#0f172a',
                }}
              >
                {getInitials(staff.fullName, staff.nickname)}
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold font-display text-[#0F172A]">
                {formatEmployeeDisplayName(staff.fullName, staff.nickname)}
              </h3>
              <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-0.5">
                <Briefcase className="h-3.5 w-3.5 text-sky-700" />
                {staff.jobRole || 'Staff Member'} • Joined {formatReadableDate(staff.joiningDate)}
              </p>
            </div>
          </div>

          {/* Profile Click Quick Action Bar (Call, Message, Email, WhatsApp + Personal Link) */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {cleanPhone && (
                <>
                  <a
                    href={`tel:+91${cleanPhone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                  <a
                    href={`sms:+91${cleanPhone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-700"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Message
                  </a>
                  <a
                    href={`https://wa.me/91${cleanPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                </>
              )}
              {staff.email && (
                <a
                  href={`mailto:${staff.email}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100"
                >
                  <Mail className="h-3.5 w-3.5" /> Email
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="text-[11px] font-mono text-slate-600 truncate">
                Personal Portal: {personalPortalUrl}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyPersonalLink()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                >
                  {linkCopied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  {linkCopied ? 'Copied!' : 'Copy Personal Link'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSharePersonalLink()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-slate-800 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  <Share2 className="h-3 w-3" /> Share
                </button>
                <DownloadAppButton compact />
              </div>
            </div>
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <Phone className="h-3 w-3 text-emerald-700" /> Employee Phone
              </div>
              <a
                href={`tel:${staff.phone}`}
                className="font-bold text-emerald-700 hover:underline mt-0.5 block tabular-nums"
              >
                {staff.phone}
              </a>
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <Smartphone className="h-3 w-3 text-sky-700" /> Mobile Device
              </div>
              <div className="font-bold text-[#0F172A] mt-0.5">
                {staff.mobileDeviceBrand} {staff.mobileDeviceModel}
              </div>
            </div>

            <div className="p-3 rounded-xl glass-accent-cyan">
              <div className="text-[11px] font-semibold text-sky-800 uppercase flex items-center gap-1">
                <Shield className="h-3 w-3" /> Caste &amp; Sub-Caste
              </div>
              <div className="font-bold text-[#0F172A] mt-0.5">
                {staff.caste || '—'}
                {staff.subCaste ? ` • ${staff.subCaste}` : ''}
              </div>
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-violet-700" /> Aadhaar Number
              </div>
              <div className="font-bold font-mono text-[#0F172A] mt-0.5 tabular-nums">
                {staff.aadhaar ? formatAadhaar(staff.aadhaar) : 'Not provided'}
              </div>
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <Phone className="h-3 w-3 text-amber-700" />{' '}
                {staff.guardianRelation || 'Father'} / Guardian Contact
              </div>
              {staff.guardianName && (
                <div className="text-xs font-bold text-[#0F172A] mt-0.5">{staff.guardianName}</div>
              )}
              {staff.fatherPhone ? (
                <a
                  href={`tel:${staff.fatherPhone}`}
                  className="font-bold text-[#0F172A] hover:underline mt-0.5 block tabular-nums"
                >
                  {staff.fatherPhone}
                </a>
              ) : (
                <div className="text-slate-500 mt-0.5">Not provided</div>
              )}
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <MapPin className="h-3 w-3 text-rose-700" /> Village / City &amp; Address
              </div>
              <div className="font-semibold text-[#0F172A] mt-0.5">{staff.villageCity || '—'}</div>
              {staff.address && <div className="text-xs text-slate-600 mt-0.5">{staff.address}</div>}
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <User className="h-3 w-3 text-violet-700" /> DOB &amp; Age
              </div>
              <div className="font-semibold text-[#0F172A] mt-0.5">
                {staff.dob ? `${formatReadableDate(staff.dob)} (${age ?? '—'} Years)` : 'Not provided'}
              </div>
            </div>

            <div className="p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <Heart className="h-3 w-3 text-rose-700" /> Marital Status &amp; Blood Group
              </div>
              <div className="font-semibold text-[#0F172A] mt-0.5">
                {staff.maritalStatus}
                {staff.bloodGroup ? ` • Blood: ${staff.bloodGroup}` : ''}
              </div>
            </div>

            <div className="sm:col-span-2 p-3 rounded-xl glass-subcard">
              <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                <GraduationCap className="h-3 w-3 text-sky-700" /> Education / Degree
              </div>
              <div className="font-semibold text-[#0F172A] mt-0.5">
                {staff.degreeStatus}
                {staff.courseSpecialization ? ` — ${staff.courseSpecialization}` : ''}
              </div>
            </div>

            <div className="sm:col-span-2 p-3 rounded-xl glass-subcard flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                  <CreditCard className="h-3 w-3 text-amber-700" /> UPI ID / Payment Details
                </div>
                <div className="font-semibold text-[#0F172A] mt-0.5">{staff.upiId || 'Not provided'}</div>
              </div>
              {staff.bloodGroup && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
                  <Droplets className="h-3 w-3" /> {staff.bloodGroup}
                </span>
              )}
            </div>

            {(staff.aadhaarFrontPhoto || staff.aadhaarBackPhoto) && (
              <div className="sm:col-span-2 p-3 rounded-xl glass-accent-violet space-y-2">
                <div className="text-[11px] font-bold text-violet-900 uppercase">
                  Aadhaar Card Photos (Click to Zoom)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {staff.aadhaarFrontPhoto && (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomDoc({
                          src: staff.aadhaarFrontPhoto,
                          title: `ID #${staff.id} — Aadhaar Front`,
                        })
                      }
                      className="group relative rounded-xl overflow-hidden border border-violet-200 bg-slate-100 aspect-video cursor-pointer"
                    >
                      <img
                        src={staff.aadhaarFrontPhoto}
                        alt="Aadhaar Front"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-bold">
                        Front
                      </span>
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center">
                        <ZoomIn className="h-5 w-5 text-white opacity-0 group-hover:opacity-100" />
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
                      className="group relative rounded-xl overflow-hidden border border-violet-200 bg-slate-100 aspect-video cursor-pointer"
                    >
                      <img
                        src={staff.aadhaarBackPhoto}
                        alt="Aadhaar Back"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-bold">
                        Back
                      </span>
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center">
                        <ZoomIn className="h-5 w-5 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {zoomDoc && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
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

import React from 'react';
import { StaffProfile } from '../types';
import { hexToSoftBg } from '../utils/colors';
import { formatEmployeeDisplayName, getInitials } from '../utils/format';

interface EmployeeBadgeProps {
  fullName: string;
  nickname: string;
  colorHex: string;
  staffProfile?: StaffProfile | null;
  staffId?: number | null;
  phone?: string;
  onOpenStaffProfile?: (staffId: number) => void;
  size?: 'sm' | 'md';
  extraTag?: React.ReactNode;
}

export const EmployeeBadge: React.FC<EmployeeBadgeProps> = ({
  fullName,
  nickname,
  colorHex,
  staffProfile,
  staffId,
  phone,
  onOpenStaffProfile,
  size = 'md',
  extraTag,
}) => {
  const effectiveId = staffProfile?.id ?? staffId ?? null;
  const facePhoto = staffProfile?.facePhoto || '';
  const displayName = formatEmployeeDisplayName(fullName, nickname);
  const avatarSize = size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm';
  const badgeHex = colorHex || '#0284C7';

  const handleProfileClick = (e: React.MouseEvent) => {
    if (effectiveId !== null && onOpenStaffProfile) {
      e.stopPropagation();
      onOpenStaffProfile(effectiveId);
    }
  };

  return (
    <div className="flex items-center gap-3 min-w-0">
      {facePhoto ? (
        <button
          type="button"
          onClick={handleProfileClick}
          disabled={!effectiveId || !onOpenStaffProfile}
          title={effectiveId ? `Open Staff Profile for ID #${effectiveId}` : displayName}
          className={`relative shrink-0 rounded-full overflow-hidden border-2 bg-slate-100 transition-transform ${
            effectiveId && onOpenStaffProfile ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
          } ${avatarSize}`}
          style={{
            borderColor: badgeHex,
          }}
        >
          <img
            src={facePhoto}
            alt={displayName}
            className="h-full w-full object-cover"
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleProfileClick}
          disabled={!effectiveId || !onOpenStaffProfile}
          title={effectiveId ? `Open Staff Profile for ID #${effectiveId}` : displayName}
          className={`shrink-0 rounded-full flex items-center justify-center font-bold border-2 transition-transform ${
            effectiveId && onOpenStaffProfile ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
          } ${avatarSize}`}
          style={{
            backgroundColor: hexToSoftBg(badgeHex, 0.2),
            borderColor: badgeHex,
            color: '#0f172a',
          }}
        >
          {getInitials(fullName, nickname)}
        </button>
      )}

      <div className="min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {effectiveId !== null && (
            <button
              type="button"
              onClick={handleProfileClick}
              disabled={!onOpenStaffProfile}
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-slate-100 border border-slate-300 text-[#0f172a] font-display ${
                onOpenStaffProfile ? 'hover:bg-slate-200 cursor-pointer' : ''
              }`}
              title={`View Staff ID #${effectiveId} Profile`}
            >
              ID #{effectiveId}
            </button>
          )}
          <span
            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-semibold truncate max-w-[240px] sm:max-w-[300px] border"
            style={{
              backgroundColor: hexToSoftBg(badgeHex, 0.18),
              borderColor: badgeHex,
              color: '#0f172a',
            }}
            title={displayName}
          >
            <span
              className="h-2.5 w-2.5 rounded-full mr-1.5 shrink-0 border border-black/15"
              style={{
                backgroundColor: badgeHex,
              }}
            />
            <span className="truncate">{displayName}</span>
          </span>
          {extraTag}
        </div>
        {phone && (
          <a
            href={`tel:${phone}`}
            onClick={(e) => e.stopPropagation()}
            className="text-xs text-slate-600 hover:text-sky-700 font-medium tabular-nums w-fit"
          >
            📞 {phone}
          </a>
        )}
      </div>
    </div>
  );
};

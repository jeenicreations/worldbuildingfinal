import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Clock,
  Coffee,
  MapPin,
  MessageCircle,
  Navigation,
  Radio,
  Settings,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { EmployeeBadge } from '../components/EmployeeBadge';
import {
  AppSettings,
  AttendanceRecord,
  AttendanceRosterEntry,
  StaffLiveRadarStatus,
  StaffProfile,
} from '../types';
import { getISTHourMinute, getTodayIST2026 } from '../utils/calendar2026';
import {
  buildOverdue11AmWhatsAppHref,
  hasAttendanceCheckIn,
  isAttendanceRecordPresent,
} from '../utils/format';
import { isOfficeGeofenceConfigured } from '../utils/gps';

interface OfficeRadarViewProps {
  staffProfiles: StaffProfile[];
  attendanceRoster: AttendanceRosterEntry[];
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  staffLiveRadar: Record<string, StaffLiveRadarStatus>;
  settings: AppSettings;
  onToggleBreak: (staffId: number, onBreak: boolean) => void;
  onOpenStaffProfile: (staffId: number) => void;
  onNavigateToSettings: () => void;
}

type RadarZone = 'inside' | 'break' | 'outside';

interface RadarRow {
  staff: StaffProfile;
  zone: RadarZone;
  record?: AttendanceRecord;
  radar?: StaffLiveRadarStatus;
  distanceMeters: number | null;
}

export const OfficeRadarView: React.FC<OfficeRadarViewProps> = ({
  staffProfiles,
  attendanceRoster,
  dailyAttendance,
  staffLiveRadar,
  settings,
  onToggleBreak,
  onOpenStaffProfile,
  onNavigateToSettings,
}) => {
  const todayIst = getTodayIST2026();
  const { hour, minute } = getISTHourMinute();
  const istMinutes = hour * 60 + minute;
  const isLunchWindow = istMinutes >= 12 * 60 + 30 && istMinutes <= 13 * 60;
  const isPast11Am = hour >= 11;
  const geofenceConfigured = isOfficeGeofenceConfigured(settings);

  const rows = useMemo<RadarRow[]>(() => {
    const rosterIds = new Set(
      attendanceRoster.filter((e) => e.status === 'active').map((e) => e.staffId)
    );
    const activeList = staffProfiles
      .filter((s) => s.status === 'active')
      .filter((s) => rosterIds.size === 0 || rosterIds.has(s.id) || Boolean(staffLiveRadar[String(s.id)]))
      .sort((a, b) => a.id - b.id);

    return activeList.map((staff) => {
      const key = String(staff.id);
      const record = dailyAttendance[key]?.[todayIst];
      const radar = staffLiveRadar[key];
      const checkedIn = Boolean(
        isAttendanceRecordPresent(record) &&
          !record?.checkOutTime &&
          !record?.checkOutPhoto
      );
      const checkedOut = Boolean(record?.checkOutPhoto || record?.checkOutTime);

      let zone: RadarZone = 'outside';
      if (radar?.onBreak || (checkedIn && isLunchWindow && !checkedOut)) {
        zone = 'break';
      } else if (checkedIn && !checkedOut && (radar ? radar.insideOffice : true)) {
        zone = 'inside';
      } else if (radar?.insideOffice && !checkedOut) {
        zone = 'inside';
      } else {
        zone = 'outside';
      }

      const distanceMeters =
        radar?.distanceMeters != null
          ? radar.distanceMeters
          : record?.checkOutGps?.distanceMeters ?? record?.checkInGps?.distanceMeters ?? null;

      return { staff, zone, record, radar, distanceMeters };
    });
  }, [staffProfiles, attendanceRoster, dailyAttendance, staffLiveRadar, todayIst, isLunchWindow]);

  const counts = useMemo(() => {
    let inside = 0;
    let onBreak = 0;
    let outside = 0;
    for (const r of rows) {
      if (r.zone === 'inside') inside++;
      else if (r.zone === 'break') onBreak++;
      else outside++;
    }
    return { inside, onBreak, outside };
  }, [rows]);

  return (
    <div className="space-y-5 pb-28">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight flex items-center gap-2">
            <Radio className="h-6 w-6 text-emerald-600" />
            Live Office Radar (GPS &amp; Break Monitor)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Real-time view of staff inside office geofence, on lunch break (12:30 PM – 1:00 PM IST), or checked out.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateToSettings}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Settings className="h-4 w-4 text-indigo-600" />
          Configure Office GPS
        </button>
      </div>

      {/* Geofence Status Banner */}
      <div
        className={`glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
          geofenceConfigured ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/80 border-amber-200'
        }`}
      >
        <div className="flex items-start gap-3">
          <MapPin
            className={`h-5 w-5 mt-0.5 shrink-0 ${
              geofenceConfigured ? 'text-emerald-600' : 'text-amber-600'
            }`}
          />
          <div>
            {geofenceConfigured ? (
              <>
                <div className="text-xs sm:text-sm font-bold text-[#0F172A]">
                  Dual-Branch Geofence Active &bull; Date: {todayIst}
                </div>
                {settings.officeLat != null && settings.officeLng != null && (
                  <div className="text-[11px] text-slate-700 tabular-nums mt-0.5">
                    <strong>{settings.officeLocationName || 'Branch 1'}:</strong>{' '}
                    {Number(settings.officeLat).toFixed(5)}, {Number(settings.officeLng).toFixed(5)}{' '}
                    ({settings.officeRadiusMeters || 100}m)
                  </div>
                )}
                {settings.branch2Lat != null && settings.branch2Lng != null && (
                  <div className="text-[11px] text-slate-700 tabular-nums mt-0.5">
                    <strong>{settings.branch2Name || 'Branch 2'}:</strong>{' '}
                    {Number(settings.branch2Lat).toFixed(5)}, {Number(settings.branch2Lng).toFixed(5)}{' '}
                    ({settings.branch2RadiusMeters || 100}m)
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="text-xs sm:text-sm font-bold text-amber-900">
                  Office GPS Coordinates Not Set Yet
                </div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  Go to Google Sheets &amp; GPS Settings and click &ldquo;Use My Current Location as Office&rdquo;
                  to lock employee check-ins to your office radius.
                </div>
              </>
            )}
          </div>
        </div>

        {isLunchWindow && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold shrink-0">
            <Coffee className="h-3.5 w-3.5" />
            Lunch Break Window Active (12:30 – 1:00 PM IST)
          </span>
        )}
      </div>

      {/* Live Radar Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="glass-card rounded-2xl p-4 bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              Inside Office
            </div>
            <div className="text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
              {counts.inside}
            </div>
          </div>
          <UserCheck className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="glass-card rounded-2xl p-4 bg-amber-50/70 border border-amber-200 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              On Break
            </div>
            <div className="text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
              {counts.onBreak}
            </div>
          </div>
          <Coffee className="h-8 w-8 text-amber-500 opacity-80" />
        </div>

        <div className="glass-card rounded-2xl p-4 bg-slate-100/80 border border-slate-300 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Outside Office / Left
            </div>
            <div className="text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
              {counts.outside}
            </div>
          </div>
          <UserX className="h-8 w-8 text-slate-500 opacity-80" />
        </div>
      </div>

      {/* Visual Radar Board */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            No active staff found. Add staff in Staff Personal Details or Staff Attendance first.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {rows.map(({ staff, zone, record, radar, distanceMeters }) => {
              const strictPresent = isAttendanceRecordPresent(record);
              const isOverdue11Am = isPast11Am && !hasAttendanceCheckIn(record) && !strictPresent;

              const dotClass =
                zone === 'inside'
                  ? 'bg-emerald-500 ring-4 ring-emerald-100'
                  : zone === 'break'
                    ? 'bg-amber-500 ring-4 ring-amber-100'
                    : 'bg-rose-500 ring-4 ring-rose-100';

              const statusLabel =
                zone === 'inside'
                  ? 'Inside Office (Check-Out Pending for P)'
                  : zone === 'break'
                    ? 'On Break'
                    : strictPresent
                      ? `Checked Out • P${distanceMeters != null ? ` (${distanceMeters}m away)` : ''}`
                      : isOverdue11Am
                        ? 'Overdue (No Check-In by 11 AM)'
                        : distanceMeters != null
                          ? `Outside Office — ${distanceMeters} meters away`
                          : 'Outside / Not Checked In';

              const badgeStyle =
                zone === 'inside'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : zone === 'break'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200';

              return (
                <div
                  key={staff.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                    <span
                      className={`h-3.5 w-3.5 rounded-full shrink-0 mt-1 sm:mt-0 ${dotClass}`}
                      title={statusLabel}
                    />
                    <EmployeeBadge
                      fullName={staff.fullName}
                      nickname={staff.nickname}
                      staffId={staff.id}
                      staffProfile={staff}
                      colorHex={staff.colorHex}
                      wrapName
                      extraTag={
                        <span className="text-[11px] font-semibold text-slate-600">
                          {staff.jobRole || 'Staff'}
                        </span>
                      }
                      onOpenStaffProfile={onOpenStaffProfile}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${badgeStyle}`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {statusLabel}
                    </span>

                    {distanceMeters != null && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums">
                        <Navigation className="h-3 w-3 text-indigo-600" />
                        {distanceMeters}m{radar?.branchLabel ? ` (${radar.branchLabel})` : ' from office'}
                      </span>
                    )}

                    {record?.checkInTime && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 tabular-nums">
                        <Clock className="h-3 w-3" />
                        In: {record.checkInTime}
                        {record.checkOutTime ? ` • Out: ${record.checkOutTime}` : ''}
                        {record.totalDuration ? ` (${record.totalDuration})` : ''}
                      </span>
                    )}

                    {isOverdue11Am && (
                      <a
                        href={buildOverdue11AmWhatsAppHref(staff)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send WhatsApp Enquiry
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleBreak(staff.id, !radar?.onBreak)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        radar?.onBreak
                          ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                          : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      {radar?.onBreak ? 'End Break' : 'Mark On Break'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

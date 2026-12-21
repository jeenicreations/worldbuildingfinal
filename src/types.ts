export type AccessRole = 'owner' | 'manager' | 'vault';
export type AttendanceStatus = 'Present' | 'Absent';
export type AttendanceCaptureMethod =
  | 'Manual Snap'
  | 'Auto Face Kiosk'
  | 'Owner Direct'
  | 'Owner GPS';

export interface OwnerProfile {
  photo: string; // Crisp portrait/square image data URL
  phone: string; // 10-digit or formatted phone number
  updatedAt?: number;
}

export interface OwnerLiveAttendanceRecord {
  date: string; // YYYY-MM-DD
  status: 'Live Location Recorded ✓';
  checkInTime?: string;
  checkInTimestamp?: string;
  checkInGps?: AttendanceGpsPing;
  checkOutTime?: string;
  checkOutTimestamp?: string;
  checkOutGps?: AttendanceGpsPing;
  totalDuration?: string;
  updatedAt?: number;
}

export type GuardianRelation = 'Father' | 'Mother' | 'Brother' | 'Husband' | 'Others';

export interface AttendanceGpsPing {
  lat: number;
  lng: number;
  accuracy?: number;
  distanceMeters: number;
  insideOffice: boolean;
  branchLabel?: string;
  recordedAt: string;
}

export interface StaffLiveRadarStatus {
  staffId: number;
  lat: number | null;
  lng: number | null;
  distanceMeters: number | null;
  insideOffice: boolean;
  branchLabel?: string;
  onBreak: boolean;
  updatedAt: number;
  updatedAtIso: string;
}

export interface AttendanceRecord {
  status: AttendanceStatus;
  checkInTime?: string; // e.g., '09:32 AM'
  checkInPhoto?: string; // Base64 JPEG (0.45 quality, max 200px)
  checkInTimestamp?: string; // ISO timestamp for accurate duration math
  checkInMethod?: AttendanceCaptureMethod;
  checkInGps?: AttendanceGpsPing;
  checkOutTime?: string; // e.g., '06:15 PM'
  checkOutPhoto?: string; // Base64 JPEG (0.45 quality, max 200px)
  checkOutTimestamp?: string; // ISO timestamp
  checkOutMethod?: AttendanceCaptureMethod;
  checkOutGps?: AttendanceGpsPing;
  totalDuration?: string; // e.g., '8h 43m'
  updatedAt?: number; // Epoch ms for record-level cloud merge
}

export type MaritalStatus = 'Unmarried' | 'Married';

export type DegreeStatus =
  | 'Degree Completed'
  | 'Degree Pursuing'
  | 'Intermediate (10+2)'
  | 'SSC (10th)'
  | 'Other';

export type NavSection =
  | 'daily-earnings'
  | 'daily-incentives'
  | 'editors-videos'
  | 'leads-vault'
  | 'staff-messages'
  | 'staff-attendance'
  | 'staff-working-data'
  | 'own-staff-attendance'
  | 'office-radar'
  | 'staff-details'
  | 'owner-details'
  | 'salary-payouts'
  | 'old-employees'
  | 'recently-deleted'
  | 'sheets-settings';

export interface StaffProfile {
  id: number; // Strictly sequential 1, 2, 3... never reused
  fullName: string;
  nickname: string;
  facePhoto: string; // Base64 data URL (compressed) or ''
  phone: string;
  email?: string;
  mobileDeviceBrand: string;
  mobileDeviceModel: string;
  caste: string;
  subCaste: string;
  aadhaar: string; // 12 digits
  aadhaarFrontPhoto: string; // Compressed JPEG Base64
  aadhaarBackPhoto: string; // Compressed JPEG Base64
  guardianRelation?: GuardianRelation;
  guardianName?: string;
  fatherPhone: string; // Guardian 10-digit Phone Number
  villageCity: string;
  address: string;
  dob: string; // YYYY-MM-DD
  maritalStatus: MaritalStatus;
  degreeStatus: DegreeStatus;
  courseSpecialization: string;
  joiningDate: string; // YYYY-MM-DD (2026)
  jobRole: string;
  bloodGroup: string;
  upiId: string;
  colorHex: string;
  status: 'active' | 'resigned';
  resignedDate?: string;
  resignedMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt?: number;
}

export interface EarningsEmployee {
  id: string; // Stable key e.g. 'er_1'
  fullName: string;
  nickname: string;
  staffId: number | null; // Optional link to StaffProfile.id
  phone: string;
  colorHex: string;
  status: 'active' | 'resigned';
  resignedDate?: string;
  resignedMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt?: number;
}

export type SpecialUnder20VideoType =
  | ''
  | 'Death Video'
  | 'Marriage Video'
  | 'Invitation Video'
  | 'Other';

export interface EditorDailyVideoDetail {
  visual: number;
  strong: number;
  modelVisual: number;
  total: number;
  specialType?: SpecialUnder20VideoType;
  specialNote?: string;
  updatedAt?: number;
}

export interface EditorProfile {
  id: string; // Stable key e.g. 'ed_1'
  fullName: string;
  nickname: string;
  staffId: number | null; // Optional link to StaffProfile.id
  phone: string;
  colorHex: string;
  status: 'active' | 'resigned';
  resignedDate?: string;
  resignedMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt?: number;
}

export interface AttendanceRosterEntry {
  staffId: number;
  addedAt: string;
  status: 'active' | 'resigned';
  resignedDate?: string;
  resignedMonth?: string;
  updatedAt?: number;
}

export interface SalaryPayout {
  id: string;
  employeeId: string; // EarningsEmployee.id
  date: string; // YYYY-MM-DD
  salaryForMonth?: string; // YYYY-MM e.g. '2026-12'
  amount: number;
  note: string;
  timestamp: string;
  updatedAt?: number;
}

export interface OldEmployeeRecord {
  archiveId: string;
  source: 'earnings' | 'staff' | 'attendance' | 'editors';
  employeeId: string;
  staffId: number | null;
  fullName: string;
  nickname: string;
  colorHex: string;
  resignedDate: string; // YYYY-MM-DD
  resignedMonth: string; // YYYY-MM
  updatedAt?: number;
  finalTotals: {
    earnings2026: number;
    incentives2026: number;
    combinedEarned2026: number;
    salaryTaken2026: number;
    remainingBalance: number;
    videos2026?: number;
    attendanceCounts?: {
      present: number;
      absent: number;
    };
  };
}

export type RecentlyDeletedCategory =
  | 'Daily Earning'
  | 'Daily Incentive'
  | 'Daily Video Count'
  | 'Editor'
  | 'Attendance Mark'
  | 'Salary Payout'
  | 'Earnings Employee'
  | 'Staff Profile'
  | 'Attendance Roster Entry'
  | 'Old Employee'
  | 'Editor Lead'
  | 'Staff Chat Message';

export interface EditorSubmittedLead {
  id: string;
  editorStaffId: number | null;
  editorId: string;
  editorName: string;
  date: string; // YYYY-MM-DD (IST)
  companyName: string;
  phone: string;
  address: string;
  category: string;
  rawText?: string;
  createdAt: string;
  updatedAt: number;
}

export interface StaffChatMessage {
  id: string;
  staffId: number;
  sender: 'staff' | 'owner';
  senderName: string;
  text?: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  photoDataUrl?: string;
  readByOwner: boolean;
  readByStaff: boolean;
  createdAt: string;
  updatedAt: number;
}

export interface RecentlyDeletedItem {
  deleteId: string;
  category: RecentlyDeletedCategory;
  deletedAt: string;
  recordDate?: string;
  label: string;
  amount?: number;
  originalData: Record<string, unknown>;
  updatedAt?: number;
  targetKey?: string;
}

export interface AppSettings {
  googleSheetsUrl: string;
  sheetTitle: string;
  lastSyncedAt: string | null;
  autoSyncEnabled: boolean;
  officeLat?: number | null;
  officeLng?: number | null;
  officeRadiusMeters?: number;
  officeLocationName?: string;
  branch2Lat?: number | null;
  branch2Lng?: number | null;
  branch2RadiusMeters?: number;
  branch2Name?: string;
  branch2Address?: string;
  settingsUpdatedAt?: number;
}

export interface AppDataStore {
  version: number;
  staffProfiles: StaffProfile[];
  earningsRoster: EarningsEmployee[];
  dailyEarnings: Record<string, Record<string, number>>;
  dailyEarningsUpdatedAt?: Record<string, Record<string, number>>;
  dailyIncentives: Record<string, Record<string, number>>;
  dailyIncentivesUpdatedAt?: Record<string, Record<string, number>>;
  editorsRoster: EditorProfile[];
  dailyVideos: Record<string, Record<string, number>>;
  dailyVideosUpdatedAt?: Record<string, Record<string, number>>;
  dailyVideoDetails?: Record<string, Record<string, EditorDailyVideoDetail>>;
  attendanceRoster: AttendanceRosterEntry[];
  dailyAttendance: Record<string, Record<string, AttendanceRecord>>;
  staffLiveRadar?: Record<string, StaffLiveRadarStatus>;
  salaryPayouts: SalaryPayout[];
  oldEmployees: OldEmployeeRecord[];
  recentlyDeleted: RecentlyDeletedItem[];
  ownerProfile?: OwnerProfile;
  ownerAttendance?: Record<string, OwnerLiveAttendanceRecord>;
  submittedLeads?: EditorSubmittedLead[];
  staffMessages?: StaffChatMessage[];
  tombstones?: Record<string, number>;
  idSequenceCounter: number;
  settings: AppSettings;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'not-configured';

export type DbSyncStatus =
  | 'checking'
  | 'synced'
  | 'syncing'
  | 'not-configured'
  | 'offline'
  | 'error';

import mongoose from 'mongoose';

const StaffProfileSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, index: true },
    fullName: { type: String, required: true },
    nickname: { type: String, required: true },
    facePhoto: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    mobileDeviceBrand: { type: String, default: '' },
    mobileDeviceModel: { type: String, default: '' },
    caste: { type: String, default: '' },
    subCaste: { type: String, default: '' },
    aadhaar: { type: String, default: '' },
    aadhaarFrontPhoto: { type: String, default: '' },
    aadhaarBackPhoto: { type: String, default: '' },
    guardianRelation: { type: String, default: 'Father' },
    guardianName: { type: String, default: '' },
    fatherPhone: { type: String, default: '' },
    villageCity: { type: String, default: '' },
    address: { type: String, default: '' },
    dob: { type: String, default: '' },
    maritalStatus: { type: String, default: 'Unmarried' },
    degreeStatus: { type: String, default: 'Degree Completed' },
    courseSpecialization: { type: String, default: '' },
    joiningDate: { type: String, default: '' },
    jobRole: { type: String, default: '' },
    bloodGroup: { type: String, default: '' },
    upiId: { type: String, default: '' },
    colorHex: { type: String, required: true },
    status: { type: String, enum: ['active', 'resigned'], default: 'active' },
    resignedDate: { type: String },
    resignedMonth: { type: String },
    createdAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'staff_profiles' }
);

const EarningsEmployeeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true },
    nickname: { type: String, required: true },
    staffId: { type: Number, default: null },
    phone: { type: String, default: '' },
    colorHex: { type: String, required: true },
    status: { type: String, enum: ['active', 'resigned'], default: 'active' },
    resignedDate: { type: String },
    resignedMonth: { type: String },
    createdAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'earnings_roster' }
);

const DailyEarningSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true },
    isoDate: { type: String, required: true },
    amount: { type: Number, required: true },
  },
  { versionKey: false, collection: 'daily_earnings' }
);
DailyEarningSchema.index({ employeeId: 1, isoDate: 1 }, { unique: true });

const DailyIncentiveSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true },
    isoDate: { type: String, required: true },
    amount: { type: Number, required: true },
  },
  { versionKey: false, collection: 'daily_incentives' }
);
DailyIncentiveSchema.index({ employeeId: 1, isoDate: 1 }, { unique: true });

const EditorProfileSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true },
    nickname: { type: String, required: true },
    staffId: { type: Number, default: null },
    phone: { type: String, default: '' },
    colorHex: { type: String, required: true },
    status: { type: String, enum: ['active', 'resigned'], default: 'active' },
    resignedDate: { type: String },
    resignedMonth: { type: String },
    createdAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'editors_roster' }
);

const DailyVideoSchema = new mongoose.Schema(
  {
    editorId: { type: String, required: true },
    isoDate: { type: String, required: true },
    count: { type: Number, required: true },
  },
  { versionKey: false, collection: 'daily_videos' }
);
DailyVideoSchema.index({ editorId: 1, isoDate: 1 }, { unique: true });

const AttendanceRosterSchema = new mongoose.Schema(
  {
    staffId: { type: Number, required: true, unique: true, index: true },
    addedAt: { type: String, required: true },
    status: { type: String, enum: ['active', 'resigned'], default: 'active' },
    resignedDate: { type: String },
    resignedMonth: { type: String },
  },
  { versionKey: false, collection: 'attendance_roster' }
);

const DailyAttendanceSchema = new mongoose.Schema(
  {
    staffId: { type: String, required: true },
    isoDate: { type: String, required: true },
    status: { type: String, enum: ['Present', 'Absent'], required: true },
    checkInTime: { type: String },
    checkInPhoto: { type: String },
    checkInTimestamp: { type: String },
    checkInMethod: { type: String },
    checkInGps: { type: mongoose.Schema.Types.Mixed },
    checkOutTime: { type: String },
    checkOutPhoto: { type: String },
    checkOutTimestamp: { type: String },
    checkOutMethod: { type: String },
    checkOutGps: { type: mongoose.Schema.Types.Mixed },
    totalDuration: { type: String },
  },
  { versionKey: false, collection: 'daily_attendance' }
);
DailyAttendanceSchema.index({ staffId: 1, isoDate: 1 }, { unique: true });

const SalaryPayoutSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, index: true },
    date: { type: String, required: true },
    salaryForMonth: { type: String },
    amount: { type: Number, required: true },
    note: { type: String, default: '' },
    timestamp: { type: String, required: true },
  },
  { versionKey: false, collection: 'salary_payouts' }
);

const OldEmployeeSchema = new mongoose.Schema(
  {
    archiveId: { type: String, required: true, unique: true, index: true },
    source: { type: String, enum: ['earnings', 'staff', 'attendance', 'editors'], required: true },
    employeeId: { type: String, required: true },
    staffId: { type: Number, default: null },
    fullName: { type: String, required: true },
    nickname: { type: String, required: true },
    colorHex: { type: String, required: true },
    resignedDate: { type: String, required: true },
    resignedMonth: { type: String, required: true },
    finalTotals: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { versionKey: false, collection: 'old_employees' }
);

const RecentlyDeletedSchema = new mongoose.Schema(
  {
    deleteId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true },
    deletedAt: { type: String, required: true },
    recordDate: { type: String },
    label: { type: String, required: true },
    amount: { type: Number },
    originalData: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { versionKey: false, collection: 'recently_deleted' }
);

const AppMetaSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    version: { type: Number, default: 1 },
    idSequenceCounter: { type: Number, default: 0 },
    settings: {
      googleSheetsUrl: { type: String, default: '' },
      sheetTitle: { type: String, default: 'WORLDBUILDING PAYMENTS - 2026 Earnings' },
      lastSyncedAt: { type: String, default: null },
      autoSyncEnabled: { type: Boolean, default: true },
      officeLat: { type: Number, default: null },
      officeLng: { type: Number, default: null },
      officeRadiusMeters: { type: Number, default: 100 },
      officeLocationName: { type: String, default: '' },
      settingsUpdatedAt: { type: Number, default: 0 },
    },
    staffLiveRadar: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedAt: { type: String },
  },
  { versionKey: false, collection: 'app_meta' }
);

export const StaffProfileModel =
  mongoose.models.StaffProfile || mongoose.model('StaffProfile', StaffProfileSchema);

export const EarningsEmployeeModel =
  mongoose.models.EarningsEmployee || mongoose.model('EarningsEmployee', EarningsEmployeeSchema);

export const DailyEarningModel =
  mongoose.models.DailyEarning || mongoose.model('DailyEarning', DailyEarningSchema);

export const DailyIncentiveModel =
  mongoose.models.DailyIncentive || mongoose.model('DailyIncentive', DailyIncentiveSchema);

export const EditorProfileModel =
  mongoose.models.EditorProfile || mongoose.model('EditorProfile', EditorProfileSchema);

export const DailyVideoModel =
  mongoose.models.DailyVideo || mongoose.model('DailyVideo', DailyVideoSchema);

export const AttendanceRosterModel =
  mongoose.models.AttendanceRoster || mongoose.model('AttendanceRoster', AttendanceRosterSchema);

export const DailyAttendanceModel =
  mongoose.models.DailyAttendance || mongoose.model('DailyAttendance', DailyAttendanceSchema);

export const SalaryPayoutModel =
  mongoose.models.SalaryPayout || mongoose.model('SalaryPayout', SalaryPayoutSchema);

export const OldEmployeeModel =
  mongoose.models.OldEmployee || mongoose.model('OldEmployee', OldEmployeeSchema);

export const RecentlyDeletedModel =
  mongoose.models.RecentlyDeleted || mongoose.model('RecentlyDeleted', RecentlyDeletedSchema);

export const AppMetaModel =
  mongoose.models.AppMeta || mongoose.model('AppMeta', AppMetaSchema);

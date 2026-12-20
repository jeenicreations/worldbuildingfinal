import React, { useEffect, useState } from 'react';
import { ArrowLeft, Camera, CreditCard, Shield, Smartphone, Upload, X, ZoomIn } from 'lucide-react';
import { DegreeStatus, GuardianRelation, MaritalStatus, StaffProfile } from '../types';
import { calculateAgeFromDOB, formatReadableDate, getTodayIST2026 } from '../utils/calendar2026';
import { cleanDigits, formatAadhaar } from '../utils/format';
import { compressDocumentPhoto, compressFacePhoto } from '../utils/image';
import { playSuccessChime, playTapSound } from '../utils/sound';
import { ModernDatePicker } from './ModernDatePicker';

const MOBILE_BRAND_PRESETS = [
  'iPhone',
  'Samsung',
  'Redmi',
  'Vivo',
  'Realme',
  'OnePlus',
  'Oppo',
  'Motorola',
  'Nothing',
  'Other',
];

const CASTE_PRESETS = ['OC', 'BC-A', 'BC-B', 'BC-C', 'BC-D', 'BC-E', 'SC', 'ST'];
const GUARDIAN_RELATIONS: GuardianRelation[] = ['Father', 'Mother', 'Brother', 'Husband', 'Others'];
const ROLE_PRESETS = ['Telecaller', 'Editor', 'CEO', 'Manager', 'Staff', 'Supervisor'];

const DEGREE_OPTIONS: DegreeStatus[] = [
  'Degree Completed',
  'Degree Pursuing',
  'Intermediate (10+2)',
  'SSC (10th)',
  'Other',
];

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

interface StaffProfileFormModalProps {
  isOpen: boolean;
  nextAutoId: number;
  editingStaff?: StaffProfile | null;
  onClose: () => void;
  onSave: (
    data: Omit<StaffProfile, 'id' | 'colorHex' | 'status' | 'createdAt'>,
    editingId?: number
  ) => { ok: boolean; error?: string };
}

export const StaffProfileFormModal: React.FC<StaffProfileFormModalProps> = ({
  isOpen,
  nextAutoId,
  editingStaff,
  onClose,
  onSave,
}) => {
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [facePhoto, setFacePhoto] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [mobileDeviceBrand, setMobileDeviceBrand] = useState('Samsung');
  const [mobileDeviceModel, setMobileDeviceModel] = useState('');
  const [caste, setCaste] = useState('');
  const [subCaste, setSubCaste] = useState('');
  const [aadhaar, setAadhaar] = useState('');
  const [aadhaarFrontPhoto, setAadhaarFrontPhoto] = useState('');
  const [aadhaarBackPhoto, setAadhaarBackPhoto] = useState('');
  const [zoomDocPhoto, setZoomDocPhoto] = useState<{ src: string; title: string } | null>(null);
  const [guardianRelation, setGuardianRelation] = useState<GuardianRelation>('Father');
  const [guardianName, setGuardianName] = useState('');
  const [fatherPhone, setFatherPhone] = useState('');
  const [villageCity, setVillageCity] = useState('');
  const [address, setAddress] = useState('');
  const [dob, setDob] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>('Unmarried');
  const [degreeStatus, setDegreeStatus] = useState<DegreeStatus>('Degree Completed');
  const [courseSpecialization, setCourseSpecialization] = useState('');
  const [joiningDate, setJoiningDate] = useState(getTodayIST2026());
  const [jobRole, setJobRole] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [upiId, setUpiId] = useState('');
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingStaff) {
      setFullName(editingStaff.fullName);
      setNickname(editingStaff.nickname);
      setFacePhoto(editingStaff.facePhoto);
      setPhone(editingStaff.phone);
      setEmail(editingStaff.email || '');
      setMobileDeviceBrand(editingStaff.mobileDeviceBrand || 'Samsung');
      setMobileDeviceModel(editingStaff.mobileDeviceModel || '');
      setCaste(editingStaff.caste || '');
      setSubCaste(editingStaff.subCaste || '');
      setAadhaar(editingStaff.aadhaar);
      setAadhaarFrontPhoto(editingStaff.aadhaarFrontPhoto || '');
      setAadhaarBackPhoto(editingStaff.aadhaarBackPhoto || '');
      setGuardianRelation(editingStaff.guardianRelation || 'Father');
      setGuardianName(editingStaff.guardianName || '');
      setFatherPhone(editingStaff.fatherPhone);
      setVillageCity(editingStaff.villageCity);
      setAddress(editingStaff.address);
      setDob(editingStaff.dob);
      setMaritalStatus(editingStaff.maritalStatus);
      setDegreeStatus(editingStaff.degreeStatus);
      setCourseSpecialization(editingStaff.courseSpecialization);
      setJoiningDate(editingStaff.joiningDate || getTodayIST2026());
      setJobRole(editingStaff.jobRole);
      setBloodGroup(editingStaff.bloodGroup);
      setUpiId(editingStaff.upiId);
    } else {
      setFullName('');
      setNickname('');
      setFacePhoto('');
      setPhone('');
      setEmail('');
      setMobileDeviceBrand('Samsung');
      setMobileDeviceModel('');
      setCaste('');
      setSubCaste('');
      setAadhaar('');
      setAadhaarFrontPhoto('');
      setAadhaarBackPhoto('');
      setGuardianRelation('Father');
      setGuardianName('');
      setFatherPhone('');
      setVillageCity('');
      setAddress('');
      setDob('');
      setMaritalStatus('Unmarried');
      setDegreeStatus('Degree Completed');
      setCourseSpecialization('');
      setJoiningDate(getTodayIST2026());
      setJobRole('');
      setBloodGroup('');
      setUpiId('');
    }
    setError('');
  }, [isOpen, editingStaff]);

  if (!isOpen) return null;

  const calculatedAge = calculateAgeFromDOB(dob);
  const displayId = editingStaff ? editingStaff.id : nextAutoId;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setPhotoBusy(true);
    try {
      const compressed = await compressFacePhoto(file);
      setFacePhoto(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleAadhaarDocUpload = async (
    side: 'front' | 'back',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setPhotoBusy(true);
    try {
      const compressed = await compressDocumentPhoto(file);
      if (side === 'front') setAadhaarFrontPhoto(compressed);
      else setAadhaarBackPhoto(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process Aadhaar image.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim() || !nickname.trim()) {
      setError('Full Name and Nickname are required.');
      return;
    }
    if (phone.length !== 10) {
      setError('Employee Phone Number must be exactly 10 digits.');
      return;
    }
    if (!mobileDeviceBrand.trim() || !mobileDeviceModel.trim()) {
      setError('Mobile Device Brand & Model is required (e.g., Samsung Galaxy A54).');
      return;
    }
    if (!caste.trim() || !subCaste.trim()) {
      setError('Both Caste and Sub-Caste fields are mandatory.');
      return;
    }
    if (aadhaar && aadhaar.length !== 12) {
      setError('Aadhaar Number must be exactly 12 digits.');
      return;
    }
    if (!aadhaarFrontPhoto || !aadhaarBackPhoto) {
      setError('Both Aadhaar Card Front Side Photo and Back Side Photo are mandatory.');
      return;
    }
    if (fatherPhone && fatherPhone.length !== 10) {
      setError('Guardian Phone Number must be 10 digits.');
      return;
    }

    const res = onSave(
      {
        fullName: fullName.trim(),
        nickname: nickname.trim(),
        facePhoto,
        phone,
        email: email.trim(),
        mobileDeviceBrand: mobileDeviceBrand.trim(),
        mobileDeviceModel: mobileDeviceModel.trim(),
        caste: caste.trim(),
        subCaste: subCaste.trim(),
        aadhaar,
        aadhaarFrontPhoto,
        aadhaarBackPhoto,
        guardianRelation,
        guardianName: guardianName.trim(),
        fatherPhone,
        villageCity: villageCity.trim(),
        address: address.trim(),
        dob,
        maritalStatus,
        degreeStatus,
        courseSpecialization: courseSpecialization.trim(),
        joiningDate,
        jobRole: jobRole.trim(),
        bloodGroup,
        upiId: upiId.trim(),
      },
      editingStaff?.id
    );

    if (!res.ok) {
      setError(res.error || 'Could not save staff profile.');
      return;
    }
    playSuccessChime();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header with Auto-Assigned Unique Sequential ID */}
        <div className="px-6 py-4 bg-violet-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-extrabold bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <span className="px-3 py-1 rounded-full bg-violet-100 border border-violet-200 text-violet-800 text-xs font-bold tracking-wider shrink-0 font-display">
              ID #{displayId} {editingStaff ? '(LOCKED)' : '(AUTO)'}
            </span>
            <h3 className="font-display font-bold text-[#0F172A] text-sm sm:text-base truncate">
              {editingStaff ? 'EDIT STAFF PERSONAL DETAILS' : 'ADD NEW STAFF MEMBER'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Photo + Basic Identity */}
          <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center p-4 rounded-2xl glass-subcard">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 rounded-full border-2 border-sky-300 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                {facePhoto ? (
                  <img src={facePhoto} alt="Staff Face" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-7 w-7 text-sky-700" />
                )}
              </div>
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {photoBusy ? 'Processing...' : facePhoto ? 'Change Face Photo' : 'Upload Face Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {facePhoto && (
                  <button
                    type="button"
                    onClick={() => setFacePhoto('')}
                    className="block text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    Remove photo
                  </button>
                )}
                <p className="text-[11px] text-slate-600">
                  Photo only (JPEG, PNG, WebP). Auto-used for Auto Face-Scan Kiosk recognition.
                </p>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Anjali Sharma"
                  className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nickname *
                </label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g., Anju"
                  className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>
            </div>
          </div>

          {/* Contact, Mobile Device, Caste & Sub-Caste & Aadhaar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Employee Phone Number (10 digits) *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(cleanDigits(e.target.value, 10))}
                placeholder="9876543210"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address (for Quick Email Action)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., staff@worldbuilding.in"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Aadhaar Number (12 digits)
              </label>
              <input
                type="text"
                value={formatAadhaar(aadhaar)}
                onChange={(e) => setAadhaar(cleanDigits(e.target.value, 12))}
                placeholder="XXXX XXXX XXXX"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm tabular-nums font-mono"
              />
            </div>

            {/* Mandatory Caste & Sub-Caste Fields */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl glass-accent-cyan space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                  <Shield className="h-3.5 w-3.5" />
                  Caste &amp; Sub-Caste Details (Mandatory) *
                </div>
                <span className="text-[11px] text-slate-600">
                  Select quick preset or type custom caste
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CASTE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCaste(preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      caste.trim().toUpperCase() === preset
                        ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Caste Category / Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={caste}
                    onChange={(e) => setCaste(e.target.value)}
                    placeholder="e.g., OC, BC-B, SC, ST or Custom"
                    className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Sub-Caste *
                  </label>
                  <input
                    type="text"
                    required
                    value={subCaste}
                    onChange={(e) => setSubCaste(e.target.value)}
                    placeholder="Enter specific sub-caste"
                    className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Mandatory Aadhaar Card Front & Back Side Photo Uploads */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl glass-accent-violet space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-violet-900">
                  <CreditCard className="h-3.5 w-3.5" />
                  Aadhaar Card Photos (Front &amp; Back Mandatory) *
                </div>
                <span className="text-[11px] font-medium text-slate-600">
                  Auto-compressed for cloud sync
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Front Side */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-3">
                  {aadhaarFrontPhoto ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomDocPhoto({
                          src: aadhaarFrontPhoto,
                          title: 'Aadhaar Card — Front Side',
                        })
                      }
                      className="relative h-16 w-24 rounded-lg overflow-hidden border border-violet-300 shrink-0 group cursor-pointer"
                    >
                      <img
                        src={aadhaarFrontPhoto}
                        alt="Aadhaar Front"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center">
                        <ZoomIn className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  ) : (
                    <div className="h-16 w-24 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[10px] font-semibold text-slate-500 shrink-0 text-center px-1">
                      Front Side
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-bold text-[#0F172A]">
                      1. Aadhaar Front Side *
                    </div>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 cursor-pointer">
                      <Upload className="h-3 w-3" />
                      {aadhaarFrontPhoto ? 'Replace Front' : 'Upload Front'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleAadhaarDocUpload('front', e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Back Side */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-3">
                  {aadhaarBackPhoto ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomDocPhoto({
                          src: aadhaarBackPhoto,
                          title: 'Aadhaar Card — Back Side',
                        })
                      }
                      className="relative h-16 w-24 rounded-lg overflow-hidden border border-violet-300 shrink-0 group cursor-pointer"
                    >
                      <img
                        src={aadhaarBackPhoto}
                        alt="Aadhaar Back"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center">
                        <ZoomIn className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  ) : (
                    <div className="h-16 w-24 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[10px] font-semibold text-slate-500 shrink-0 text-center px-1">
                      Back Side
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-bold text-[#0F172A]">
                      2. Aadhaar Back Side *
                    </div>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 cursor-pointer">
                      <Upload className="h-3 w-3" />
                      {aadhaarBackPhoto ? 'Replace Back' : 'Upload Back'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleAadhaarDocUpload('back', e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Required Mobile Device Brand & Model */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl glass-subcard space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                <Smartphone className="h-3.5 w-3.5 text-sky-700" />
                Mobile Device (Brand &amp; Model) *
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MOBILE_BRAND_PRESETS.map((brand) => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setMobileDeviceBrand(brand)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                      mobileDeviceBrand === brand
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={mobileDeviceBrand}
                  onChange={(e) => setMobileDeviceBrand(e.target.value)}
                  placeholder="Brand (e.g., Samsung, iPhone, Redmi)"
                  className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                />
                <input
                  type="text"
                  required
                  value={mobileDeviceModel}
                  onChange={(e) => setMobileDeviceModel(e.target.value)}
                  placeholder="Model (e.g., Galaxy A54, Note 13, 15)"
                  className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Flexible Guardian / Family Contact Details */}
            <div className="sm:col-span-2 p-3.5 rounded-2xl glass-subcard space-y-2.5">
              <div className="text-xs font-bold text-[#0F172A]">
                Family / Guardian Contact Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Relation Type
                  </label>
                  <select
                    value={guardianRelation}
                    onChange={(e) => setGuardianRelation(e.target.value as GuardianRelation)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                  >
                    {GUARDIAN_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {guardianRelation} / Guardian Name
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder={`Enter ${guardianRelation}'s name`}
                    className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Guardian 10-Digit Phone Number
                  </label>
                  <input
                    type="tel"
                    value={fatherPhone}
                    onChange={(e) => setFatherPhone(cleanDigits(e.target.value, 10))}
                    placeholder="10-digit emergency number"
                    className="glass-input w-full px-3 py-2 rounded-xl text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Village / Town / City Name
              </label>
              <input
                type="text"
                value={villageCity}
                onChange={(e) => setVillageCity(e.target.value)}
                placeholder="e.g., Vijayawada"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Job Role / Designation
              </label>
              <div className="flex flex-wrap gap-1 mb-1.5">
                {ROLE_PRESETS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setJobRole(r)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                      jobRole.toLowerCase() === r.toLowerCase()
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value)}
                placeholder="e.g., Telecaller, Editor, Staff"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Residential Address (Optional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Door no, Street, Mandal, District, Pincode"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          {/* Upgraded Modern White Card Date Pickers + Marital & Education */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ModernDatePicker
              label="Date of Birth (DOB)"
              value={dob}
              onChange={setDob}
              minYear={1955}
              maxYear={2015}
              defaultOpenYear={2002}
              badgeText={calculatedAge !== null ? `Age: ${calculatedAge} Years` : null}
              placeholder="Choose Date of Birth..."
              accent="violet"
            />

            <ModernDatePicker
              label="Date of Joining (2026)"
              value={joiningDate}
              onChange={setJoiningDate}
              minYear={2026}
              maxYear={2026}
              defaultOpenYear={2026}
              badgeText={joiningDate ? `Joined: ${formatReadableDate(joiningDate)}` : null}
              placeholder="Choose Joining Date..."
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Marital Status
              </label>
              <select
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              >
                <option value="Unmarried">Unmarried</option>
                <option value="Married">Married</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Education / Degree Status
              </label>
              <select
                value={degreeStatus}
                onChange={(e) => setDegreeStatus(e.target.value as DegreeStatus)}
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              >
                {DEGREE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course / Specialization
              </label>
              <input
                type="text"
                value={courseSpecialization}
                onChange={(e) => setCourseSpecialization(e.target.value)}
                placeholder="e.g., B.Com, B.Tech, MPC"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              >
                <option value="">Select...</option>
                {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI ID / Payment Details
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g., 9876543210@ybl or GPay / PhonePe"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-sound="custom"
              className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
            >
              {editingStaff ? `Save Changes (ID #${displayId})` : `Create Staff (ID #${displayId})`}
            </button>
          </div>
        </form>
      </div>

      {/* Aadhaar Document Photo Zoom Modal */}
      {zoomDocPhoto && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setZoomDocPhoto(null)}
        >
          <div
            className="glass-panel-dark rounded-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-bold text-[#0F172A] text-sm">{zoomDocPhoto.title}</h4>
              <button
                type="button"
                onClick={() => setZoomDocPhoto(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100">
              <img
                src={zoomDocPhoto.src}
                alt={zoomDocPhoto.title}
                className="w-full max-h-[70vh] object-contain rounded-xl mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

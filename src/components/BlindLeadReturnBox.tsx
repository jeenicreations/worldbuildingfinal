import React, { useState } from 'react';
import { CheckCircle2, Lock, MapPin, Send, Sparkles } from 'lucide-react';
import { getTodayIST2026 } from '../utils/calendar2026';
import { playAlertTone, playSuccessChime } from '../utils/sound';

interface BlindLeadReturnBoxProps {
  editorId: string;
  editorStaffId: number | null;
  editorName: string;
  submittedTodayCount: number;
  onSubmitLead: (input: {
    editorId: string;
    editorStaffId: number | null;
    editorName: string;
    date: string;
    companyName: string;
    phone: string;
    address: string;
    category: string;
    rawText?: string;
  }) => { ok: boolean; error?: string };
}

/**
 * Parses raw text copied from Google Maps into structured Company, Phone, Address, Category.
 */
function parseGoogleMapsPaste(raw: string): {
  companyName: string;
  phone: string;
  address: string;
  category: string;
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const phoneMatch = raw.match(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|0\d{2,4}[\s-]?\d{6,8}/);
  const phone = phoneMatch ? phoneMatch[0].replace(/\s+/g, '') : '';
  const companyName = lines[0] || '';
  const nonPhoneLines = lines.slice(1).filter((l) => !phone || !l.includes(phoneMatch?.[0] || '___'));
  const category =
    nonPhoneLines.find((l) => l.length < 40 && !/\d{5,}|road|street|nagar|colony|ongole|pin/i.test(l)) ||
    '';
  const address = nonPhoneLines.filter((l) => l !== category).join(', ');
  return { companyName, phone, address, category };
}

export const BlindLeadReturnBox: React.FC<BlindLeadReturnBoxProps> = ({
  editorId,
  editorStaffId,
  editorName,
  submittedTodayCount,
  onSubmitLead,
}) => {
  const [rawPaste, setRawPaste] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAutoParse = () => {
    if (!rawPaste.trim()) return;
    const parsed = parseGoogleMapsPaste(rawPaste);
    if (parsed.companyName) setCompanyName(parsed.companyName);
    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.address) setAddress(parsed.address);
    if (parsed.category) setCategory(parsed.category);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = onSubmitLead({
      editorId,
      editorStaffId,
      editorName,
      date: getTodayIST2026(),
      companyName,
      phone,
      address,
      category,
      rawText: rawPaste,
    });
    if (!res.ok) {
      playAlertTone();
      setErrorMsg(res.error || 'Please enter business lead details.');
      return;
    }

    // Strict Blind Submission: wipe every input box & reveal zero submitted lead records
    setRawPaste('');
    setCompanyName('');
    setPhone('');
    setAddress('');
    setCategory('');
    playSuccessChime();
    setStatusMsg('Submitted ✓ Safely transferred to Owner Lead Vault.');
    window.setTimeout(() => setStatusMsg(''), 4000);
  };

  return (
    <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0D0D0D] flex items-center gap-1.5">
              Return Box (Google Maps Leads)
              <Lock className="h-3.5 w-3.5 text-neutral-500" />
            </h3>
            <p className="text-[11px] text-neutral-500 font-semibold">
              Blind submission: entries clear immediately on Submit and go directly to the Owner Vault.
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Submitted Today: {submittedTodayCount}
        </span>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Optional Google Maps Copy-Paste Box */}
        <div className="p-3 rounded-2xl bg-[#F8F9FA] border border-gray-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
              Quick Paste from Google Maps (Optional)
            </label>
            <button
              type="button"
              onClick={handleAutoParse}
              disabled={!rawPaste.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0D0D0D] text-white text-[10px] font-bold disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-3 w-3" /> Auto-Fill Fields
            </button>
          </div>
          <textarea
            rows={2}
            value={rawPaste}
            onChange={(e) => setRawPaste(e.target.value)}
            placeholder="Paste copied Google Maps business info (e.g. Ongole Jewellery Shops, Phone, Address)..."
            className="glass-input w-full px-3 py-2 rounded-xl text-xs"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-neutral-600 mb-1">
              Company / Shop Name *
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., Sri Lakshmi Jewellers"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-neutral-600 mb-1">
              Phone / WhatsApp Number *
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g., 9876543210"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-neutral-600 mb-1">
              Address / Area
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g., Trunk Road, Ongole"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-neutral-600 mb-1">
              Product / Service Category
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g., Jewellery / Real Estate / Boutique"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs sm:text-sm font-extrabold hover:bg-neutral-800 cursor-pointer shadow-xs"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Lead
          </button>
        </div>
      </form>
    </div>
  );
};

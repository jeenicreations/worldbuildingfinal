import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Trash2,
} from 'lucide-react';
import { AccessRole, EditorSubmittedLead } from '../types';
import { formatDateTimeIST, formatReadableDate } from '../utils/calendar2026';
import { cleanDigits } from '../utils/format';
import { playSuccessChime } from '../utils/sound';
import { GOOGLE_DATA_SECTORS } from './GoogleDataPortalView';

interface OwnerLeadsVaultViewProps {
  leads: EditorSubmittedLead[];
  accessRole?: AccessRole;
  onDeleteLead?: (lead: EditorSubmittedLead) => void;
}

function escapeCsvCell(val: string): string {
  const s = (val || '').replace(/"/g, '""');
  return `"${s}"`;
}

export const OwnerLeadsVaultView: React.FC<OwnerLeadsVaultViewProps> = ({
  leads,
  accessRole = 'owner',
  onDeleteLead,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [editorFilter, setEditorFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [copiedSectorKey, setCopiedSectorKey] = useState<string | null>(null);

  const editorNames = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) set.add(l.editorName);
    return Array.from(set).sort();
  }, [leads]);

  const sectorList = useMemo(() => {
    const set = new Set<string>(GOOGLE_DATA_SECTORS);
    for (const l of leads) {
      if (l.category && l.category.trim()) set.add(l.category.trim());
    }
    return Array.from(set);
  }, [leads]);

  const sectorCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of leads) {
      const key = (l.category || 'Other').trim();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => (sectorFilter === 'ALL' ? true : (l.category || 'Other').trim() === sectorFilter))
      .filter((l) => (!dateFilter ? true : l.date === dateFilter))
      .filter((l) => (!editorFilter ? true : l.editorName === editorFilter))
      .filter((l) => {
        if (!q) return true;
        return (
          l.companyName.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.address.toLowerCase().includes(q) ||
          l.category.toLowerCase().includes(q) ||
          (l.rawText || '').toLowerCase().includes(q) ||
          l.editorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [leads, sectorFilter, search, dateFilter, editorFilter]);

  const handleCopyList = async (items: EditorSubmittedLead[], key: string) => {
    if (items.length === 0) return;
    const formatted = items
      .map((lead, idx) => {
        const num = idx + 1;
        const mainText = lead.rawText?.trim()
          ? lead.rawText.trim().replace(/\s+/g, ' ')
          : `${lead.companyName} | ${lead.phone} | ${lead.address}`;
        return `${num}. ${mainText}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(formatted);
    } catch {
      window.prompt('Copy Google Data Leads:', formatted);
    }
    playSuccessChime();
    setCopiedSectorKey(key);
    window.setTimeout(() => setCopiedSectorKey((prev) => (prev === key ? null : prev)), 2500);
  };

  const handleExportCsv = () => {
    const headers = [
      '#',
      'Sector',
      'Date',
      'Editor ID',
      'Editor Name',
      'Company Name',
      'Phone / WhatsApp',
      'Address',
      'Submitted At',
    ];
    const rows = filtered.map((l, idx) => [
      String(idx + 1),
      l.category,
      l.date,
      l.editorStaffId ? `ID #${l.editorStaffId}` : l.editorId,
      l.editorName,
      l.companyName,
      l.phone,
      l.address,
      formatDateTimeIST(l.createdAt),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WORLDBUILDING_GOOGLE_DATA_${sectorFilter}_${dateFilter || '2026'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
            <Lock className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              GOOGLE DATA LEADS VAULT (BY SECTOR)
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 mt-0.5">
              Collected blindly from Editors&rsquo; Google Data notepad &amp; Return Box. Organized by Sector with numbered rows and 1-click Copy All.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyList(filtered, 'TABLE_ALL')}
            disabled={filtered.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#16A34A] text-white text-xs sm:text-sm font-bold hover:bg-green-700 disabled:opacity-40 cursor-pointer"
          >
            {copiedSectorKey === 'TABLE_ALL' ? (
              <>
                <Check className="h-4 w-4" />
                Copied All ✓
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy All ({filtered.length})
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs sm:text-sm font-bold hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Sector Selector Pills + One-Click Copy All Next to Each Sector */}
      <div className="rounded-2xl bg-white border border-gray-200 p-4 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500">
          Select Sector &amp; One-Click Copy All
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex items-center rounded-full border border-gray-200 overflow-hidden bg-[#F8F9FA]">
            <button
              type="button"
              onClick={() => setSectorFilter('ALL')}
              className={`px-3.5 py-1.5 text-xs font-extrabold cursor-pointer transition-all ${
                sectorFilter === 'ALL'
                  ? 'bg-[#0D0D0D] text-white'
                  : 'text-[#0D0D0D] hover:bg-gray-100'
              }`}
            >
              All Sectors ({leads.length})
            </button>
          </div>

          {sectorList.map((sector) => {
            const count = sectorCounts.get(sector) || 0;
            const sectorItems = leads.filter((l) => (l.category || 'Other').trim() === sector);
            const active = sectorFilter === sector;
            return (
              <div
                key={sector}
                className={`inline-flex items-center rounded-full border overflow-hidden ${
                  active ? 'border-[#0D0D0D] bg-[#0D0D0D]' : 'border-gray-200 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSectorFilter(sector)}
                  className={`px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-all ${
                    active ? 'text-white' : 'text-[#0D0D0D] hover:bg-gray-50'
                  }`}
                >
                  {sector} ({count})
                </button>
                <button
                  type="button"
                  disabled={count === 0}
                  onClick={() => void handleCopyList(sectorItems, sector)}
                  title={`Copy All ${sector} Leads`}
                  className={`px-2.5 py-1.5 text-[11px] font-bold border-l inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 ${
                    active
                      ? 'border-white/20 text-emerald-300 hover:bg-white/10'
                      : 'border-gray-200 text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100'
                  }`}
                >
                  {copiedSectorKey === sector ? (
                    <>
                      <Check className="h-3 w-3" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy All
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-gray-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Company, Phone, Address, Sector..."
            className="glass-input w-full pl-10 pr-3 py-2 rounded-full text-xs sm:text-sm"
          />
        </div>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="glass-input w-full px-3.5 py-2 rounded-full text-xs sm:text-sm"
        />

        <select
          value={editorFilter}
          onChange={(e) => setEditorFilter(e.target.value)}
          className="glass-input w-full px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold"
        >
          <option value="">All Editors ({leads.length} Leads)</option>
          {editorNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Numbered Rows Table (1, 2, 3, 4, 5, 6...) */}
      <div className="rounded-3xl bg-white border border-gray-200 overflow-hidden shadow-xs">
        <div className="px-4 py-3 bg-[#F8F9FA] border-b border-gray-200 flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#0D0D0D]">
            {sectorFilter === 'ALL' ? 'All Sectors' : sectorFilter} ({filtered.length} Leads)
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => void handleCopyList(filtered, 'HEADER_COPY')}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-[#0D0D0D] text-white hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
          >
            {copiedSectorKey === 'HEADER_COPY' ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Copied All ✓
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy All
              </>
            )}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
                <th className="px-3 py-3 w-12 text-center">#</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Editor</th>
                <th className="px-4 py-3">Company / Data</th>
                <th className="px-4 py-3">Phone / WhatsApp</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Sector</th>
                {accessRole === 'owner' && onDeleteLead && (
                  <th className="px-4 py-3 text-right">Action</th>
                )}
              </tr>
            </thead>
            {filtered.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={accessRole === 'owner' && onDeleteLead ? 8 : 7} className="p-10 text-center">
                    <MapPin className="h-7 w-7 text-neutral-300 mx-auto mb-1.5" />
                    <p className="text-sm font-bold text-[#0D0D0D]">
                      No Google Data leads submitted for this filter yet.
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Leads submitted from the Editors Google Data notepad or Return Box appear here automatically.
                    </p>
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-gray-200">
                {filtered.map((lead, index) => {
                  const cleanPhone = cleanDigits(lead.phone || '', 10);
                  return (
                    <tr key={lead.id} className="hover:bg-[#F8F9FA] transition-colors">
                      <td className="px-3 py-3 text-center font-extrabold tabular-nums text-neutral-500">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-neutral-700 tabular-nums whitespace-nowrap">
                        {formatReadableDate(lead.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-[#0D0D0D]">
                          {lead.editorStaffId ? `ID #${lead.editorStaffId} • ` : ''}
                          {lead.editorName}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#0D0D0D]">
                        {lead.companyName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold tabular-nums text-[#0D0D0D]">
                            {lead.phone}
                          </span>
                          {cleanPhone.length === 10 && (
                            <>
                              <a
                                href={`tel:${cleanPhone}`}
                                className="p-1 rounded-full bg-gray-100 text-[#0D0D0D] hover:bg-gray-200"
                                title="Call"
                              >
                                <Phone className="h-3 w-3" />
                              </a>
                              <a
                                href={`https://wa.me/91${cleanPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                title="WhatsApp"
                              >
                                <MessageCircle className="h-3 w-3" />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-neutral-600 max-w-xs">{lead.address}</td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-[#DC2626] border border-red-200 text-[11px] font-bold">
                          {lead.category}
                        </span>
                      </td>
                      {accessRole === 'owner' && onDeleteLead && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteLead(lead)}
                            title="Move to Recently Deleted"
                            className="p-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Download,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Trash2,
} from 'lucide-react';
import { EditorSubmittedLead } from '../types';
import { formatDateTimeIST, formatReadableDate } from '../utils/calendar2026';
import { cleanDigits } from '../utils/format';

interface OwnerLeadsVaultViewProps {
  leads: EditorSubmittedLead[];
  onDeleteLead: (lead: EditorSubmittedLead) => void;
}

function escapeCsvCell(val: string): string {
  const s = (val || '').replace(/"/g, '""');
  return `"${s}"`;
}

export const OwnerLeadsVaultView: React.FC<OwnerLeadsVaultViewProps> = ({
  leads,
  onDeleteLead,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [editorFilter, setEditorFilter] = useState('');

  const editorNames = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) set.add(l.editorName);
    return Array.from(set).sort();
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => (!dateFilter ? true : l.date === dateFilter))
      .filter((l) => (!editorFilter ? true : l.editorName === editorFilter))
      .filter((l) => {
        if (!q) return true;
        return (
          l.companyName.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.address.toLowerCase().includes(q) ||
          l.category.toLowerCase().includes(q) ||
          l.editorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [leads, search, dateFilter, editorFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Editor ID',
      'Editor Name',
      'Company Name',
      'Phone / WhatsApp',
      'Address',
      'Category',
      'Submitted At',
    ];
    const rows = filtered.map((l) => [
      l.date,
      l.editorStaffId ? `ID #${l.editorStaffId}` : l.editorId,
      l.editorName,
      l.companyName,
      l.phone,
      l.address,
      l.category,
      formatDateTimeIST(l.createdAt),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WORLDBUILDING_GOOGLE_MAPS_LEADS_${dateFilter || '2026'}.csv`;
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
              EDITORS SUBMITTED LEADS VAULT (OWNER ONLY)
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 mt-0.5">
              Collected blindly from Editors&rsquo; Google Maps Return Box. Hidden completely from Editors &amp; Managers.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs sm:text-sm font-bold hover:bg-neutral-800 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Download className="h-4 w-4" />
          Export CSV / Excel ({filtered.length})
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-gray-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Company, Phone, Address, Category..."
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

      {/* Clean Columns Table (Always show columns) */}
      <div className="rounded-3xl bg-white border border-gray-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Editor</th>
                <th className="px-4 py-3">Company Name</th>
                <th className="px-4 py-3">Phone / WhatsApp</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            {filtered.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={7} className="p-10 text-center">
                    <MapPin className="h-7 w-7 text-neutral-300 mx-auto mb-1.5" />
                    <p className="text-sm font-bold text-[#0D0D0D]">
                      No Google Maps leads submitted yet.
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Leads submitted via the Editors Return Box appear here automatically.
                    </p>
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-gray-200">
                {filtered.map((lead) => {
                  const cleanPhone = cleanDigits(lead.phone || '', 10);
                  return (
                    <tr key={lead.id} className="hover:bg-[#F8F9FA] transition-colors">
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
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                          {lead.category}
                        </span>
                      </td>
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

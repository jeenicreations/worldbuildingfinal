import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Send, Trash2, ZoomIn } from 'lucide-react';
import { StaffChatMessage, StaffProfile } from '../types';
import { formatDateTimeIST } from '../utils/calendar2026';
import { formatEmployeeDisplayName, getInitials } from '../utils/format';
import { playSuccessChime } from '../utils/sound';

interface OwnerMessagesInboxViewProps {
  messages: StaffChatMessage[];
  staffProfiles: StaffProfile[];
  staffById: Map<number, StaffProfile>;
  onSendOwnerReply: (input: {
    staffId: number;
    sender: 'staff' | 'owner';
    senderName: string;
    text: string;
  }) => { ok: boolean };
  onMarkReadByOwner: (staffId: number) => void;
  onDeleteMessage: (msg: StaffChatMessage) => void;
}

export const OwnerMessagesInboxView: React.FC<OwnerMessagesInboxViewProps> = ({
  messages,
  staffProfiles,
  staffById,
  onSendOwnerReply,
  onMarkReadByOwner,
  onDeleteMessage,
}) => {
  const threads = useMemo(() => {
    const grouped = new Map<number, StaffChatMessage[]>();
    for (const m of messages) {
      const list = grouped.get(m.staffId) || [];
      list.push(m);
      grouped.set(m.staffId, list);
    }
    return Array.from(grouped.entries())
      .map(([staffId, list]) => {
        const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        const latest = sorted[sorted.length - 1];
        const unread = sorted.filter((m) => m.sender === 'staff' && !m.readByOwner).length;
        const staff = staffById.get(staffId);
        return { staffId, staff, messages: sorted, latest, unread };
      })
      .sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
  }, [messages, staffById]);

  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(() =>
    threads.length > 0 ? threads[0].staffId : staffProfiles[0]?.id || null
  );
  const [replyText, setReplyText] = useState('');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStaffId === null && threads.length > 0) {
      setSelectedStaffId(threads[0].staffId);
    }
  }, [selectedStaffId, threads]);

  useEffect(() => {
    if (selectedStaffId !== null) {
      const hasUnread = messages.some(
        (m) => m.staffId === selectedStaffId && m.sender === 'staff' && !m.readByOwner
      );
      if (hasUnread) {
        onMarkReadByOwner(selectedStaffId);
      }
    }
  }, [selectedStaffId, messages, onMarkReadByOwner]);

  const activeThread = useMemo(() => {
    if (selectedStaffId === null) return null;
    const found = threads.find((t) => t.staffId === selectedStaffId);
    if (found) return found;
    const sp = staffById.get(selectedStaffId);
    if (!sp) return null;
    return { staffId: sp.id, staff: sp, messages: [], latest: null, unread: 0 };
  }, [selectedStaffId, threads, staffById]);

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || selectedStaffId === null) return;
    const res = onSendOwnerReply({
      staffId: selectedStaffId,
      sender: 'owner',
      senderName: 'Owner',
      text: replyText.trim(),
    });
    if (res.ok) {
      playSuccessChime();
      setReplyText('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
            <MessageSquare className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0D0D0D] uppercase tracking-tight">
              STAFF MESSAGES INBOX (TEXT, VOICE &amp; PHOTOS)
            </h2>
            <p className="text-xs text-neutral-600 mt-0.5">
              Organized by Staff ID &amp; Name. Play voice messages, zoom photos, and reply directly to employees.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Thread List */}
        <div className="lg:col-span-4 rounded-3xl bg-white border border-gray-200 overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-[#F8F9FA] border-b border-gray-200 text-xs font-extrabold uppercase tracking-wider text-neutral-600">
            Employees ({threads.length} Active Chats)
          </div>
          <div className="divide-y divide-gray-200 max-h-[520px] overflow-y-auto">
            {threads.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                No messages sent by staff yet.
              </div>
            ) : (
              threads.map((t) => {
                const name = t.staff
                  ? formatEmployeeDisplayName(t.staff.fullName, t.staff.nickname)
                  : t.latest.senderName;
                const isSelected = selectedStaffId === t.staffId;
                return (
                  <button
                    key={t.staffId}
                    type="button"
                    onClick={() => setSelectedStaffId(t.staffId)}
                    className={`w-full px-4 py-3 text-left flex items-center gap-3 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#0D0D0D] text-white' : 'hover:bg-[#F8F9FA] text-[#0D0D0D]'
                    }`}
                  >
                    {t.staff?.facePhoto ? (
                      <img
                        src={t.staff.facePhoto}
                        alt={name}
                        className="h-10 w-10 rounded-full object-cover border border-gray-300 shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gray-200 text-[#0D0D0D] flex items-center justify-center text-xs font-extrabold shrink-0">
                        {getInitials(name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold truncate">
                          ID #{t.staffId} &bull; {name}
                        </span>
                        {t.unread > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-[#0D0D0D] text-[10px] font-extrabold tabular-nums">
                            {t.unread} new
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          isSelected ? 'text-neutral-300' : 'text-neutral-500'
                        }`}
                      >
                        {t.latest.text ||
                          (t.latest.audioDataUrl ? 'Voice note' : 'Photo attachment')}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Conversation Thread */}
        <div className="lg:col-span-8 rounded-3xl bg-white border border-gray-200 overflow-hidden shadow-xs flex flex-col min-h-[420px]">
          {!activeThread ? (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-neutral-500">
              Select a staff conversation on the left to inspect text, voice notes, and photos.
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 bg-[#F8F9FA] border-b border-gray-200 flex items-center justify-between">
                <div className="font-display text-sm font-extrabold text-[#0D0D0D]">
                  ID #{activeThread.staffId} &bull;{' '}
                  {activeThread.staff
                    ? formatEmployeeDisplayName(
                        activeThread.staff.fullName,
                        activeThread.staff.nickname
                      )
                    : 'Staff Member'}
                </div>
                <span className="text-[11px] font-semibold text-neutral-500">
                  {activeThread.messages.length} message(s)
                </span>
              </div>

              <div className="flex-1 p-4 bg-[#F8F9FA] space-y-3 overflow-y-auto max-h-[400px]">
                {activeThread.messages.map((m) => {
                  const isOwner = m.sender === 'owner';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isOwner ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs space-y-2 shadow-2xs ${
                          isOwner
                            ? 'bg-[#0D0D0D] text-white'
                            : 'bg-white border border-gray-200 text-[#0D0D0D]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] font-bold opacity-75">
                          <span>
                            {isOwner ? 'Owner' : m.senderName} &bull; {formatDateTimeIST(m.createdAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteMessage(m)}
                            title="Delete Message"
                            className="hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        {m.photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => setZoomSrc(m.photoDataUrl!)}
                            className="block rounded-xl overflow-hidden border border-black/10 relative cursor-pointer"
                          >
                            <img
                              src={m.photoDataUrl}
                              alt="Attachment"
                              className="max-h-56 w-auto object-cover"
                            />
                            <span className="absolute bottom-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white">
                              <ZoomIn className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        )}
                        {m.audioDataUrl && (
                          <div className="space-y-1">
                            <audio controls src={m.audioDataUrl} className="h-8 max-w-full" />
                            {m.audioDurationSec && (
                              <div className="text-[10px] opacity-75">
                                Voice Note ({m.audioDurationSec}s)
                              </div>
                            )}
                          </div>
                        )}
                        {m.text && <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-3 bg-white border-t border-gray-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply to employee..."
                  className="glass-input flex-1 px-4 py-2.5 rounded-full text-xs sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs font-bold hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Reply
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setZoomSrc(null)}
        >
          <img
            src={zoomSrc}
            alt="Full Attachment"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};

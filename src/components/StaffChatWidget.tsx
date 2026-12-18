import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Send,
  Square,
  X,
  ZoomIn,
} from 'lucide-react';
import { StaffChatMessage } from '../types';
import { formatDateTimeIST } from '../utils/calendar2026';
import { compressDocumentPhoto } from '../utils/image';
import { playAlertTone, playSuccessChime } from '../utils/sound';

interface StaffChatWidgetProps {
  staffId: number;
  staffName: string;
  messages: StaffChatMessage[];
  onSendMessage: (input: {
    staffId: number;
    sender: 'staff' | 'owner';
    senderName: string;
    text?: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    photoDataUrl?: string;
  }) => { ok: boolean };
  onMarkReadByStaff: (staffId: number) => void;
}

export const StaffChatWidget: React.FC<StaffChatWidgetProps> = ({
  staffId,
  staffName,
  messages,
  onSendMessage,
  onMarkReadByStaff,
}) => {
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const myThread = useMemo(
    () =>
      messages
        .filter((m) => m.staffId === staffId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages, staffId]
  );

  useEffect(() => {
    const hasUnread = myThread.some((m) => m.sender === 'owner' && !m.readByStaff);
    if (hasUnread) {
      onMarkReadByStaff(staffId);
    }
  }, [myThread, staffId, onMarkReadByStaff]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [myThread.length]);

  const stopCameraStream = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setErrorMsg('');
    const res = onSendMessage({
      staffId,
      sender: 'staff',
      senderName: staffName,
      text: text.trim(),
    });
    if (res.ok) {
      playSuccessChime();
      setText('');
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressDocumentPhoto(file);
      onSendMessage({
        staffId,
        sender: 'staff',
        senderName: staffName,
        text: text.trim() || undefined,
        photoDataUrl: compressed,
      });
      playSuccessChime();
      setText('');
    } catch (err) {
      playAlertTone();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  };

  const startVoiceRecording = async () => {
    setErrorMsg('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Voice recording is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      mediaRecorderRef.current = mr;
      startTimeRef.current = Date.now();
      setRecordSeconds(0);
      setRecording(true);

      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        const secs = Math.round((Date.now() - startTimeRef.current) / 1000);
        setRecordSeconds(secs);
        if (secs >= 45 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 500);

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) return;
          onSendMessage({
            staffId,
            sender: 'staff',
            senderName: staffName,
            audioDataUrl: dataUrl,
            audioDurationSec: durationSec,
          });
          playSuccessChime();
        };
        reader.readAsDataURL(blob);
      };

      mr.start();
    } catch {
      playAlertTone();
      setRecording(false);
      setErrorMsg('Please allow Microphone permission in browser settings to send voice notes.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const openChatCamera = async () => {
    setCameraErr('');
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      camStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      setCameraErr('Camera unavailable or permission denied.');
    }
  };

  const snapAndSendPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const targetW = Math.min(480, video.videoWidth);
    const scale = targetW / video.videoWidth;
    canvas.width = targetW;
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const photoDataUrl = canvas.toDataURL('image/jpeg', 0.55);
    stopCameraStream();
    setCameraOpen(false);
    onSendMessage({
      staffId,
      sender: 'staff',
      senderName: staffName,
      text: text.trim() || undefined,
      photoDataUrl,
    });
    playSuccessChime();
    setText('');
  };

  return (
    <div className="rounded-3xl bg-white border border-gray-200 shadow-xs overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 bg-[#0D0D0D] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#D4AF37]" />
          <div>
            <h3 className="font-display text-sm font-extrabold tracking-tight">
              Chat with Owner (Doubts &amp; Work Updates)
            </h3>
            <p className="text-[11px] text-neutral-300">
              Send text, voice message, gallery photo, or live camera snap directly to Owner.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-bold uppercase tracking-wider">
          Live Inbox
        </span>
      </div>

      {/* Message Thread */}
      <div className="p-4 bg-[#F8F9FA] max-h-72 overflow-y-auto space-y-2.5">
        {myThread.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-500">
            Have a question or work update? Type a message, record a voice note, or attach a photo below.
          </div>
        ) : (
          myThread.map((m) => {
            const isStaff = m.sender === 'staff';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 shadow-2xs ${
                    isStaff
                      ? 'bg-[#0D0D0D] text-white rounded-br-xs'
                      : 'bg-white border border-gray-200 text-[#0D0D0D] rounded-bl-xs'
                  }`}
                >
                  <div className="text-[10px] font-bold opacity-75">
                    {isStaff ? m.senderName : 'Owner'} &bull; {formatDateTimeIST(m.createdAt)}
                  </div>
                  {m.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setZoomSrc(m.photoDataUrl!)}
                      className="block rounded-xl overflow-hidden border border-black/10 relative group cursor-pointer"
                    >
                      <img
                        src={m.photoDataUrl}
                        alt="Chat attachment"
                        className="max-h-44 w-auto object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white">
                        <ZoomIn className="h-3 w-3" />
                      </span>
                    </button>
                  )}
                  {m.audioDataUrl && (
                    <div className="space-y-1">
                      <audio controls src={m.audioDataUrl} className="h-8 max-w-full" />
                      {m.audioDurationSec && (
                        <div className="text-[10px] opacity-75">
                          Voice clip ({m.audioDurationSec}s)
                        </div>
                      )}
                    </div>
                  )}
                  {m.text && <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>}
                </div>
              </div>
            );
          })
        )}
        <div ref={threadEndRef} />
      </div>

      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs font-bold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Rich Multimodal Composer (ChatGPT / Gemini Style) */}
      <form
        onSubmit={handleSendText}
        className="p-3 bg-white border-t border-gray-200 flex flex-wrap sm:flex-nowrap items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          onChange={(e) => void handlePickPhoto(e)}
          className="hidden"
        />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach Photo / Gallery Image"
            className="p-2.5 rounded-full bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void openChatCamera()}
            title="Take Live Camera Snap"
            className="p-2.5 rounded-full bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200 cursor-pointer"
          >
            <Camera className="h-4 w-4" />
          </button>

          {recording ? (
            <button
              type="button"
              onClick={stopVoiceRecording}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-rose-600 text-white text-xs font-extrabold animate-pulse cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop {recordSeconds}s
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startVoiceRecording()}
              title="Record Voice Message"
              className="p-2.5 rounded-full bg-gray-100 text-[#0D0D0D] border border-gray-200 hover:bg-gray-200 cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
        </div>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask Owner a doubt or share an update..."
          className="glass-input flex-1 min-w-[160px] px-4 py-2.5 rounded-full text-xs sm:text-sm"
        />

        <button
          type="submit"
          disabled={!text.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0D0D0D] text-white text-xs font-bold hover:bg-neutral-800 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>

      {/* Mini Live Camera Snap Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden border border-gray-200 shadow-2xl">
            <div className="px-4 py-3 bg-[#0D0D0D] text-white flex items-center justify-between">
              <span className="font-display text-sm font-bold">Snap Photo for Owner</span>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {cameraErr ? (
                <p className="text-xs font-bold text-rose-700 py-8 text-center">{cameraErr}</p>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full rounded-2xl bg-black aspect-video object-cover"
                />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setCameraOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-100 text-[#0D0D0D] cursor-pointer"
                >
                  Cancel
                </button>
                {!cameraErr && (
                  <button
                    type="button"
                    onClick={snapAndSendPhoto}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0D0D0D] text-white cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" /> Capture &amp; Send
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Lightbox */}
      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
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

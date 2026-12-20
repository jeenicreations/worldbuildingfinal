import React, { useState } from 'react';
import { ArrowLeft, Download, MessageCircle, Receipt, Share2, X } from 'lucide-react';
import { playTapSound } from '../utils/sound';
import { formatReadableDate } from '../utils/calendar2026';
import { formatINR } from '../utils/format';
import {
  PaySlipData,
  downloadPaySlipPdf,
  getMonthTitle2026,
  openPaySlipWhatsAppShare,
  sharePaySlipNative,
} from '../utils/payslip';

interface PaySlipModalProps {
  paySlip: PaySlipData | null;
  onClose: () => void;
}

export const PaySlipModal: React.FC<PaySlipModalProps> = ({ paySlip, onClose }) => {
  const [statusMsg, setStatusMsg] = useState('');

  if (!paySlip) return null;

  const monthTitle = getMonthTitle2026(paySlip.monthKey);
  const netPayable = paySlip.baseEarnings + paySlip.incentives;

  const handleNativeShare = async () => {
    const res = await sharePaySlipNative(paySlip);
    setStatusMsg(res.message);
  };

  const handleDownload = () => {
    const fileName = downloadPaySlipPdf(paySlip);
    setStatusMsg(`Downloaded ${fileName} ✓`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="glass-panel-dark rounded-3xl w-full max-w-lg overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setStatusMsg('');
                onClose();
              }}
              aria-label="Back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold bg-white/15 text-white border border-white/25 hover:bg-white/25 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Receipt className="h-4 w-4 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm sm:text-base">
                WORLDBUILDING PAYMENTS — PAY SLIP
              </h3>
              <p className="text-[11px] text-slate-300">{monthTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setStatusMsg('');
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="p-6 space-y-4 bg-white">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase">Employee</div>
              <div className="text-base font-bold text-[#0F172A]">{paySlip.employeeName}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                {paySlip.staffId ? `ID #${paySlip.staffId}` : 'Unlinked'}
                {paySlip.payoutDate ? ` • Date: ${formatReadableDate(paySlip.payoutDate)}` : ''}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-500 uppercase">Attendance ({monthTitle})</div>
              <div className="text-sm font-bold text-emerald-800 tabular-nums">
                {paySlip.presentDays} Present Days
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                Hours: {paySlip.workingHoursSummary || '—'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 divide-y divide-slate-200 text-sm">
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-700 font-medium">Base Earnings</span>
              <span className="font-bold text-[#0F172A] tabular-nums">
                {formatINR(paySlip.baseEarnings)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-700 font-medium">Incentives Added</span>
              <span className="font-bold text-sky-700 tabular-nums">
                + {formatINR(paySlip.incentives)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between bg-slate-50">
              <span className="text-[#0F172A] font-bold">Combined Earned</span>
              <span className="font-extrabold text-[#0F172A] tabular-nums">
                {formatINR(netPayable)}
              </span>
            </div>
            {typeof paySlip.thisPayoutAmount === 'number' && paySlip.thisPayoutAmount > 0 && (
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-slate-700 font-medium">
                  This Payout {paySlip.payoutNote ? `(${paySlip.payoutNote})` : ''}
                </span>
                <span className="font-bold text-rose-700 tabular-nums">
                  {formatINR(paySlip.thisPayoutAmount)}
                </span>
              </div>
            )}
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-700 font-medium">Total Salary Paid (2026)</span>
              <span className="font-bold text-rose-700 tabular-nums">
                {formatINR(paySlip.totalSalaryPaid)}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between bg-emerald-50">
              <span className="text-emerald-950 font-bold">Remaining Balance Due</span>
              <span className="text-base font-extrabold text-emerald-800 tabular-nums">
                {formatINR(paySlip.remainingBalance)}
              </span>
            </div>
          </div>

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 text-center">
              {statusMsg}
            </div>
          )}

          {/* Universal Share Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share (Apps / IG / SMS)
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={() => openPaySlipWhatsAppShare(paySlip)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { QrCode, CheckCircle2, Clock, ShieldCheck, ArrowRight, X, Download, Copy, Check, AlertTriangle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../services/api';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { useToast } from './ui/ToastContext';

export default function UpiPaymentModal({ isOpen, onClose, bookingDetails, onPaymentSuccess }) {
  useModalAccessibility(isOpen, onClose);
  const { showToast } = useToast();
  const [timeLeft, setTimeLeft] = useState(300); // 5 mins
  const [copied, setCopied] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [confirmedTicket, setConfirmedTicket] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmedTicket(null);
      setTimeLeft(300);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen || !bookingDetails) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const timeFormatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  const isExpired = timeLeft <= 0;
  const upiPayee = bookingDetails.payment?.upiPayee || 'railmate.demo@upi';
  const totalAmount = bookingDetails.fareSummary?.totalAmount || 0;

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(upiPayee);
    setCopied(true);
    showToast(`Copied test VPA ${upiPayee}`, 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadReceipt = () => {
    if (!confirmedTicket) return;
    const text = [
      'RailMate — SAFE TEST MODE RECEIPT (NOT A VALID IRCTC TICKET)',
      '================================================================',
      `Test PNR:       ${confirmedTicket.pnr}`,
      `Train:          ${confirmedTicket.trainNumber} - ${confirmedTicket.trainName}`,
      `Route:          ${confirmedTicket.fromCode} -> ${confirmedTicket.toCode}`,
      `Journey Date:   ${confirmedTicket.journeyDate}`,
      `Class / Quota:  ${confirmedTicket.journeyClass} / ${confirmedTicket.quota}`,
      `Payment Method: ${confirmedTicket.paymentMethod}`,
      `Test Txn ID:    ${confirmedTicket.upiTxnId}`,
      `Amount (Sim):   INR ${Number(confirmedTicket.totalPaid).toFixed(2)}`,
      `Booked At:      ${confirmedTicket.bookedAt}`,
      '----------------------------------------------------------------',
      'Disclaimer: No real money was charged and no live berth was reserved.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `railmate-test-receipt-${confirmedTicket.pnr}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSimulatePayment = async (appMethod = 'UPI_TEST_MODE') => {
    if (isExpired) {
      showToast('Checkout session expired. Close and restart booking.', 'warning');
      return;
    }
    setIsVerifying(true);
    try {
      const response = await api.verifyUpiPayment(
        bookingDetails.bookingId,
        'TEST-REF-' + Math.floor(100000000000 + Math.random() * 900000000000),
        appMethod
      );

      if (response.success && response.ticket) {
        setConfirmedTicket(response.ticket);
        onPaymentSuccess?.(response.ticket);
        showToast('Test-mode checkout simulated. Saved offline.', 'success');

        try {
          confetti({
            particleCount: 80,
            spread: 65,
            origin: { y: 0.6 },
          });
        } catch (e) {}
      } else {
        showToast(response.error || 'Simulation failed.', 'error');
      }
    } catch (err) {
      showToast('Verification request failed. Please retry.', 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="UPI test-mode payment checkout"
    >
      <div
        className="bg-slate-900 border border-slate-700/60 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close payment modal"
          className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {!confirmedTicket ? (
          /* Payment Processing View */
          <div>
            {/* Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
              <div className="p-2.5 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/20">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white flex items-center gap-2 flex-wrap">
                  UPI Checkout
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase font-semibold">
                    Safe Test Mode
                  </span>
                </h3>
                <p className="text-xs text-slate-400">Do NOT send real money — preview simulation only</p>
              </div>
            </div>

            {/* Total Fare & Countdown */}
            <div className="my-4 p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">Amount to Pay</div>
                <div className="text-2xl font-black font-mono text-white">
                  ₹{totalAmount.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Booking PNR: {bookingDetails.pnr}</div>
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-400 flex items-center gap-1 justify-end">
                  <Clock className="w-3.5 h-3.5 text-amber-400" /> Session Expiry
                </div>
                <div className="text-lg font-mono font-bold text-amber-400">{timeFormatted}</div>
              </div>
            </div>

            {/* Authentic QR Code Centerpiece */}
            <div className="my-4 flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
              <div
                className="p-3 bg-white rounded-2xl shadow-xl shadow-orange-500/10"
                dangerouslySetInnerHTML={{
                  __html: bookingDetails.payment?.qrSvg || '<div class="w-48 h-48 bg-slate-200"></div>'
                }}
              />

              <div className="mt-3 flex items-center gap-2 text-xs text-slate-300">
                <span>Test VPA: <strong className="font-mono text-orange-400">{upiPayee}</strong></span>
                <button
                  onClick={handleCopyUpi}
                  aria-label="Copy test UPI ID"
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                  title="Copy Test UPI ID"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="mt-2 text-[10px] text-amber-300/90 text-center flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Decorative preview QR — not linked to any bank account or NPCI merchant.
              </p>
            </div>

            {isExpired && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs text-center font-medium">
                Session expired. Close this dialog and create a new booking draft.
              </div>
            )}

            {/* Quick UPI Apps Row */}
            <div className="space-y-2 mb-4">
              <div className="text-[11px] text-slate-400 text-center font-medium">Or pay instantly via UPI apps:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { name: 'Google Pay', color: 'from-blue-600 to-emerald-600' },
                  { name: 'PhonePe', color: 'from-purple-600 to-indigo-600' },
                  { name: 'Paytm UPI', color: 'from-sky-600 to-blue-700' }
                ].map((app) => (
                  <button
                    key={app.name}
                    onClick={() => handleSimulatePayment(app.name)}
                    disabled={isVerifying}
                    className={`py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-all text-center flex items-center justify-center gap-1.5`}
                  >
                    <span>{app.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Instant Simulation Action */}
            <button
              onClick={() => handleSimulatePayment('UPI_INSTANT_TEST')}
              disabled={isVerifying || isExpired}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 hover:from-orange-600 hover:to-amber-600 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-sm shadow-xl shadow-orange-500/20 transition-all flex items-center justify-center gap-2"
            >
              {isVerifying ? (
                <span>Simulating test-mode confirmation...</span>
              ) : isExpired ? (
                <span>Session Expired</span>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" /> Simulate Test-Mode Payment
                </>
              )}
            </button>
          </div>
        ) : (
          /* Ticket Confirmation Success View */
          <div className="text-center py-2 animate-in fade-in duration-300">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <span className="text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold uppercase tracking-wider">
              Safe Test Mode • Simulated Pass
            </span>

            <h3 className="text-2xl font-black text-white mt-2">Test Booking Recorded</h3>
            <p className="text-xs text-slate-400 mt-1">
              No real money was charged and no live IRCTC berth was reserved. Stored locally for offline preview.
            </p>

            {/* Ticket Card Details */}
            <div className="mt-5 p-5 rounded-2xl bg-slate-800/80 border border-slate-700/80 text-left space-y-3">
              <div className="flex justify-between items-center pb-3 border-b border-slate-700">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Train Number & Name</div>
                  <div className="font-bold text-white text-sm">{confirmedTicket.trainNumber} - {confirmedTicket.trainName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase">PNR NUMBER</div>
                  <div className="font-mono font-bold text-orange-400 text-sm">{confirmedTicket.pnr}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">Class</div>
                  <div className="font-bold text-white">{confirmedTicket.journeyClass}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Coach</div>
                  <div className="font-bold text-emerald-400 font-mono">{confirmedTicket.passengers?.[0]?.coach || 'B4'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Berth</div>
                  <div className="font-bold text-emerald-400 font-mono">
                    {confirmedTicket.passengers?.[0]?.berthNumber} ({confirmedTicket.passengers?.[0]?.berthType})
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-700 flex justify-between items-center text-[11px] text-slate-400 font-mono">
                <span>UPI Txn: {confirmedTicket.upiTxnId}</span>
                <span className="text-emerald-400 font-bold">Paid: ₹{confirmedTicket.totalPaid}</span>
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="flex-1 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Receipt
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm transition-colors shadow-lg shadow-orange-600/30"
              >
                Close
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

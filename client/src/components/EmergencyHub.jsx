import React, { useState, useEffect } from 'react';
import { PhoneCall, ShieldAlert, ExternalLink, AlertTriangle, HeartPulse, ShieldCheck, Copy, Check } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from './ui/ToastContext';

const FALLBACK_CONTACTS = [
  { id: 'railmadad', name: 'RailMadad & Railway Helpline', number: '139', category: 'Railway Assistance', available: '24x7', description: 'Single integrated helpline for security, medical, cleanliness, and train inquiries.', portal: 'https://railmadad.indianrailways.gov.in/' },
  { id: 'national', name: 'National Emergency (ERSS)', number: '112', category: 'Police / Fire / Medical', available: '24x7', description: 'All-in-one national emergency dispatch across India.', portal: 'https://112.gov.in/' },
  { id: 'rpf', name: 'RPF Security Helpline', number: '182', category: 'Security', available: '24x7', description: 'Railway Protection Force security assistance.', portal: 'https://rpf.indianrailways.gov.in/' },
  { id: 'women', name: 'Women Helpline', number: '1091', category: 'Women Safety', available: '24x7', description: 'Emergency support for women passengers.', portal: null },
  { id: 'ambulance', name: 'Medical / Ambulance', number: '108', category: 'Medical', available: '24x7', description: 'Emergency ambulance dispatch nationwide.', portal: null },
  { id: 'fraud', name: 'Cyber / UPI Fraud Helpline', number: '1930', category: 'Fraud & Safety', available: '24x7', description: 'Report ticket or payment scams immediately.', portal: 'https://cybercrime.gov.in/' },
];

export default function EmergencyHub() {
  const { showToast } = useToast();
  const [contacts, setContacts] = useState(FALLBACK_CONTACTS);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    api.getEmergencyContacts?.()
      .then((res) => {
        if (res?.success && Array.isArray(res.contacts) && res.contacts.length > 0) {
          setContacts(res.contacts);
        }
      })
      .catch(() => {});
  }, []);

  const handleCopy = (contact) => {
    navigator.clipboard?.writeText(contact.number);
    setCopiedId(contact.id);
    showToast(`Copied helpline number ${contact.number}`, 'success');
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Urgent Warning Header */}
      <div className="glass-panel rounded-3xl p-6 border border-rose-500/30 bg-gradient-to-r from-rose-950/40 via-slate-900/60 to-slate-900/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">Emergency Assistance Directory</h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed max-w-2xl">
                Official Indian Railways and national emergency numbers. <strong>Important:</strong> RailMate does not automatically dispatch police, medical teams, or RPF. Always call directly in an emergency.
              </p>
            </div>
          </div>

          <a
            href="tel:139"
            className="px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/25 shrink-0 transition-colors"
          >
            <PhoneCall className="w-4 h-4" /> Call 139 Now
          </a>
        </div>
      </div>

      {/* Helplines Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {contacts.map((c) => (
          <div key={c.id} className="glass-card glass-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25 font-semibold uppercase tracking-wide">
                  {c.category}
                </span>
                <span className="text-[10px] text-emerald-400 font-mono">{c.available}</span>
              </div>
              <h3 className="text-base font-bold text-white">{c.name}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{c.description}</p>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${c.number}`}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono font-bold text-sm flex items-center gap-1.5 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5" /> {c.number}
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(c)}
                  aria-label={`Copy ${c.name} number`}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  {copiedId === c.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              {c.portal && (
                <a
                  href={c.portal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-sky-400 hover:underline flex items-center gap-1"
                >
                  Portal <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Safety Checklist */}
      <div className="glass-card rounded-3xl p-6 space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" /> What to share when calling for help
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-300">
          {[
            '5-digit Train Number & Train Name',
            'Your Coach & Berth / Seat Number',
            'Last Passed or Nearest Station Name',
            'Your 10-digit PNR & Callback Phone',
          ].map((tip, i) => (
            <div key={i} className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-orange-500/20 text-orange-400 font-mono font-bold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span>{tip}</span>
            </div>
          ))}
        </div>
        <div className="flex items-start gap-2 pt-2 text-[11px] text-amber-300/90">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            If you have poor mobile signal inside a tunnel or remote stretch, keep your train number and last station noted, and retry `112` (which works over any available carrier tower in India).
          </span>
        </div>
      </div>
    </div>
  );
}

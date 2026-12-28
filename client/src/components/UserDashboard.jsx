import React, { useState, useEffect } from 'react';
import { User, Bookmark, Ticket, History, Trash2, Coins, ShieldCheck, Edit3, Check, X, Train, ArrowRight, Database } from 'lucide-react';
import { api } from '../services/api';
import { offlineStorage } from '../services/offlineStorage';
import { useToast } from './ui/ToastContext';
import DataSourceBadge from './ui/DataSourceBadge';

export default function UserDashboard({ user, onUserUpdate, onOpenAuth, onNavigateTab }) {
  const { showToast } = useToast();
  const [savedJourneys, setSavedJourneys] = useState([]);
  const [offlineTickets, setOfflineTickets] = useState([]);
  const [serverBookings, setServerBookings] = useState([]);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);

  const loadLocalData = async () => {
    const [journeys, tickets] = await Promise.all([
      offlineStorage.getSavedJourneys?.() || Promise.resolve([]),
      offlineStorage.getOfflineTickets?.() || Promise.resolve([]),
    ]);
    setSavedJourneys(journeys);
    setOfflineTickets(tickets);
  };

  const loadServerBookings = async () => {
    if (!user?.id) {
      setServerBookings([]);
      return;
    }
    const res = await api.getUserBookings(user.id);
    if (res?.success && Array.isArray(res.bookings)) {
      setServerBookings(res.bookings);
    }
  };

  useEffect(() => {
    loadLocalData();
    loadServerBookings();
    setDraftName(user?.name || '');
  }, [user?.id]);

  const handleSaveName = async () => {
    if (!draftName.trim() || !user?.id) return;
    setSaving(true);
    try {
      const res = await api.updateProfile(user.id, draftName.trim());
      if (res?.success && res.user) {
        onUserUpdate(res.user);
        setEditingName(false);
        showToast('Profile name updated.', 'success');
      } else {
        showToast(res?.error || 'Could not update profile.', 'error');
      }
    } catch {
      showToast('Network error updating profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveJourney = async (id) => {
    await offlineStorage.removeSavedJourney?.(id);
    setSavedJourneys((prev) => prev.filter((j) => j.id !== id));
    showToast('Removed from saved journeys.', 'info');
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      const res = await api.cancelBooking(bookingId);
      if (res?.success) {
        setServerBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? { ...b, payment_status: 'CANCELLED' } : b))
        );
        showToast('Test booking cancelled.', 'info');
      } else {
        showToast(res?.error || 'Cancellation failed.', 'error');
      }
    } catch {
      showToast('Could not cancel booking.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header / Profile Card */}
      <div className="glass-panel rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-slate-950 font-black text-2xl shadow-lg shadow-orange-500/20">
            {user?.name ? user.name[0].toUpperCase() : <User className="w-7 h-7 text-white" />}
          </div>
          <div>
            {user ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  {editingName ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        aria-label="Edit display name"
                        className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={handleSaveName}
                        disabled={saving}
                        aria-label="Save display name"
                        className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        aria-label="Cancel edit"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <h2 className="text-2xl font-bold text-white">{user.name}</h2>
                      <button
                        type="button"
                        onClick={() => setEditingName(true)}
                        aria-label="Edit profile name"
                        className="p-1 rounded-lg text-slate-400 hover:text-orange-400 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">{user.email} • {user.phone}</p>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-2 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
                  <Coins className="w-3.5 h-3.5" />
                  <span>{user.railCoins ?? 250} RailCoins (demo loyalty points)</span>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-white">Guest Traveler Dashboard</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Offline saved journeys and cached tickets work without signing in. Sign in to sync profile and passengers.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="mt-3 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
                >
                  Sign In / Register
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xl font-black font-mono text-orange-400">{savedJourneys.length}</div>
            <div className="text-[10px] text-slate-400 uppercase mt-0.5">Saved</div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xl font-black font-mono text-emerald-400">{offlineTickets.length}</div>
            <div className="text-[10px] text-slate-400 uppercase mt-0.5">Offline Tickets</div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xl font-black font-mono text-sky-400">{user?.passengers?.length || 0}</div>
            <div className="text-[10px] text-slate-400 uppercase mt-0.5">Passengers</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Saved Journeys */}
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-amber-400" /> Saved Journeys
            </h3>
            <DataSourceBadge mode="cached" label="Stored Locally" />
          </div>

          {savedJourneys.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 space-y-2">
              <p>No saved journeys yet. Save any train from the Live Train Tracker.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('tracker')}
                className="inline-flex items-center gap-1 text-orange-400 hover:underline font-semibold"
              >
                Open Live Tracker <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {savedJourneys.map((j) => (
                <div key={j.id} className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      <span className="font-mono text-orange-400 mr-1.5">{j.trainNumber}</span>
                      {j.trainName}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {j.from && j.to ? `${j.from} → ${j.to} • ` : ''}
                      Saved {j.savedAt ? new Date(j.savedAt).toLocaleDateString('en-IN') : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveJourney(j.id)}
                    aria-label={`Remove saved train ${j.trainNumber}`}
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Offline Tickets / Boarding Passes */}
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Ticket className="w-4 h-4 text-emerald-400" /> Offline Test Boarding Passes
            </h3>
            <DataSourceBadge mode="test" label="Test Mode Only" />
          </div>

          {offlineTickets.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 space-y-2">
              <p>No cached test tickets yet. Complete a safe test-mode booking to preview offline ticket storage.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('booking')}
                className="inline-flex items-center gap-1 text-orange-400 hover:underline font-semibold"
              >
                Open Booking Portal <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {offlineTickets.map((t) => (
                <div key={t.pnr} className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-orange-400">PNR {t.pnr}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold">
                      TEST TICKET
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {t.trainNumber} · {t.trainName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t.fromCode} → {t.toCode} • {t.journeyDate} • Class {t.journeyClass}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Server Travel / Booking History */}
      {user && (
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-sky-400" /> Account Test Booking History
            </h3>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Database className="w-3.5 h-3.5" /> {serverBookings.length} record(s)
            </span>
          </div>

          {serverBookings.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No bookings found for this account.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">PNR</th>
                    <th className="py-2 pr-4">Train</th>
                    <th className="py-2 pr-4">Route</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {serverBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono text-orange-400">{b.pnr}</td>
                      <td className="py-2.5 pr-4 text-white font-medium">
                        {b.train_number}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{b.from_code} → {b.to_code}</td>
                      <td className="py-2.5 pr-4 text-slate-400">{b.journey_date}</td>
                      <td className="py-2.5 pr-4 font-mono text-white">₹{Number(b.total_amount).toFixed(2)}</td>
                      <td className="py-2.5 pr-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          b.payment_status === 'CANCELLED'
                            ? 'bg-rose-500/15 text-rose-300'
                            : b.payment_status === 'COMPLETED'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                        }`}>
                          {b.payment_status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {b.payment_status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b.id)}
                            className="text-rose-400 hover:underline font-medium"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

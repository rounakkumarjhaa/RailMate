import React, { useState, useEffect } from 'react';
import { Bell, X, Plus, Trash2, Check, Database, Info } from 'lucide-react';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { offlineStorage } from '../services/offlineStorage';
import { useToast } from './ui/ToastContext';

export default function NotificationsPanel({ isOpen, onClose, onUnreadChange }) {
  useModalAccessibility(isOpen, onClose);
  const { showToast } = useToast();
  const [alerts, setAlerts] = useState([]);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('pnr');
  const [cacheStats, setCacheStats] = useState(null);

  const loadData = async () => {
    const [list, stats] = await Promise.all([
      offlineStorage.getNotifications(),
      offlineStorage.getCacheStats(),
    ]);
    setAlerts(list);
    setCacheStats(stats);
    onUnreadChange?.(list.filter((a) => !a.read).length);
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAddReminder = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await offlineStorage.saveNotification({
      title: title.trim(),
      type,
      read: false,
    });
    setTitle('');
    await loadData();
    showToast('Local journey reminder saved.', 'success');
  };

  const handleMarkRead = async (alertItem) => {
    await offlineStorage.saveNotification({ ...alertItem, read: true });
    await loadData();
  };

  const handleDelete = async (id) => {
    await offlineStorage.deleteNotification(id);
    await loadData();
  };

  const typeBadge = {
    pnr: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    delay: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    boarding: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifications and local journey alerts"
    >
      <div
        className="w-full max-w-md h-full bg-slate-900 border-l border-slate-700/70 shadow-2xl flex flex-col animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-orange-500/15 text-orange-400">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Alerts & Reminders</h2>
              <p className="text-[11px] text-slate-400">Saved locally in IndexedDB for offline access</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications panel"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add Reminder Form */}
        <form onSubmit={handleAddReminder} className="p-4 border-b border-slate-800 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Check PNR 2849102941 before chart prep..."
            aria-label="Reminder message"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
          />
          <div className="flex gap-2">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label="Reminder category"
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none"
            >
              <option value="pnr">PNR Check</option>
              <option value="delay">Train Delay Watch</option>
              <option value="boarding">Boarding Reminder</option>
            </select>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex items-start gap-1.5 text-[10px] text-slate-400">
            <Info className="w-3 h-3 shrink-0 mt-0.5 text-sky-400" />
            <span>Push/SMS notifications require a backend alert worker; reminders shown here persist locally on this device.</span>
          </div>
        </form>

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {alerts.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-10">
              No reminders yet. Add a PNR, delay watch, or boarding reminder above.
            </p>
          ) : (
            alerts.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border flex items-start justify-between gap-2 ${
                  item.read
                    ? 'bg-slate-950/40 border-slate-800/70 opacity-70'
                    : 'bg-slate-800/60 border-slate-700'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <span className={`inline-block text-[9px] uppercase font-bold px-2 py-0.5 rounded-full border ${typeBadge[item.type] || typeBadge.pnr}`}>
                    {item.type}
                  </span>
                  <div className="text-xs font-medium text-white break-words">{item.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {item.createdAt ? new Date(item.createdAt).toLocaleString('en-IN') : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(item)}
                      aria-label="Mark as read"
                      className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete reminder"
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Offline Cache Summary Footer */}
        {cacheStats && (
          <div className="p-4 border-t border-slate-800 bg-slate-950/60 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5 font-semibold text-slate-300 mb-2">
              <Database className="w-3.5 h-3.5 text-orange-400" /> Local Offline Cache Snapshot
            </div>
            <div className="grid grid-cols-4 gap-2 text-center font-mono">
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-white font-bold">{cacheStats.pnrs}</div>
                <div className="text-[9px]">PNRs</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-white font-bold">{cacheStats.schedules}</div>
                <div className="text-[9px]">Trains</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-white font-bold">{cacheStats.tickets}</div>
                <div className="text-[9px]">Passes</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                <div className="text-white font-bold">{cacheStats.journeys}</div>
                <div className="text-[9px]">Saved</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

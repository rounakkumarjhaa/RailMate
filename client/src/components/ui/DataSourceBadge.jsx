import React from 'react';
import { Radio, Database, FlaskConical, HardDrive } from 'lucide-react';

/**
 * Transparent badge distinguishing live upstream API responses from
 * cached, curated, heuristic, or simulated fallback data.
 */
export default function DataSourceBadge({ mode = 'curated', label, className = '' }) {
  const configs = {
    live: {
      icon: Radio,
      defaultLabel: 'Live API Data',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    cached: {
      icon: HardDrive,
      defaultLabel: 'Offline Cached',
      classes: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    },
    curated: {
      icon: Database,
      defaultLabel: 'Curated Dataset',
      classes: 'bg-slate-800 text-slate-300 border-slate-700',
    },
    heuristic: {
      icon: FlaskConical,
      defaultLabel: 'Heuristic Estimate',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    test: {
      icon: FlaskConical,
      defaultLabel: 'Safe Test Mode',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    simulated: {
      icon: FlaskConical,
      defaultLabel: 'Demo / Fallback Data',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
  };

  const cfg = configs[mode] || configs.curated;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border font-mono tracking-wide ${cfg.classes} ${className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{label || cfg.defaultLabel}</span>
    </span>
  );
}

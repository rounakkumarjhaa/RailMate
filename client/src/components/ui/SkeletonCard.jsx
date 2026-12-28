import React from 'react';

export default function SkeletonCard({ lines = 3, className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`glass-card rounded-3xl p-6 space-y-4 border border-slate-800 ${className}`}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="h-5 w-48 rounded-lg skeleton-shimmer" />
        <div className="h-6 w-20 rounded-full skeleton-shimmer" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3.5 rounded-lg skeleton-shimmer"
            style={{ width: `${Math.max(45, 95 - idx * 14)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

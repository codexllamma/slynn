'use client';

import { useState, useEffect, useRef } from 'react';
import type { HealthResponse } from '@/lib/api';

function formatLastSync(lastSyncAt?: string | number | null): string {
  if (lastSyncAt === null || lastSyncAt === undefined || lastSyncAt === '' || lastSyncAt === 0 || lastSyncAt === '0') {
    return 'Never';
  }
  const num = typeof lastSyncAt === 'number' ? lastSyncAt : Number(lastSyncAt);
  const date = !Number.isNaN(num) && num > 0 ? new Date(num) : new Date(String(lastSyncAt));
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) {
    return 'Never';
  }
  return date.toLocaleString();
}

export function DevToolsPopover({ health }: { health: HealthResponse | null }) {
  const [open, setOpen] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const dbOnline = health ? health.db?.connected !== false : false;
  const dbLatency = health?.db?.latency_ms;

  const flipkartEnabled = health?.flipkart?.enabled !== false;
  const flipkartValid = health?.flipkart?.valid === true;

  const meeshoEnabled = health?.meesho?.enabled !== false;
  const meeshoValid = health?.meesho?.valid === true;

  const shadowMode = Boolean(health?.shadow_mode);
  const lastSyncFormatted = formatLastSync(health?.last_sync_at);

  const hasIssue =
    !dbOnline ||
    (flipkartEnabled && !flipkartValid) ||
    (meeshoEnabled && !meeshoValid);

  return (
    <div ref={containerRef} className="fixed top-5 right-5 z-[90] font-sans">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 backdrop-blur-md border border-slate-200/80 text-slate-500 hover:text-slate-800 hover:border-slate-300 text-xs font-medium shadow-sm transition-all"
      >
        {hasIssue && (
          <span
            className={`h-1.5 w-1.5 rounded-full ${!dbOnline ? 'bg-rose-500' : 'bg-amber-500'}`}
            title={!dbOnline ? 'Database offline' : 'Channel auth needed'}
          />
        )}
        <span>DevTools</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Backend Telemetry"
          className="mt-2 w-80 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-xl p-4 text-xs text-slate-700 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
            <span className="font-semibold text-slate-800 tracking-tight">System Telemetry</span>
            <span className="text-[10px] font-mono text-slate-400">/api/v1/health</span>
          </div>

          <div className="space-y-2.5">
            {/* Database */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Database</span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className={`h-1.5 w-1.5 rounded-full ${dbOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span className={dbOnline ? 'text-emerald-700' : 'text-rose-700'}>
                  {dbOnline ? 'DB: Online' : 'DB: Offline'}
                </span>
                {typeof dbLatency === 'number' && (
                  <span className="text-[10px] font-mono text-slate-400">({dbLatency}ms)</span>
                )}
              </span>
            </div>

            {/* Flipkart */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Flipkart</span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    !flipkartEnabled ? 'bg-slate-400' : flipkartValid ? 'bg-sky-500' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={
                    !flipkartEnabled ? 'text-slate-500' : flipkartValid ? 'text-sky-700' : 'text-amber-700'
                  }
                >
                  {!flipkartEnabled ? 'Disabled' : flipkartValid ? 'Connected' : 'Auth Needed'}
                </span>
              </span>
            </div>

            {/* Meesho */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Meesho</span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    !meeshoEnabled ? 'bg-slate-400' : meeshoValid ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={
                    !meeshoEnabled ? 'text-slate-500' : meeshoValid ? 'text-emerald-700' : 'text-amber-700'
                  }
                >
                  {!meeshoEnabled ? 'Disabled' : meeshoValid ? 'Connected' : 'Auth Needed'}
                </span>
              </span>
            </div>

            {/* Shadow Mode */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">SHADOW_MODE</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                  shadowMode
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
              >
                {shadowMode ? 'Active' : 'Off'}
              </span>
            </div>

            {/* Last Sync */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Last Sync</span>
              <span className="font-mono text-[11px] text-slate-600">{lastSyncFormatted}</span>
            </div>
          </div>

          {/* Raw JSON Toggle */}
          <div className="mt-3 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowRaw((prev) => !prev)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800 flex items-center justify-between w-full"
            >
              <span>Raw JSON</span>
              <span>{showRaw ? '▲' : '▼'}</span>
            </button>
            {showRaw && (
              <pre className="mt-2 p-2.5 rounded-xl bg-slate-900 text-slate-200 text-[10px] font-mono overflow-x-auto max-h-48 leading-relaxed">
                {JSON.stringify(health ?? { status: 'unreachable' }, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

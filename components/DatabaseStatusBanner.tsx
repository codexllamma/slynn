'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { checkBackendHealthAction, probeDatabaseAction } from '@/app/actions';
import type { DBProbeResponse, HealthResponse } from '@/lib/api';

interface DatabaseStatusBannerProps {
  initialHealth?: HealthResponse | null;
  initialError?: { code: string; message: string } | null;
  externalError?: { code: string; message: string } | null;
  onHealthUpdate?: (health: HealthResponse | null) => void;
  onRecovered?: () => void;
}

export function DatabaseStatusBanner({
  initialHealth = null,
  initialError = null,
  externalError = null,
  onHealthUpdate,
  onRecovered,
}: DatabaseStatusBannerProps) {
  const router = useRouter();
  const [health, setHealth] = useState<HealthResponse | null>(initialHealth);
  const [errorState, setErrorState] = useState<{ code: string; message: string } | null>(
    externalError || initialError
  );
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<DBProbeResponse | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const supabaseDashboardUrl = process.env.NEXT_PUBLIC_SUPABASE_DASHBOARD_URL || '';

  useEffect(() => {
    if (externalError) {
      setErrorState(externalError);
    }
  }, [externalError]);

  const refreshHealth = useCallback(async () => {
    const res = await checkBackendHealthAction();
    if (res.ok && res.health) {
      setHealth(res.health);
      onHealthUpdate?.(res.health);
      if (res.health.db?.connected === false) {
        setErrorState({
          code: 'DATABASE_UNAVAILABLE',
          message: res.health.db.error || 'The Postgres database is currently unreachable or paused.',
        });
      } else {
        setErrorState(null);
      }
    } else {
      setHealth(null);
      onHealthUpdate?.(null);
      setErrorState({
        code: res.code || 'BACKEND_UNREACHABLE',
        message: res.error || 'Unable to reach Slyn backend service.',
      });
    }
  }, [onHealthUpdate]);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const handleProbe = async () => {
    setProbing(true);
    setProbeError(null);
    setProbeResult(null);

    try {
      const res = await probeDatabaseAction();
      if (res.ok && res.result) {
        setProbeResult(res.result);
        if (res.result.connected) {
          setErrorState(null);
          await refreshHealth();
          router.refresh();
          onRecovered?.();
        } else {
          setProbeError(res.result.error || 'Database is still unreachable.');
        }
      } else {
        setProbeError(res.error || 'Probe request failed.');
      }
    } catch {
      setProbeError('Unable to reach backend to probe database.');
    } finally {
      setProbing(false);
    }
  };

  const isDbDown =
    health?.db?.connected === false ||
    errorState?.code === 'DATABASE_UNAVAILABLE' ||
    errorState?.code === 'BACKEND_UNREACHABLE';

  if (!isDbDown) {
    return null;
  }

  const isBackendDown = errorState?.code === 'BACKEND_UNREACHABLE';

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-5 shadow-sm text-slate-800">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
            <h3 className="text-sm font-bold text-amber-900">
              {isBackendDown
                ? 'Backend Service Unreachable — Unable to connect to the Slyn API.'
                : 'Database Connection Failure — The Postgres database is currently unreachable or paused.'}
            </h3>
          </div>
          <p className="text-xs text-amber-800/90">
            {errorState?.message ||
              'If your Supabase project was auto-paused due to inactivity, probe to wake/reconnect or resume it from Supabase.'}
          </p>

          {probeResult && (
            <p className="text-xs font-medium text-slate-700 pt-1">
              Probe result:{' '}
              <span className={probeResult.connected ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                {probeResult.connected
                  ? `Connected (${probeResult.latency_ms}ms${probeResult.recovered ? ', recovered' : ''})`
                  : `Offline (${probeResult.latency_ms}ms)${probeResult.error ? ` — ${probeResult.error}` : ''}`}
              </span>
            </p>
          )}
          {probeError && !probeResult && (
            <p className="text-xs font-medium text-rose-700 pt-1">{probeError}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleProbe}
            disabled={probing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {probing ? (
              <>
                <span className="inline-block animate-spin">⟳</span>
                Probing...
              </>
            ) : (
              'Probe & Reconnect Database'
            )}
          </button>

          {supabaseDashboardUrl && (
            <a
              href={supabaseDashboardUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 text-xs font-semibold transition-colors"
            >
              Open Supabase Project ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

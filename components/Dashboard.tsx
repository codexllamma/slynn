'use client';

import { useState, useCallback } from 'react';
import type { HealthResponse, Order, Product } from '@/lib/api';
import { ChatbotInput } from './ChatbotInput';
import { ProductCatalog } from './ProductCatalog';
import { LedgerTable } from './LedgerTable';
import { DatabaseStatusBanner } from './DatabaseStatusBanner';

export function Dashboard({
  products,
  initialOrders,
  initialHealth = null,
  initialError = null,
}: {
  products: Product[];
  initialOrders: Order[];
  initialHealth?: HealthResponse | null;
  initialError?: { code: string; message: string } | null;
}) {
  const [activeView, setActiveView] = useState<'CHAT' | 'CATALOG' | 'FINANCIALS' | 'ORDERS'>('CATALOG');
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(initialHealth);
  const [apiError, setApiError] = useState<{ code: string; message: string } | null>(initialError);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const handleApiError = useCallback((code?: string, message?: string) => {
    if (code === 'DATABASE_UNAVAILABLE' || code === 'BACKEND_UNREACHABLE') {
      setApiError({
        code,
        message: message || 'The Postgres database is currently unreachable or paused.',
      });
    }
  }, []);

  const dbOnline = health ? health.db?.connected !== false : false;
  const flipkartConnected = Boolean(health?.flipkart?.connected ?? health?.flipkart?.session_valid);
  const meeshoEnabled = health?.meesho?.enabled !== false;
  const meeshoConnected = Boolean(health?.meesho?.connected ?? health?.meesho_session_valid);
  const shadowMode = Boolean(health?.shadow_mode);

  return (
    <div className="max-w-7xl mx-auto space-y-8 relative font-sans">
      {/* Toast Notification */}
      <div
        className={`fixed bottom-6 right-6 z-[100] transition-all duration-500 ease-out transform ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'
        }`}
      >
        {toast && (
          <div
            className={`flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-md border ${
              toast.type === 'success'
                ? 'bg-emerald-500/90 border-emerald-400 text-white'
                : toast.type === 'error'
                  ? 'bg-rose-500/90 border-rose-400 text-white'
                  : 'bg-slate-800/90 border-slate-700 text-white'
            }`}
          >
            <span className="text-xl">{toast.type === 'success' ? '✓' : toast.type === 'error' ? '✕' : 'ℹ'}</span>
            <p className="font-medium tracking-wide text-sm">{toast.message}</p>
          </div>
        )}
      </div>

      {/* Header + Live Status Pills */}
      <header className="flex flex-col items-center gap-3 pt-6 pb-2">
        <h1 className="text-3xl tracking-widest uppercase font-light text-slate-800">Slyn</h1>
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              dbOnline
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dbOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            DB: {dbOnline ? 'Online' : 'Offline'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              flipkartConnected
                ? 'bg-sky-50 text-sky-700 border-sky-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${flipkartConnected ? 'bg-sky-500' : 'bg-amber-500'}`} />
            Flipkart: {flipkartConnected ? 'Connected' : 'Auth Needed'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              !meeshoEnabled
                ? 'bg-slate-100 text-slate-500 border-slate-200'
                : meeshoConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                !meeshoEnabled ? 'bg-slate-400' : meeshoConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            Meesho: {!meeshoEnabled ? 'Disabled' : meeshoConnected ? 'Connected' : 'Auth Needed'}
          </span>

          {shadowMode && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
              SHADOW MODE
            </span>
          )}
        </div>
      </header>

      {/* Database Failure & Probe Recovery Banner */}
      <DatabaseStatusBanner
        initialHealth={initialHealth}
        initialError={initialError}
        externalError={apiError}
        onHealthUpdate={setHealth}
        onRecovered={() => {
          setApiError(null);
          showToast('Database reconnected! Refreshing data...', 'success');
        }}
      />

      {/* Central Collapsible Chatbot */}
      <div className="flex justify-center mb-8 relative z-50">
        {!isChatbotOpen ? (
          <button
            onClick={() => setIsChatbotOpen(true)}
            className="w-full max-w-lg bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-full py-4 px-6 text-slate-400 font-medium text-sm shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.1)] hover:border-sky-200 hover:text-slate-600 transition-all duration-500 ease-out flex items-center justify-center gap-3"
          >
            <span className="text-sky-400 text-lg">✦</span> What could I help you with today?
          </button>
        ) : (
          <div className="w-full max-w-4xl relative animate-in fade-in zoom-in duration-300">
            <button
              onClick={() => setIsChatbotOpen(false)}
              className="absolute -top-4 -right-4 bg-slate-800 text-white rounded-full w-8 h-8 flex items-center justify-center font-bold z-50 hover:bg-slate-900 transition-transform hover:scale-110 shadow-lg"
            >
              ✕
            </button>
            <ChatbotInput
              products={products}
              activeView={activeView}
              onViewChange={setActiveView}
              onClose={() => setIsChatbotOpen(false)}
              showToast={showToast}
              onApiError={handleApiError}
            />
          </div>
        )}
      </div>

      {/* Dynamic Views below Chatbot */}
      <div className="transition-all duration-700 ease-in-out relative z-10">
        {activeView === 'CATALOG' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <ProductCatalog
              products={products}
              health={health}
              showToast={showToast}
              onApiError={handleApiError}
            />
          </div>
        )}

        {(activeView === 'FINANCIALS' || activeView === 'ORDERS') && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <LedgerTable initialOrders={initialOrders} defaultView={activeView} />
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import { useEffect } from 'react';
import { DatabaseStatusBanner } from '@/components/DatabaseStatusBanner';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled app error:', error);
  }, [error]);

  return (
    <main className="min-h-screen bg-[#f9f8f6] p-6 md:p-12 flex items-center justify-center">
      <div className="w-full max-w-2xl space-y-6">
        <DatabaseStatusBanner
          initialError={{
            code: 'DATABASE_UNAVAILABLE',
            message: 'The application encountered a temporary connection issue.',
          }}
        />
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-800">Something went wrong</h2>
          <p className="text-sm text-slate-500">
            Don&apos;t worry — your data is safe. You can retry loading this view or probe the database connection above.
          </p>
          <button
            onClick={() => reset()}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    </main>
  );
}

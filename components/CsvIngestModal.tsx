'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ingestCsvAction } from '@/app/actions';
import type { CsvIngestResponse } from '@/lib/api';

interface CsvIngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast?: (msg: string, type: 'info' | 'success' | 'error') => void;
  onApiError?: (code?: string, message?: string) => void;
}

export function CsvIngestModal({ isOpen, onClose, showToast, onApiError }: CsvIngestModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<CsvIngestResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const resetState = () => {
    setFile(null);
    setDryRunResult(null);
    setErrorMessage(null);
    setValidating(false);
    setCommitting(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const runDryRun = async (selectedFile: File) => {
    setFile(selectedFile);
    setDryRunResult(null);
    setErrorMessage(null);
    setValidating(true);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await ingestCsvAction(formData, true);
      if (res.success && res.data) {
        setDryRunResult(res.data);
      } else {
        setErrorMessage(res.error || 'CSV validation failed.');
        onApiError?.(res.code, res.error);
      }
    } catch {
      setErrorMessage('Failed to validate CSV file.');
    } finally {
      setValidating(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      void runDryRun(selected);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      void runDryRun(dropped);
    }
  };

  const handleConfirm = async () => {
    if (!file || !dryRunResult || dryRunResult.error_rows > 0) return;

    setCommitting(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await ingestCsvAction(formData, false);
      if (res.success && res.data) {
        const upserted = res.data.upserted_count ?? res.data.valid_rows;
        const synced = res.data.synced_count ?? 0;
        const shadowSuffix = res.data.shadow_mode ? ' (Logged in Shadow Mode)' : '';
        showToast?.(
          `Upserted ${upserted} SKUs${synced > 0 ? ` · Synced ${synced}` : ''}${shadowSuffix}`,
          'success'
        );
        router.refresh();
        handleClose();
      } else {
        setErrorMessage(res.error || 'Failed to commit inventory update.');
        onApiError?.(res.code, res.error);
      }
    } catch {
      setErrorMessage('Unexpected error while updating inventory.');
    } finally {
      setCommitting(false);
    }
  };

  const canConfirm = Boolean(file && dryRunResult && dryRunResult.error_rows === 0 && dryRunResult.valid_rows > 0);
  const totalRows = dryRunResult
    ? dryRunResult.total_rows ?? dryRunResult.valid_rows + dryRunResult.error_rows
    : 0;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div className="relative z-10 bg-white w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Ingest Inventory CSV</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a Google Sheets / CSV export with <code className="font-mono">master_sku</code>,{' '}
              <code className="font-mono">title</code>, and <code className="font-mono">stock_qty</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1 rounded-lg"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-sky-400 bg-sky-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <p className="text-sm font-semibold text-slate-700">
              {file ? file.name : 'Drag & drop your .csv file here, or click to browse'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              We&apos;ll automatically run a dry-run validation before updating any inventory.
            </p>
          </div>

          {/* Validating Spinner */}
          {validating && (
            <div className="flex items-center justify-center gap-2 py-4 text-sm font-medium text-sky-700 bg-sky-50 rounded-xl border border-sky-100">
              <span className="inline-block animate-spin">⟳</span>
              Validating CSV rows...
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          {/* Dry-Run Summary */}
          {dryRunResult && !validating && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Rows</p>
                  <p className="text-xl font-bold text-slate-800 mt-0.5">{totalRows}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <p className="text-[11px] font-semibold text-emerald-600 uppercase">Valid Rows</p>
                  <p className="text-xl font-bold text-emerald-700 mt-0.5">{dryRunResult.valid_rows}</p>
                </div>
                <div
                  className={`p-3 rounded-xl border text-center ${
                    dryRunResult.error_rows > 0
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold uppercase ${
                      dryRunResult.error_rows > 0 ? 'text-rose-600' : 'text-slate-500'
                    }`}
                  >
                    Error Rows
                  </p>
                  <p
                    className={`text-xl font-bold mt-0.5 ${
                      dryRunResult.error_rows > 0 ? 'text-rose-700' : 'text-slate-800'
                    }`}
                  >
                    {dryRunResult.error_rows}
                  </p>
                </div>
              </div>

              {dryRunResult.error_rows > 0 && dryRunResult.errors?.length > 0 && (
                <div className="rounded-xl border border-rose-200 overflow-hidden">
                  <div className="bg-rose-50 px-4 py-2 text-xs font-bold text-rose-800 border-b border-rose-200">
                    Fix these rows before updating inventory
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2 px-3 font-semibold">Row #</th>
                          <th className="py-2 px-3 font-semibold">SKU</th>
                          <th className="py-2 px-3 font-semibold">Issue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dryRunResult.errors.map((err, idx) => (
                          <tr key={idx} className="border-b border-slate-100 last:border-b-0">
                            <td className="py-2 px-3 font-mono font-semibold text-slate-700">{err.row}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{err.sku || '-'}</td>
                            <td className="py-2 px-3 text-rose-700">
                              {err.message ?? err.error ?? err.issue ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {dryRunResult.error_rows === 0 && dryRunResult.valid_rows > 0 && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                  ✓ All {dryRunResult.valid_rows} rows passed validation and are ready to update.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm || committing}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {committing ? (
              <>
                <span className="inline-block animate-spin">⟳</span>
                Updating...
              </>
            ) : (
              'Confirm & Update Inventory'
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

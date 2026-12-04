import { useEffect, useId, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { createBackupJson, parseBackupJson } from '../lib/storage';
import type { AmmoPreset, BackupPayload, SavedProfile } from '../types/target';

interface BackupDialogProps {
  open: boolean;
  customLoads: AmmoPreset[];
  profiles: SavedProfile[];
  onClose: () => void;
  onImport: (payload: BackupPayload, mode: 'merge' | 'replace') => void;
}

export function BackupDialog({
  open,
  customLoads,
  profiles,
  onClose,
  onImport,
}: BackupDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const [parsedPayload, setParsedPayload] = useState<BackupPayload | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setParsedPayload(null);
    setFileName('');
    setImportMode('merge');
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleExport = () => {
    const json = createBackupJson(customLoads, profiles);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zerosheet-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setParsedPayload(null);
    const file = e.target.files?.[0];
    if (!file) {
      setFileName('');
      return;
    }
    setFileName(file.name);
    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setParsedPayload(result.payload);
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const handleConfirmImport = () => {
    if (!parsedPayload) return;
    onImport(parsedPayload, importMode);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(500px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h1 id={titleId} className="text-base font-bold text-slate-950">
            Backup &amp; Restore Data
          </h1>
          <p className="text-xs text-slate-500">
            Transfer custom ammo loads and saved pistol profiles between browsers or computers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-5 p-5">
        {/* EXPORT SECTION */}
        <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Export Backup (.json)
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Currently saved in this browser:{' '}
            <strong>{customLoads.length}</strong> custom{' '}
            {customLoads.length === 1 ? 'load' : 'loads'} and{' '}
            <strong>{profiles.length}</strong> saved pistol{' '}
            {profiles.length === 1 ? 'profile' : 'profiles'}.
          </p>
          <button
            type="button"
            autoFocus
            onClick={handleExport}
            disabled={customLoads.length === 0 && profiles.length === 0}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Backup File
          </button>
        </section>

        {/* IMPORT SECTION */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Import Backup (.json)
          </h2>

          <div className="mt-2.5">
            <label htmlFor="backup-file-input" className="mb-1.5 block text-xs font-medium text-slate-700">
              Select a ZeroSheet backup file
            </label>
            <input
              ref={fileInputRef}
              id="backup-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-700 file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-slate-300 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-100"
            />
          </div>

          {error && (
            <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          {parsedPayload && (
            <div className="mt-3 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="text-xs text-emerald-950">
                Ready to import from <strong>{fileName}</strong>:{' '}
                <strong>{parsedPayload.customLoads.length}</strong> custom{' '}
                {parsedPayload.customLoads.length === 1 ? 'load' : 'loads'} and{' '}
                <strong>{parsedPayload.profiles.length}</strong> saved{' '}
                {parsedPayload.profiles.length === 1 ? 'profile' : 'profiles'}.
              </p>

              <fieldset>
                <legend className="mb-1.5 text-xs font-semibold text-slate-800">Import Mode</legend>
                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-800">
                    <input
                      type="radio"
                      name="importMode"
                      value="merge"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Merge</strong> — Keep existing data and add new entries (skip duplicates)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-800">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Replace</strong> — Overwrite existing custom loads and saved profiles
                    </span>
                  </label>
                </div>
              </fieldset>

              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-800"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {importMode === 'merge' ? 'Merge Into Browser' : 'Replace Saved Data'}
              </button>
            </div>
          )}
        </section>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

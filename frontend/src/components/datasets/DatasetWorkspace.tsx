import { useState } from 'react';
import { Database, Plus, RefreshCw } from 'lucide-react';
import { useDataset } from '../../datasets/DatasetContext';
import { ApiError } from '../../services/http';
import type { DatasetCreate } from '../../services/types';
import { ErrorMessage, LoadingState } from '../../lib/use-resource';
import { useDialogAccessibility } from '../../lib/dialog-accessibility';

export function DatasetCreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createDataset } = useDataset();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const dialogRef = useDialogAccessibility(open, onClose);

  if (!open) return null;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    const input: DatasetCreate = {
      name: name.trim(),
      description: description.trim() || null,
      source: source.trim() || null,
    };
    try {
      await createDataset(input);
      setName(''); setDescription(''); setSource('');
      onClose();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError('Dataset could not be created.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef as React.Ref<HTMLElement>} role="dialog" aria-modal="true" aria-labelledby="new-dataset-title" tabIndex={-1} className="w-full max-w-lg rounded-2xl border border-purple-200 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between">
          <div><h2 id="new-dataset-title" className="text-lg font-extrabold text-[#1E1B4B]">Create investigation dataset</h2><p className="mt-1 text-sm text-purple-900/60">New records will remain scoped to your account.</p></div>
          <button type="button" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-purple-50" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-xs font-bold text-purple-900">Dataset name
            <input autoFocus required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-purple-200 px-3 py-2.5 text-sm font-normal text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-purple-300" />
          </label>
          <label className="block text-xs font-bold text-purple-900">Description <span className="font-normal text-slate-400">(optional)</span>
            <textarea maxLength={4000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1.5 w-full rounded-xl border border-purple-200 px-3 py-2.5 text-sm font-normal text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-purple-300" />
          </label>
          <label className="block text-xs font-bold text-purple-900">Source <span className="font-normal text-slate-400">(optional)</span>
            <input maxLength={120} value={source} onChange={(event) => setSource(event.target.value)} className="mt-1.5 w-full rounded-xl border border-purple-200 px-3 py-2.5 text-sm font-normal text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-purple-300" />
          </label>
          <ErrorMessage error={error} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-purple-200 px-4 py-2 text-xs font-bold text-purple-800 hover:bg-purple-50">Cancel</button>
            <button type="submit" disabled={busy || !name.trim()} className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-50">{busy ? 'Creating…' : 'Create dataset'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function DatasetWorkspace() {
  const { datasets, dataset, isLoading, error, selectDataset, refresh } = useDataset();
  const [showCreate, setShowCreate] = useState(false);
  if (isLoading) return <LoadingState label="Loading your datasets…" />;

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-purple-200 bg-white p-8 shadow-sm">
      <div className="mx-auto max-w-xl text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-[#7C3AED]"><Database className="h-7 w-7" /></div>
        <h1 className="mt-4 text-2xl font-black text-[#1E1B4B]">Select an investigation dataset</h1>
        <p className="mt-2 text-sm text-purple-900/60">Accounts, transactions, graph results, findings, and cases are loaded from the selected dataset.</p>
      </div>
      <div className="mt-6"><ErrorMessage error={error} /></div>
      {datasets.length > 0 ? (
        <div className="mt-6 space-y-2">
          {datasets.map((item) => (
            <button key={item.id} onClick={() => selectDataset(item.id)} className="flex w-full items-center justify-between rounded-xl border border-purple-100 px-4 py-3 text-left hover:border-purple-300 hover:bg-purple-50/50">
              <span><span className="block text-sm font-bold text-[#1E1B4B]">{item.name}</span><span className="mt-1 block text-xs text-slate-500">{item.account_count} accounts · {item.transaction_count} transactions · {item.status}{item.is_synthetic ? ' · synthetic' : ''}</span></span>
              <span className="text-xs font-bold text-[#7C3AED]">Open →</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-7 rounded-xl bg-purple-50 p-4 text-center text-sm text-purple-900/70">No accessible datasets yet. Create one to begin.</p>
      )}
      <div className="mt-6 flex justify-center gap-3">
        <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#6D28D9]"><Plus className="h-4 w-4" />Create dataset</button>
        <button onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-purple-200 px-4 py-2.5 text-xs font-bold text-purple-800 hover:bg-purple-50"><RefreshCw className="h-4 w-4" />Refresh</button>
      </div>
      <DatasetCreateDialog open={showCreate} onClose={() => setShowCreate(false)} />
      {dataset && <span className="sr-only">Active dataset: {dataset.name}</span>}
    </div>
  );
}

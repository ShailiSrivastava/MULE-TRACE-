import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { datasetApi } from '../services/api';
import { ApiError } from '../services/http';
import type { Dataset, DatasetCreate } from '../services/types';

const STORAGE_KEY = 'muletrace_active_dataset';

function readSelectedDatasetId(): string | null {
  try { return sessionStorage.getItem(STORAGE_KEY); } catch { return null; }
}

function saveSelectedDatasetId(id: string | null) {
  try {
    if (id) sessionStorage.setItem(STORAGE_KEY, id);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch { /* Session storage is optional; the API remains authoritative. */ }
}

interface DatasetContextValue {
  datasets: Dataset[];
  dataset: Dataset | null;
  isLoading: boolean;
  error: ApiError | null;
  selectDataset: (id: string) => void;
  refresh: () => Promise<void>;
  createDataset: (input: DatasetCreate) => Promise<Dataset>;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export function DatasetProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setDatasets([]);
      setDataset(null);
      saveSelectedDatasetId(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const first = await datasetApi.list(1, 100);
      const all = [...first.items];
      for (let page = 2; page <= first.total_pages; page += 1) {
        const next = await datasetApi.list(page, 100);
        all.push(...next.items);
      }
      setDatasets(all);
      const saved = readSelectedDatasetId();
      const selected = all.find((item) => item.id === saved) ?? all[0] ?? null;
      setDataset(selected);
      saveSelectedDatasetId(selected?.id ?? null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError('Could not load datasets.'));
      setDatasets([]);
      setDataset(null);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selectDataset = useCallback((id: string) => {
    const next = datasets.find((item) => item.id === id);
    if (!next) {
      setDataset(null);
      saveSelectedDatasetId(null);
      setError(new ApiError('That dataset is not available to this account.', { status: 404, code: 'DATASET_UNAVAILABLE' }));
      return;
    }
    setError(null);
    setDataset(next);
    saveSelectedDatasetId(next.id);
  }, [datasets]);

  const createDataset = useCallback(async (input: DatasetCreate) => {
    const created = await datasetApi.create(input);
    setDatasets((current) => [created, ...current]);
    setDataset(created);
    saveSelectedDatasetId(created.id);
    return created;
  }, []);

  const value = useMemo(() => ({ datasets, dataset, isLoading, error, selectDataset, refresh, createDataset }), [datasets, dataset, isLoading, error, selectDataset, refresh, createDataset]);
  return <DatasetContext.Provider value={value}>{children}</DatasetContext.Provider>;
}

export function useDataset() {
  const context = useContext(DatasetContext);
  if (!context) throw new Error('useDataset must be used within DatasetProvider.');
  return context;
}

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../services/http';

export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, dependencies: React.DependencyList) {
  const [snapshot, setSnapshot] = useState<{ key: string; value: T } | null>(null);
  const [errorSnapshot, setErrorSnapshot] = useState<{ key: string; value: ApiError | null } | null>(null);
  const [loadSnapshot, setLoadSnapshot] = useState<{ key: string; loading: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  // Keep previous data for an explicit refresh, but never render data fetched
  // for a prior dataset, selection, or filter set.
  const requestKey = JSON.stringify(dependencies);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoadSnapshot({ key: requestKey, loading: true });
    setErrorSnapshot({ key: requestKey, value: null });
    loader(controller.signal)
      .then((value) => { if (current) setSnapshot({ key: requestKey, value }); })
      .catch((cause: unknown) => {
        if (!current || controller.signal.aborted) return;
        setErrorSnapshot({ key: requestKey, value: cause instanceof ApiError ? cause : new ApiError('The requested data could not be loaded.') });
      })
      .finally(() => { if (current) setLoadSnapshot({ key: requestKey, loading: false }); });
    return () => { current = false; controller.abort(); };
    // Screen components pass stable loaders and list every variable in dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, version]);

  return {
    data: snapshot?.key === requestKey ? snapshot.value : null,
    error: errorSnapshot?.key === requestKey ? errorSnapshot.value : null,
    loading: loadSnapshot?.key !== requestKey || loadSnapshot.loading,
    reload,
  };
}

export function ErrorMessage({ error }: { error: ApiError | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <p className="font-semibold">{error.message}</p>
      {error.requestId && <p className="mt-1 text-xs">Request ID: {error.requestId}</p>}
    </div>
  );
}

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return <div role="status" className="rounded-2xl border border-purple-100 bg-white p-8 text-center text-sm text-purple-900/60"><span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-purple-300 border-t-[#7C3AED] align-middle" />{label}</div>;
}

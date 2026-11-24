import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, RefreshCw, Search, UploadCloud, X } from 'lucide-react';
import { accountApi, analyticsApi, findingApi, importApi, syntheticApi, transactionApi } from '../../services/api';
import { ApiError } from '../../services/http';
import type { Account, ImportJob, SyntheticPattern, Transaction } from '../../services/types';
import { useDataset } from '../../datasets/DatasetContext';
import { ErrorMessage, LoadingState, useResource } from '../../lib/use-resource';
import { useDialogAccessibility } from '../../lib/dialog-accessibility';

type ViewTab = 'transactions' | 'accounts' | 'imports';
const PAGE_SIZE = 25;
const MAX_CSV_BYTES = 10 * 1024 * 1024;
const ACCOUNT_HEADERS = ['external_id'];
const TRANSACTION_HEADERS = ['external_transaction_id', 'sender_external_id', 'receiver_external_id', 'amount', 'currency', 'occurred_at'];
const SYNTHETIC_PATTERNS: SyntheticPattern[] = ['rapid_successive', 'fan_in', 'fan_out', 'circular', 'multi_hop', 'unusual_amount', 'unusual_frequency'];

function dateParam(value: string) { return value ? new Date(value).toISOString() : undefined; }

function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  return <div className="flex items-center justify-between border-t border-purple-100 px-4 py-3 text-xs"><span className="text-slate-500">Page {page} of {Math.max(1, pageCount)}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => onChange(page - 1)} className="rounded-lg border border-purple-200 px-3 py-1.5 font-semibold text-purple-800 disabled:opacity-40">Previous</button><button disabled={page >= pageCount} onClick={() => onChange(page + 1)} className="rounded-lg border border-purple-200 px-3 py-1.5 font-semibold text-purple-800 disabled:opacity-40">Next</button></div></div>;
}

export const TransactionsView: React.FC<{ onNavigateHome: () => void }> = ({ onNavigateHome }) => {
  const { dataset, refresh: refreshDatasets } = useDataset();
  const datasetId = dataset?.id ?? '';
  const [tab, setTab] = useState<ViewTab>('transactions');
  const [page, setPage] = useState(1);
  const [accountPage, setAccountPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [currency, setCurrency] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortBy, setSortBy] = useState<'occurred_at' | 'amount' | 'currency'>('occurred_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [uploadType, setUploadType] = useState<'accounts' | 'transactions'>('transactions');
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<ApiError | null>(null);
  const [lastImport, setLastImport] = useState<ImportJob | null>(null);
  const [createExternalId, setCreateExternalId] = useState('');
  const [createAccountType, setCreateAccountType] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [mutationError, setMutationError] = useState<ApiError | null>(null);
  const [mutationSuccess, setMutationSuccess] = useState('');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [transactionDetail, setTransactionDetail] = useState<Transaction | null>(null);
  const [detailError, setDetailError] = useState<ApiError | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accountEditExternalId, setAccountEditExternalId] = useState('');
  const [accountEditType, setAccountEditType] = useState('');
  const [accountUpdating, setAccountUpdating] = useState(false);
  const [accountSummary, setAccountSummary] = useState<Record<string, unknown> | null>(null);
  const [accountDetailLoading, setAccountDetailLoading] = useState(false);
  const [syntheticOpen, setSyntheticOpen] = useState(false);
  const [syntheticBusy, setSyntheticBusy] = useState(false);
  const [syntheticError, setSyntheticError] = useState<ApiError | null>(null);
  const [syntheticResult, setSyntheticResult] = useState<Awaited<ReturnType<typeof syntheticApi.generate>> | null>(null);
  const [syntheticAccounts, setSyntheticAccounts] = useState(100);
  const [syntheticTransactions, setSyntheticTransactions] = useState(1000);
  const [syntheticCurrencies, setSyntheticCurrencies] = useState('USD');
  const [syntheticPatterns, setSyntheticPatterns] = useState<SyntheticPattern[]>(['rapid_successive', 'fan_in', 'fan_out']);
  const detailRequest = useRef(0);
  const detailController = useRef<AbortController | null>(null);
  const closeDetails = () => { detailRequest.current += 1; detailController.current?.abort(); detailController.current = null; setSelectedTransaction(null); setSelectedAccount(null); };
  const detailDialogRef = useDialogAccessibility(Boolean(selectedTransaction || selectedAccount), closeDetails);
  useEffect(() => {
    detailController.current?.abort(); detailController.current = null;
    detailRequest.current += 1;
    setSelectedTransaction(null); setSelectedAccount(null); setTransactionDetail(null); setAccountSummary(null);
    setDetailError(null);
    setPage(1); setAccountPage(1); setAccountFilter(''); setCurrency(''); setMinAmount(''); setMaxAmount(''); setFrom(''); setTo(''); setSearchTerm('');
    return () => detailController.current?.abort();
  }, [datasetId]);

  const transactionFilters = useMemo(() => ({
    page, page_size: PAGE_SIZE,
    account_id: accountFilter || undefined,
    currency: currency.trim().toUpperCase() || undefined,
    min_amount: minAmount || undefined,
    max_amount: maxAmount || undefined,
    start_at: dateParam(from), end_at: dateParam(to),
    sort_by: sortBy, sort_order: sortOrder,
  }), [page, accountFilter, currency, minAmount, maxAmount, from, to, sortBy, sortOrder]);
  const transactionPage = useResource((signal) => transactionApi.list(datasetId, transactionFilters, signal), [datasetId, ...Object.values(transactionFilters)]);
  const accountPageData = useResource((signal) => accountApi.list(datasetId, { page: accountPage, page_size: PAGE_SIZE, external_id: accountSearch.trim() || undefined }, signal), [datasetId, accountPage, accountSearch]);
  const importPage = useResource((signal) => importApi.list(datasetId, 1, 25, signal), [datasetId, lastImport?.id]);

  const visibleTransactions = (transactionPage.data?.items ?? []).filter((item) => {
    const term = searchTerm.trim().toLocaleLowerCase();
    return !term || [item.id, item.external_transaction_id, item.sender_account_id, item.receiver_account_id].some((value) => value?.toLocaleLowerCase().includes(term));
  });

  const showTransaction = async (row: Transaction) => {
    detailController.current?.abort();
    const controller = new AbortController();
    detailController.current = controller;
    const requestId = ++detailRequest.current;
    setSelectedTransaction(row); setDetailError(null); setTransactionDetail(null);
    try { const result = await transactionApi.get(datasetId, row.id, controller.signal); if (detailRequest.current === requestId) setTransactionDetail(result); }
    catch (error) { if (detailRequest.current === requestId && !controller.signal.aborted) setDetailError(error instanceof ApiError ? error : new ApiError('Transaction details could not be loaded.')); }
  };

  const showAccount = async (row: Account) => {
    detailController.current?.abort();
    const controller = new AbortController();
    detailController.current = controller;
    const requestId = ++detailRequest.current;
    setSelectedAccount(row); setAccountSummary(null); setAccountDetailLoading(true); setDetailError(null);
    setAccountEditExternalId(row.external_id); setAccountEditType(row.account_type ?? '');
    try {
      const [summary, risk] = await Promise.allSettled([analyticsApi.account(datasetId, row.id, controller.signal), findingApi.accountRisk(datasetId, row.id, controller.signal)]);
      if (detailRequest.current !== requestId) return;
      setAccountSummary({ analytics: summary.status === 'fulfilled' ? summary.value : null, latest_risk: risk.status === 'fulfilled' ? risk.value : null });
      if (summary.status === 'rejected' && risk.status === 'rejected') setDetailError(summary.reason instanceof ApiError ? summary.reason : new ApiError('Account details could not be loaded.'));
    } finally { if (detailRequest.current === requestId) setAccountDetailLoading(false); }
  };

  const updateAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAccount || !accountEditExternalId.trim() || accountUpdating) return;
    setAccountUpdating(true); setDetailError(null); setMutationSuccess('');
    try {
      const updated = await accountApi.update(datasetId, selectedAccount.id, {
        external_id: accountEditExternalId.trim(),
        account_type: accountEditType.trim() || null,
      });
      setSelectedAccount(updated);
      setAccountEditExternalId(updated.external_id); setAccountEditType(updated.account_type ?? ''); setMutationSuccess('Account updated successfully.');
      accountPageData.reload();
    } catch (error) {
      setDetailError(error instanceof ApiError ? error : new ApiError('Account could not be updated.'));
    } finally { setAccountUpdating(false); }
  };

  const checkCsv = async (selected: File | null) => {
    setFile(null); setUploadError(null); setLastImport(null);
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setUploadError(new ApiError('Choose a file with a .csv extension.', { code: 'INVALID_FILE_TYPE' })); return;
    }
    if (selected.size > MAX_CSV_BYTES) {
      setUploadError(new ApiError('The file exceeds the 10 MiB upload limit.', { code: 'FILE_TOO_LARGE' })); return;
    }
    try {
      const headerLine = (await selected.slice(0, 16 * 1024).text()).split(/\r?\n/, 1)[0] ?? '';
      const headers = headerLine.replace(/^\uFEFF/, '').split(',').map((value) => value.trim().toLowerCase());
      const required = uploadType === 'accounts' ? ACCOUNT_HEADERS : TRANSACTION_HEADERS;
      if (required.some((name) => !headers.includes(name))) {
        setUploadError(new ApiError(`CSV header must include: ${required.join(', ')}.`, { code: 'INVALID_CSV_HEADER' })); return;
      }
      setFile(selected);
    } catch {
      setUploadError(new ApiError('The CSV header could not be read.', { code: 'INVALID_CSV' }));
    }
  };

  const upload = async () => {
    if (!file || dataset?.is_synthetic || uploading) return;
    setUploading(true); setUploadError(null); setLastImport(null);
    try {
      const result = uploadType === 'accounts'
        ? await importApi.accounts(datasetId, file)
        : await importApi.transactions(datasetId, file);
      setLastImport(result); setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      transactionPage.reload(); accountPageData.reload(); importPage.reload();
      void refreshDatasets();
    } catch (error) {
      setUploadError(error instanceof ApiError ? error : new ApiError('The CSV import failed.'));
    } finally { setUploading(false); }
  };

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!createExternalId.trim() || creatingAccount) return;
    setCreatingAccount(true); setMutationError(null); setMutationSuccess('');
    try {
      await accountApi.create(datasetId, { external_id: createExternalId.trim(), account_type: createAccountType.trim() || null });
      setCreateExternalId(''); setCreateAccountType(''); setMutationSuccess('Account created successfully.'); accountPageData.reload(); void refreshDatasets();
    } catch (error) { setMutationError(error instanceof ApiError ? error : new ApiError('Account could not be created.')); }
    finally { setCreatingAccount(false); }
  };

  const runSynthetic = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (syntheticBusy) return; setSyntheticError(null); setSyntheticBusy(true); setSyntheticResult(null);
    const now = Date.now();
    try {
      const result = await syntheticApi.generate(datasetId, {
        account_count: syntheticAccounts,
        transaction_count: syntheticTransactions,
        start_at: new Date(now - 30 * 86400_000).toISOString(),
        end_at: new Date(now).toISOString(),
        currencies: syntheticCurrencies.split(',').map((value) => value.trim().toUpperCase()).filter(Boolean),
        seed: 42,
        patterns: syntheticPatterns,
      });
      setSyntheticResult(result);
      accountPageData.reload(); transactionPage.reload();
      void refreshDatasets();
    } catch (error) { setSyntheticError(error instanceof ApiError ? error : new ApiError('Synthetic data could not be generated.')); }
    finally { setSyntheticBusy(false); }
  };

  const setFilter = (setter: (value: string) => void, value: string) => { setter(value); setPage(1); };

  return (
    <div className="space-y-6 antialiased">
      <div className="flex flex-col justify-between gap-4 pb-2 sm:flex-row sm:items-center"><div><div className="flex items-center gap-3"><h1 className="text-2xl font-black tracking-tight text-[#1E1B4B]">Transactions Monitor</h1><span className="hidden rounded-full border border-purple-200 bg-purple-100 px-3 py-1 text-xs font-semibold text-[#7C3AED] sm:inline-flex">Audit Ledger</span></div><p className="mt-1 text-sm font-medium text-purple-900/60">{dataset?.name} · {dataset?.transaction_count.toLocaleString()} transactions · amounts remain exact decimal strings</p></div><button onClick={onNavigateHome} className="self-start rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-bold text-[#6D28D9] hover:bg-purple-100">← Back to Overview</button></div>

      <div className="flex flex-wrap gap-2 rounded-2xl border border-purple-200/80 bg-white p-2 shadow-sm">{([['transactions', 'Transactions'], ['accounts', 'Accounts'], ['imports', 'CSV imports']] as const).map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`rounded-xl px-4 py-2 text-xs font-bold ${tab === key ? 'bg-[#7C3AED] text-white' : 'text-purple-900/70 hover:bg-purple-50'}`}>{label}</button>)}<button onClick={() => setSyntheticOpen((value) => !value)} disabled={dataset?.account_count !== 0 || dataset?.transaction_count !== 0 || dataset?.is_synthetic} title="Synthetic generation is available only for an empty non-synthetic dataset." className="ml-auto rounded-xl border border-purple-200 px-4 py-2 text-xs font-bold text-purple-800 disabled:cursor-not-allowed disabled:opacity-40">{syntheticOpen ? 'Close synthetic data' : 'Generate synthetic data'}</button></div>

      {syntheticOpen && <form onSubmit={runSynthetic} className="rounded-2xl border border-purple-200/80 bg-white p-5 shadow-sm"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs font-bold text-purple-900">Accounts<input type="number" min={2} max={2000} value={syntheticAccounts} onChange={(e) => setSyntheticAccounts(Number(e.target.value))} className="mt-1 block w-full rounded-lg border border-purple-200 p-2 font-normal" /></label><label className="text-xs font-bold text-purple-900">Transactions<input type="number" min={1} max={20000} value={syntheticTransactions} onChange={(e) => setSyntheticTransactions(Number(e.target.value))} className="mt-1 block w-full rounded-lg border border-purple-200 p-2 font-normal" /></label><label className="text-xs font-bold text-purple-900">Currencies<input value={syntheticCurrencies} onChange={(e) => setSyntheticCurrencies(e.target.value)} className="mt-1 block w-full rounded-lg border border-purple-200 p-2 font-normal" aria-label="Synthetic currencies" /></label><fieldset><legend className="text-xs font-bold text-purple-900">Patterns</legend><div className="mt-1 flex flex-wrap gap-x-3 gap-y-2">{SYNTHETIC_PATTERNS.map((pattern) => <label key={pattern} className="flex items-center gap-1 text-[11px] text-purple-900"><input type="checkbox" checked={syntheticPatterns.includes(pattern)} onChange={(e) => setSyntheticPatterns((items) => e.target.checked ? [...items, pattern] : items.filter((item) => item !== pattern))} />{pattern.replace(/_/g, ' ')}</label>)}</div></fieldset></div><div className="mt-4 flex flex-wrap items-center gap-3"><button disabled={syntheticBusy || !syntheticCurrencies.trim()} className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{syntheticBusy ? 'Generating…' : 'Generate records'}</button><span className="text-xs text-slate-500">Date range: last 30 days · deterministic seed 42</span></div><ErrorMessage error={syntheticError} />{syntheticResult && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Created {syntheticResult.account_count} accounts, {syntheticResult.transaction_count} transactions, and {syntheticResult.ground_truth_label_count} separate ground-truth labels.</p>}</form>}

      {tab === 'transactions' && <>
        <div className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Account UUID<input value={accountFilter} onChange={(e) => setFilter(setAccountFilter, e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" placeholder="Filter sender or receiver UUID" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Currency<input value={currency} onChange={(e) => setFilter(setCurrency, e.target.value)} maxLength={3} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" placeholder="USD" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Minimum amount<input inputMode="decimal" value={minAmount} onChange={(e) => setFilter(setMinAmount, e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Maximum amount<input inputMode="decimal" value={maxAmount} onChange={(e) => setFilter(setMaxAmount, e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">From<input type="datetime-local" value={from} onChange={(e) => setFilter(setFrom, e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">To<input type="datetime-local" value={to} onChange={(e) => setFilter(setTo, e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" /></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Sort by<select value={sortBy} onChange={(e) => { setSortBy(e.target.value as typeof sortBy); setPage(1); }} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case"><option value="occurred_at">Occurred at</option><option value="amount">Amount</option><option value="currency">Currency</option></select></label><label className="text-[11px] font-bold uppercase tracking-wide text-purple-900/60">Order<select value={sortOrder} onChange={(e) => { setSortOrder(e.target.value as typeof sortOrder); setPage(1); }} className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case"><option value="desc">Newest first</option><option value="asc">Oldest first</option></select></label></div><button type="button" onClick={() => { setAccountFilter(''); setCurrency(''); setMinAmount(''); setMaxAmount(''); setFrom(''); setTo(''); setSortBy('occurred_at'); setSortOrder('desc'); setSearchTerm(''); setPage(1); }} className="mt-3 rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-bold text-purple-800">Clear transaction filters</button><label className="mt-3 block max-w-md text-[11px] font-bold uppercase tracking-wide text-purple-900/60"><span className="flex items-center gap-1"><Search className="h-3 w-3" />Search current page only</span><input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Transaction or account UUID" className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs font-normal normal-case" /></label></div>
        {transactionPage.loading && !transactionPage.data ? <LoadingState label="Loading transactions…" /> : <div className="overflow-hidden rounded-2xl border border-purple-200/80 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-purple-100 px-5 py-4"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Transaction ledger</h2><p className="text-xs text-slate-500">{transactionPage.data?.total.toLocaleString() ?? 0} matching records</p></div><button onClick={transactionPage.reload} className="rounded-lg p-2 text-purple-700 hover:bg-purple-50" aria-label="Refresh transactions"><RefreshCw className="h-4 w-4" /></button></div><ErrorMessage error={transactionPage.error} /><div className="overflow-x-auto"><table className="min-w-full text-left text-xs"><thead className="bg-purple-50/70 text-[10px] uppercase tracking-wide text-purple-900/60"><tr>{['Transaction ID', 'Timestamp', 'Sender UUID', 'Receiver UUID', 'Amount', 'Currency', 'Channel'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-purple-50">{visibleTransactions.map((row) => <tr key={row.id} className="hover:bg-purple-50/40"><td className="px-4 py-3"><button onClick={() => void showTransaction(row)} className="max-w-40 truncate font-mono text-[#6D28D9] underline decoration-purple-200">{row.external_transaction_id || row.id}</button></td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{new Date(row.occurred_at).toLocaleString()}</td><td className="max-w-40 truncate px-4 py-3 font-mono text-slate-600">{row.sender_account_id}</td><td className="max-w-40 truncate px-4 py-3 font-mono text-slate-600">{row.receiver_account_id}</td><td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-[#1E1B4B]">{row.amount}</td><td className="px-4 py-3 font-semibold">{row.currency}</td><td className="px-4 py-3 text-slate-600">{row.channel || '—'}</td></tr>)}</tbody></table></div>{visibleTransactions.length === 0 && <div className="p-10 text-center text-sm text-slate-500">{transactionPage.error ? 'Transaction data could not be loaded.' : transactionPage.data?.total ? 'No rows on this page match the local search.' : 'No transactions match these filters.'}</div>}{transactionPage.data && <Pagination page={transactionPage.data.page} pageCount={transactionPage.data.total_pages} onChange={setPage} />}</div>}
        </>}

      {tab === 'accounts' && <>
        <label className="block max-w-md rounded-2xl border border-purple-200/80 bg-white p-4 text-xs font-bold text-purple-900">Search accounts by external ID<input value={accountSearch} onChange={(event) => { setAccountSearch(event.target.value); setAccountPage(1); }} className="mt-1 block w-full rounded-xl border border-purple-200 px-3 py-2 font-normal" /></label>
        <form onSubmit={createAccount} className="flex flex-wrap items-end gap-3 rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><label className="min-w-52 flex-1 text-xs font-bold text-purple-900">Create account — external ID<input required maxLength={160} value={createExternalId} onChange={(e) => setCreateExternalId(e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 px-3 py-2 text-xs font-normal" /></label><label className="min-w-40 flex-1 text-xs font-bold text-purple-900">Account type<input maxLength={50} value={createAccountType} onChange={(e) => setCreateAccountType(e.target.value)} className="mt-1 block w-full rounded-xl border border-purple-200 px-3 py-2 text-xs font-normal" /></label><button disabled={creatingAccount || !createExternalId.trim()} className="rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{creatingAccount ? 'Creating…' : 'Create account'}</button><ErrorMessage error={mutationError} />{mutationSuccess && <p role="status" className="text-xs text-emerald-700">{mutationSuccess}</p>}</form>
        {accountPageData.loading && !accountPageData.data ? <LoadingState label="Loading accounts…" /> : <div className="overflow-hidden rounded-2xl border border-purple-200/80 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-purple-100 px-5 py-4"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Dataset accounts</h2><p className="text-xs text-slate-500">{accountPageData.data?.total.toLocaleString() ?? 0} accounts</p></div><button onClick={accountPageData.reload} className="rounded-lg p-2 text-purple-700 hover:bg-purple-50" aria-label="Refresh accounts"><RefreshCw className="h-4 w-4" /></button></div><ErrorMessage error={accountPageData.error} /><div className="overflow-x-auto"><table className="min-w-full text-left text-xs"><thead className="bg-purple-50/70 text-[10px] uppercase tracking-wide text-purple-900/60"><tr>{['External ID', 'Account UUID', 'Type', 'Institution', 'Country', 'Transactions'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-purple-50">{(accountPageData.data?.items ?? []).map((account) => <tr key={account.id} className="hover:bg-purple-50/40"><td className="px-4 py-3"><button onClick={() => void showAccount(account)} className="font-bold text-[#6D28D9] underline decoration-purple-200">{account.external_id}</button></td><td className="max-w-52 truncate px-4 py-3 font-mono text-slate-500">{account.id}</td><td className="px-4 py-3">{account.account_type || '—'}</td><td className="px-4 py-3">{account.institution_code || '—'}</td><td className="px-4 py-3">{account.country_code || '—'}</td><td className="px-4 py-3">{account.transaction_count}</td></tr>)}</tbody></table></div>{!accountPageData.data?.items.length && <p className="p-10 text-center text-sm text-slate-500">No accounts are available in this dataset.</p>}{accountPageData.data && <Pagination page={accountPageData.data.page} pageCount={accountPageData.data.total_pages} onChange={setAccountPage} />}</div>}
      </>}

      {tab === 'imports' && <div className="space-y-5">
        <section className="rounded-2xl border border-purple-200/80 bg-white p-5 shadow-sm"><div className="flex items-start gap-3"><span className="rounded-xl bg-purple-50 p-2 text-[#7C3AED]"><FileSpreadsheet className="h-5 w-5" /></span><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">CSV batch import</h2><p className="mt-1 text-xs text-slate-500">Account CSV requires external_id. Transaction CSV requires external_transaction_id, sender_external_id, receiver_external_id, amount, currency, occurred_at. Files are uploaded only after you press Import.</p></div></div><div className="mt-4 flex flex-wrap items-center gap-3"><select aria-label="CSV import type" value={uploadType} onChange={(e) => { setUploadType(e.target.value as typeof uploadType); setFile(null); setUploadError(null); }} disabled={dataset?.is_synthetic} className="rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-xs"><option value="transactions">Transaction CSV</option><option value="accounts">Account CSV</option></select><input ref={fileInput} type="file" accept=".csv,text/csv" onChange={(e) => void checkCsv(e.target.files?.[0] ?? null)} disabled={dataset?.is_synthetic} className="max-w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-purple-100 file:px-3 file:py-2 file:font-bold file:text-purple-800" /><button onClick={() => void upload()} disabled={!file || uploading || dataset?.is_synthetic} className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><UploadCloud className="h-4 w-4" />{uploading ? 'Importing…' : 'Import CSV'}</button></div>{dataset?.is_synthetic && <p className="mt-3 text-xs text-amber-700">CSV imports are disabled for synthetic datasets.</p>}{file && <p className="mt-3 text-xs text-purple-900">Selected: {file.name} · {(file.size / 1024).toFixed(1)} KiB</p>}<div className="mt-3"><ErrorMessage error={uploadError} /></div>{lastImport && <div role="status" className={`mt-4 rounded-xl border p-4 text-sm ${lastImport.status === 'completed' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}><strong>Import {lastImport.status}</strong><p className="mt-1 text-xs">{lastImport.original_filename}: accepted {lastImport.accepted_rows}, rejected {lastImport.rejected_rows}, skipped {lastImport.skipped_rows}, duplicates {lastImport.duplicate_rows}.</p>{lastImport.row_errors?.length ? <ul className="mt-2 max-h-32 list-inside list-disc overflow-auto text-xs">{lastImport.row_errors.map((issue, i) => <li key={`${issue.row}-${i}`}>Row {issue.row}: {issue.message}</li>)}</ul> : null}</div>}</section>
        <section className="overflow-hidden rounded-2xl border border-purple-200/80 bg-white shadow-sm"><div className="border-b border-purple-100 px-5 py-4"><h2 className="text-sm font-extrabold text-[#1E1B4B]">Import history</h2></div>{importPage.loading && !importPage.data ? <LoadingState label="Loading import history…" /> : <><ErrorMessage error={importPage.error} /><div className="divide-y divide-purple-50">{(importPage.data?.items ?? []).map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs"><div><p className="font-bold text-[#1E1B4B]">{job.original_filename}</p><p className="mt-1 text-slate-500">{job.import_type} · {new Date(job.created_at).toLocaleString()}</p></div><div className="text-right"><p className="font-bold uppercase text-purple-800">{job.status}</p><p className="mt-1 text-slate-500">{job.accepted_rows} accepted / {job.rejected_rows} rejected</p></div></div>)}</div>{!importPage.data?.items.length && <p className="p-8 text-center text-sm text-slate-500">No imports have been run for this dataset.</p>}</>}</section>
      </div>}

      {(selectedTransaction || selectedAccount) && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails(); }}>
          <section ref={detailDialogRef as React.Ref<HTMLElement>} role="dialog" aria-modal="true" tabIndex={-1} className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl border border-purple-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div><h2 className="text-lg font-extrabold text-[#1E1B4B]">{selectedTransaction ? 'Transaction details' : 'Account details'}</h2><p className="mt-1 break-all font-mono text-xs text-slate-500">{selectedTransaction?.id || selectedAccount?.id}</p></div>
              <button aria-label="Close details" onClick={closeDetails} className="rounded-lg p-2 text-slate-500 hover:bg-purple-50"><X className="h-4 w-4" /></button>
            </div>
            <ErrorMessage error={detailError} />
            {selectedTransaction ? transactionDetail ? (
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">{Object.entries(transactionDetail).filter(([key]) => key !== 'metadata').map(([key, value]) => <div key={key} className="rounded-xl bg-purple-50/60 p-3"><dt className="text-[10px] font-bold uppercase text-purple-900/60">{key.replace(/_/g, ' ')}</dt><dd className="mt-1 break-all font-mono text-xs text-[#1E1B4B]">{String(value ?? '—')}</dd></div>)}</dl>
            ) : <LoadingState label="Loading transaction details…" /> : selectedAccount ? accountDetailLoading ? <LoadingState label="Loading account details…" /> : (
              <div className="mt-5 space-y-4">
                <dl className="grid gap-3 sm:grid-cols-2">{Object.entries(selectedAccount).map(([key, value]) => <div key={key} className="rounded-xl bg-purple-50/60 p-3"><dt className="text-[10px] font-bold uppercase text-purple-900/60">{key.replace(/_/g, ' ')}</dt><dd className="mt-1 break-all font-mono text-xs text-[#1E1B4B]">{typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—')}</dd></div>)}</dl>
                <form onSubmit={updateAccount} className="rounded-xl border border-purple-100 p-4">
                  <h3 className="text-sm font-bold text-[#1E1B4B]">Update permitted account fields</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-semibold text-purple-900">External ID<input required maxLength={160} value={accountEditExternalId} onChange={(event) => setAccountEditExternalId(event.target.value)} className="mt-1 w-full rounded-lg border border-purple-200 px-3 py-2 font-normal" /></label>
                    <label className="text-xs font-semibold text-purple-900">Account type<input maxLength={50} value={accountEditType} onChange={(event) => setAccountEditType(event.target.value)} className="mt-1 w-full rounded-lg border border-purple-200 px-3 py-2 font-normal" /></label>
                  </div>
                  <button disabled={accountUpdating || !accountEditExternalId.trim()} className="mt-3 rounded-lg bg-[#7C3AED] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{accountUpdating ? 'Saving…' : 'Save account changes'}</button>
                </form>
                {accountSummary && <div className="rounded-xl border border-purple-100 p-4"><h3 className="text-sm font-bold text-[#1E1B4B]">Account analytics and latest risk</h3><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-slate-600">{JSON.stringify(accountSummary, null, 2)}</pre></div>}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, AlertTriangle, ArrowUpRight, Clock, Database, Network, Radio, RefreshCw, ShieldCheck, Wallet, Zap } from 'lucide-react';
import { analyticsApi, analysisApi, caseApi, graphApi, healthApi } from '../../services/api';
import { ApiError } from '../../services/http';
import { useResource, ErrorMessage, LoadingState } from '../../lib/use-resource';
import { useDataset } from '../../datasets/DatasetContext';
import type { NavTabId } from '../../types/navigation';

interface OverviewDashboardProps {
  onNavigateToTab: (tab: Extract<NavTabId, 'transactions' | 'graph' | 'alerts' | 'cases' | 'risk'>) => void;
}

function dateText(value: string | null | undefined) {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleString();
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({ onNavigateToTab }) => {
  const { dataset } = useDataset();
  const datasetId = dataset?.id ?? '';
  const analytics = useResource((signal) => analyticsApi.dataset(datasetId, signal), [datasetId]);
  const risk = useResource((signal) => analyticsApi.riskDistribution(datasetId, signal), [datasetId]);
  const graph = useResource((signal) => graphApi.overview(datasetId, {}, signal), [datasetId]);
  const cases = useResource((signal) => caseApi.list(datasetId, { page: 1, page_size: 1, status: 'open' }, signal), [datasetId]);
  const jobs = useResource((signal) => analysisApi.list(datasetId, 1, 25, signal), [datasetId]);
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<ApiError | null>(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState<ApiError | null>(null);
  const [cancelBusy, setCancelBusy] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  useEffect(() => { setSelectedJobId(null); }, [datasetId]);
  const jobDetail = useResource((signal) => selectedJobId ? analysisApi.get(datasetId, selectedJobId, signal) : Promise.resolve(null), [datasetId, selectedJobId]);
  const activeJob = jobs.data?.items.some((job) => ['QUEUED', 'RUNNING'].includes(job.status)) ?? ['QUEUED', 'RUNNING'].includes(analytics.data?.latest_analysis?.status ?? '');

  useEffect(() => {
    if (!activeJob) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') { analytics.reload(); jobs.reload(); }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeJob, analytics.reload, jobs.reload]);

  const checkReadiness = async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      await healthApi.ready();
      setApiReady(true);
    } catch (error) {
      setApiReady(false);
      setHealthError(error instanceof ApiError ? error : new ApiError('Backend readiness could not be checked.'));
    } finally { setHealthLoading(false); }
  };

  const submitAnalysis = async () => {
    if (!datasetId || activeJob || analysisBusy) return;
    setAnalysisBusy(true);
    setAnalysisError(null);
    try {
      await analysisApi.submit(datasetId, crypto.randomUUID());
      analytics.reload(); jobs.reload();
    } catch (error) {
      setAnalysisError(error instanceof ApiError ? error : new ApiError('Analysis could not be started.'));
    } finally { setAnalysisBusy(false); }
  };

  const cancelAnalysis = async (jobId: string) => {
    setCancelBusy(jobId); setAnalysisError(null);
    try { await analysisApi.cancel(datasetId, jobId); analytics.reload(); jobs.reload(); }
    catch (error) { setAnalysisError(error instanceof ApiError ? error : new ApiError('Analysis cancellation failed.')); }
    finally { setCancelBusy(null); }
  };

  const data = analytics.data;
  const currencyData = (data?.transaction_volume_by_currency ?? []).map((item) => ({
    currency: item.currency,
    count: item.transaction_count,
    chartAmount: Number(item.total_amount),
    exactAmount: item.total_amount,
  }));
  const severityData = Object.entries(data?.finding_summary.findings_by_severity ?? {}).map(([severity, count]) => ({ severity, count }));
  const riskData = risk.data?.accounts_by_risk_level ?? [];
  const latest = data?.latest_analysis;

  if (analytics.loading && !data) return <LoadingState label="Loading dataset analytics…" />;

  return (
    <div className="space-y-6 antialiased">
      <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-r from-[#3B0764] via-[#5B21B6] to-[#7C3AED] p-6 text-white shadow-xl shadow-purple-950/20 md:p-8">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-purple-400/20 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div><div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-purple-100"><Zap className="h-3.5 w-3.5 text-yellow-300" />Dataset analytics</div>
            <h1 className="mt-3 text-2xl font-black tracking-tight md:text-3xl">Financial Intelligence Overview</h1>
            <p className="mt-1 text-sm text-purple-100/90">{dataset?.name} · {dataset?.status}{dataset?.is_synthetic ? ' · Synthetic data' : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${apiReady === true ? 'border-emerald-300/40 bg-emerald-950/30 text-emerald-100' : apiReady === false ? 'border-rose-300/40 bg-rose-950/30 text-rose-100' : 'border-white/20 bg-white/10 text-white'}`}>
              <span className={`h-2 w-2 rounded-full ${apiReady === true ? 'bg-emerald-300' : apiReady === false ? 'bg-rose-300' : 'bg-slate-300'}`} />
              {apiReady === true ? 'API and dependencies ready' : apiReady === false ? 'Backend unavailable' : 'Readiness not checked'}
            </span>
            <button onClick={() => void checkReadiness()} disabled={healthLoading} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#5B21B6] shadow-lg transition hover:bg-purple-50 disabled:opacity-60"><Radio className="h-3.5 w-3.5" />{healthLoading ? 'Checking…' : 'Check readiness'}</button>
          </div>
        </div>
      </div>

      <div className="flex items-start justify-between gap-3"><ErrorMessage error={analytics.error ?? risk.error ?? graph.error ?? cases.error ?? jobs.error ?? healthError} /><button onClick={() => { analytics.reload(); risk.reload(); graph.reload(); cases.reload(); jobs.reload(); }} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-purple-200 px-3 py-2 text-xs font-bold text-purple-800"><RefreshCw className="h-3.5 w-3.5"/>Refresh dashboard</button></div>
      {data && data.account_count === 0 && data.transaction_count === 0 && <section className="rounded-2xl border border-dashed border-purple-300 bg-purple-50/50 p-5"><h2 className="text-sm font-bold text-[#1E1B4B]">This dataset is empty</h2><p className="mt-1 text-xs text-purple-900/70">Import account and transaction CSV files or generate sample data from the Transactions workspace to begin an analysis.</p><button onClick={() => onNavigateToTab('transactions')} className="mt-3 rounded-lg bg-[#7C3AED] px-3 py-2 text-xs font-bold text-white">Open transactions and imports</button></section>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Accounts', value: data?.account_count, icon: Database },
          { label: 'Transactions', value: data?.transaction_count, icon: Activity },
          { label: 'Findings', value: data?.finding_summary.total_findings, icon: AlertTriangle },
          { label: 'Open investigations', value: cases.data?.total, icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          return <div key={item.label} className="relative overflow-hidden rounded-2xl border border-purple-200/80 bg-white p-5 shadow-sm"><div className="absolute left-0 right-0 top-0 h-1 bg-gradient-to-r from-[#7C3AED] to-[#9333EA]" /><div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">{item.label}</span><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-[#7C3AED]"><Icon className="h-4 w-4" /></span></div><div className="mt-3 text-3xl font-black text-[#1E1B4B]">{item.value === undefined ? '—' : item.value.toLocaleString()}</div></div>;
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-purple-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Transaction volume by currency</h2><p className="mt-1 text-xs text-slate-500">Currencies remain separate; totals are exact API decimal strings.</p></div><Wallet className="h-5 w-5 text-[#7C3AED]" /></div>
          {currencyData.length ? <><div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={currencyData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="currency" /><YAxis /><Tooltip formatter={(_value, _name, item) => [`${item.payload.exactAmount} ${item.payload.currency}`, 'Volume']} /><Bar dataKey="chartAmount" fill="#7C3AED" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="mt-3 space-y-2">{currencyData.map((item) => <div key={item.currency} className="flex justify-between border-t border-purple-50 pt-2 text-xs"><span className="font-bold text-purple-900">{item.currency} · {item.count.toLocaleString()} transactions</span><span className="font-mono text-[#1E1B4B]">{item.exactAmount} {item.currency}</span></div>)}</div></> : <p className="mt-8 rounded-xl bg-purple-50 p-5 text-center text-sm text-purple-900/60">No transaction volume is available for this dataset yet.</p>}
        </section>

        <section className="rounded-2xl border border-purple-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Account risk distribution</h2><p className="mt-1 text-xs text-slate-500">Based on the latest stored account assessments.</p></div><ShieldCheck className="h-5 w-5 text-[#7C3AED]" /></div>
          {riskData.length ? <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={riskData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="risk_level" /><YAxis allowDecimals={false} /><Tooltip formatter={(value) => [value, 'Accounts']} /><Bar dataKey="account_count" fill="#7C3AED" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="mt-8 rounded-xl bg-purple-50 p-5 text-center text-sm text-purple-900/60">No persisted risk assessments are available yet.</p>}
          {risk.data && <p className="mt-3 text-xs text-slate-500">Unscored accounts: {risk.data.unscored_account_count.toLocaleString()}</p>}
          {!!severityData.length && <div className="mt-5 border-t border-purple-100 pt-4"><h3 className="text-xs font-bold uppercase tracking-wide text-purple-900/60">Findings by severity</h3><div className="mt-2 flex flex-wrap gap-2">{severityData.map((item) => <span key={item.severity} className="rounded-full bg-purple-50 px-3 py-1 text-xs text-purple-900">{item.severity}: {item.count}</span>)}</div></div>}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-purple-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Analysis orchestration</h2><p className="mt-1 text-xs text-slate-500">Runs the configured graph, detection, risk, and optional ML pipeline.</p></div><button onClick={() => void submitAnalysis()} disabled={analysisBusy || activeJob || !data?.transaction_count} className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-50">{analysisBusy ? 'Submitting…' : activeJob ? 'Analysis running' : 'Run analysis'}</button></div>
          <ErrorMessage error={analysisError} />
          {latest && <div className="mt-5 rounded-xl bg-purple-50/70 p-4"><div className="flex items-center justify-between gap-3"><span className="text-sm font-bold text-[#1E1B4B]">Latest: {latest.status.replace('_', ' ')}</span><span className="text-xs font-mono text-purple-800">{latest.progress_percent}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-purple-100"><div className="h-full rounded-full bg-[#7C3AED] transition-all" style={{ width: `${Math.min(100, Math.max(0, latest.progress_percent))}%` }} /></div><p className="mt-2 text-xs text-slate-600">{latest.current_stage || latest.error_summary || 'No current stage reported.'}</p><p className="mt-1 text-[11px] text-slate-500">Started {dateText(latest.started_at)} · Updated {dateText(latest.finished_at ?? latest.created_at)}</p></div>}
          <div className="mt-4 space-y-2">{(jobs.data?.items ?? []).map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-100 p-3 text-xs"><button onClick={() => setSelectedJobId(job.id)} className="text-left"><strong className="text-[#1E1B4B]">{job.status}</strong><span className="ml-2 text-slate-500">{job.current_stage || 'No active stage'} · {job.progress_percent}% · {dateText(job.created_at)}</span><span className="mt-1 block font-mono text-[10px] text-slate-400">{job.id}</span></button>{['QUEUED','RUNNING'].includes(job.status) && <button disabled={cancelBusy === job.id} onClick={() => void cancelAnalysis(job.id)} className="rounded-lg border border-rose-200 px-2.5 py-1.5 font-bold text-rose-700 disabled:opacity-50">{cancelBusy === job.id ? 'Cancelling…' : 'Cancel'}</button>}</div>)}</div>
          {selectedJobId && <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/60 p-3"><div className="flex items-center justify-between"><strong className="text-xs text-[#1E1B4B]">Selected job details</strong><button aria-label="Close job details" onClick={() => setSelectedJobId(null)} className="text-xs text-purple-800">Close</button></div>{jobDetail.loading ? <p className="mt-2 text-xs">Loading…</p> : jobDetail.error ? <div className="mt-2"><ErrorMessage error={jobDetail.error}/></div> : jobDetail.data && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[10px]">{JSON.stringify(jobDetail.data, null, 2)}</pre>}</div>}
          {!jobs.data?.items.length && !latest && <p className="mt-5 rounded-xl bg-purple-50 p-4 text-sm text-purple-900/60">No analysis job has been recorded for this dataset.</p>}
          {jobs.error && <div className="mt-3"><ErrorMessage error={jobs.error}/></div>}
        </section>
        <section className="rounded-2xl border border-purple-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-purple-100 pb-4"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Dataset snapshot</h2><p className="mt-1 text-xs text-slate-500">Values returned by the MuleTrace analytics API.</p></div><Network className="h-5 w-5 text-[#7C3AED]" /></div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><span className="text-xs text-slate-500">Graph accounts</span><p className="font-bold text-[#1E1B4B]">{graph.data?.node_count.toLocaleString() ?? '—'}</p></div><div><span className="text-xs text-slate-500">Transaction edges</span><p className="font-bold text-[#1E1B4B]">{graph.data?.edge_count.toLocaleString() ?? '—'}</p></div><div><span className="text-xs text-slate-500">Affected accounts</span><p className="font-bold text-[#1E1B4B]">{data?.finding_summary.affected_account_count.toLocaleString() ?? '—'}</p></div><div><span className="text-xs text-slate-500">Latest analysis</span><p className="font-bold text-[#1E1B4B]">{dateText(data?.finding_summary.latest_analysis_at)}</p></div></div>
          <div className="mt-5 flex flex-wrap gap-3 border-t border-purple-100 pt-4"><button onClick={() => onNavigateToTab('transactions')} className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED]">Browse transactions <ArrowUpRight className="h-3.5 w-3.5" /></button><button onClick={() => onNavigateToTab('graph')} className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED]">Open graph <ArrowUpRight className="h-3.5 w-3.5" /></button><button onClick={() => onNavigateToTab('alerts')} className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED]">Review findings <ArrowUpRight className="h-3.5 w-3.5" /></button><button onClick={() => onNavigateToTab('cases')} className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED]">Open cases <ArrowUpRight className="h-3.5 w-3.5" /></button></div>
        </section>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-purple-200/80 bg-white px-5 py-4 text-xs text-slate-600"><span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-[#7C3AED]" />Backend metrics are not fabricated; unavailable analytics remain empty.</span><span>Directed density: {graph.data?.directed_density.toFixed(6) ?? '—'}</span></div>
    </div>
  );
};

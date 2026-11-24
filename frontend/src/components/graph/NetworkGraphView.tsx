import React, { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { Core } from 'cytoscape';
import { ArrowRight, Maximize2, Network, RefreshCw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { accountApi, analyticsApi, findingApi, graphApi, transactionApi } from '../../services/api';
import { ApiError } from '../../services/http';
import type { Account, GraphEdge, GraphNode, Transaction, UUID } from '../../services/types';
import { useDataset } from '../../datasets/DatasetContext';
import { ErrorMessage, LoadingState, useResource } from '../../lib/use-resource';
import { isUuid } from '../../lib/identifiers';

type LayoutName = 'cose' | 'breadthfirst' | 'circle';
type Direction = 'incoming' | 'outgoing' | 'both';

export const NetworkGraphView: React.FC<{ onNavigateHome: () => void }> = ({ onNavigateHome }) => {
  const { dataset } = useDataset();
  const datasetId = dataset?.id ?? '';
  const canvasRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [layout, setLayout] = useState<LayoutName>('cose');
  const [rootSearch, setRootSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [rootId, setRootId] = useState<UUID | null>(null);
  const [depth, setDepth] = useState(2);
  const [direction, setDirection] = useState<Direction>('both');
  const [currency, setCurrency] = useState('');
  const [minimumAmount, setMinimumAmount] = useState('');
  const [maximumAmount, setMaximumAmount] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<UUID | null>(null);
  const [selectedTransactionId, setSelectedTransactionId] = useState<UUID | null>(null);
  const [detailError, setDetailError] = useState<ApiError | null>(null);
  const [pathSource, setPathSource] = useState('');
  const [pathTarget, setPathTarget] = useState('');
  const [pathPair, setPathPair] = useState<{ source: UUID; target: UUID } | null>(null);

  useEffect(() => {
    setRootId(null); setSelectedAccountId(null); setSelectedTransactionId(null); setPathPair(null);
    setSearchTerm(''); setRootSearch(''); setPathSource(''); setPathTarget('');
    setDepth(2); setDirection('both'); setCurrency(''); setMinimumAmount(''); setMaximumAmount(''); setFrom(''); setTo('');
  }, [datasetId]);

  const overview = useResource((signal) => graphApi.overview(datasetId, {}, signal), [datasetId]);
  const accounts = useResource((signal) => searchTerm ? accountApi.list(datasetId, { page: 1, page_size: 20, external_id: searchTerm }, signal) : Promise.resolve(null), [datasetId, searchTerm]);
  const filters = useMemo(() => ({
    currency: currency.trim().toUpperCase() || undefined,
    minimum_amount: minimumAmount || undefined,
    maximum_amount: maximumAmount || undefined,
    start_at: from ? new Date(from).toISOString() : undefined,
    end_at: to ? new Date(to).toISOString() : undefined,
  }), [currency, minimumAmount, maximumAmount, from, to]);
  const neighborhood = useResource((signal) => rootId ? graphApi.neighborhood(datasetId, rootId, depth, direction, filters, signal) : Promise.resolve(null), [datasetId, rootId, depth, direction, ...Object.values(filters)]);
  const paths = useResource((signal) => pathPair ? graphApi.paths(datasetId, pathPair.source, pathPair.target, 4, signal, filters) : Promise.resolve(null), [datasetId, pathPair?.source, pathPair?.target, ...Object.values(filters)]);
  const accountDetail = useResource((signal) => selectedAccountId ? Promise.all([accountApi.get(datasetId, selectedAccountId, signal), analyticsApi.account(datasetId, selectedAccountId, signal), findingApi.accountRisk(datasetId, selectedAccountId, signal)]).then(([account, analytics, risk]) => ({ account, analytics, risk })) : Promise.resolve(null), [datasetId, selectedAccountId]);
  const transactionDetail = useResource((signal) => selectedTransactionId ? transactionApi.get(datasetId, selectedTransactionId, signal) : Promise.resolve(null), [datasetId, selectedTransactionId]);

  const elements = useMemo(() => {
    if (!neighborhood.data) return [];
    return [
      ...neighborhood.data.nodes.map((node: GraphNode) => ({ data: { id: node.data.id, label: node.data.label, account_type: node.data.account_type, institution_code: node.data.institution_code, country_code: node.data.country_code }, classes: `${node.data.id === neighborhood.data?.root_account_id ? 'root ' : ''}${node.data.account_type ? `type-${node.data.account_type.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}` : 'type-unknown'}` })),
      ...neighborhood.data.edges.map((edge: GraphEdge) => ({ data: { id: edge.data.transaction_id, transaction_id: edge.data.transaction_id, source: edge.data.source, target: edge.data.target, amount: edge.data.amount, currency: edge.data.currency, occurred_at: edge.data.occurred_at, transaction_type: edge.data.transaction_type, channel: edge.data.channel, status: edge.data.status } })),
    ];
  }, [neighborhood.data]);

  useEffect(() => {
    if (!canvasRef.current || !neighborhood.data || elements.length === 0) {
      cyRef.current?.destroy(); cyRef.current = null; return undefined;
    }
    try {
      const cy = cytoscape({
        container: canvasRef.current,
        elements,
        style: [
          { selector: 'node', style: { 'background-color': '#7C3AED', label: 'data(label)', color: '#1E1B4B', 'font-size': '10px', 'font-weight': 'bold', 'text-valign': 'bottom', 'text-margin-y': 6, width: 24, height: 24, 'border-width': 1, 'border-color': '#DDD6FE' } },
          { selector: '.root', style: { width: 34, height: 34, 'background-color': '#4C1D95', 'border-width': 4, 'border-color': '#FBBF24' } },
          { selector: '.type-business', style: { 'background-color': '#2563EB' } },
          { selector: '.type-merchant', style: { 'background-color': '#059669' } },
          { selector: '.type-individual', style: { 'background-color': '#7C3AED' } },
          { selector: '.type-unknown', style: { 'background-color': '#64748B' } },
          { selector: 'edge', style: { width: 2, 'line-color': '#A78BFA', 'target-arrow-color': '#7C3AED', 'target-arrow-shape': 'triangle', 'curve-style': 'bezier', label: 'data(amount)', 'font-size': '8px', 'text-rotation': 'autorotate' } },
          { selector: 'edge[status = "failed"]', style: { 'line-color': '#EF4444', 'target-arrow-color': '#EF4444', 'line-style': 'dashed' } },
          { selector: 'edge[status = "pending"]', style: { 'line-color': '#F59E0B', 'target-arrow-color': '#F59E0B', 'line-style': 'dashed' } },
        ],
        layout: { name: layout, animate: false },
        userZoomingEnabled: true, userPanningEnabled: true,
      });
      cyRef.current = cy;
      cy.on('tap', 'node', (event) => { setSelectedAccountId(event.target.id()); setSelectedTransactionId(null); });
      cy.on('tap', 'edge', (event) => { setSelectedTransactionId(event.target.data('transaction_id')); setSelectedAccountId(null); });
      cy.on('tap', (event) => { if (event.target === cy) { setSelectedAccountId(null); setSelectedTransactionId(null); } });
      return () => { cy.destroy(); if (cyRef.current === cy) cyRef.current = null; };
    } catch {
      return undefined;
    }
  }, [elements, layout, neighborhood.data]);

  const findAccount = () => setSearchTerm(rootSearch.trim());
  const explore = (id = rootId) => { if (id) { setRootId(id); setSelectedAccountId(null); setSelectedTransactionId(null); } };
  const findPath = () => {
    if (!isUuid(pathSource) || !isUuid(pathTarget)) {
      setDetailError(new ApiError('Enter valid source and target account UUIDs.'));
      return;
    }
    setDetailError(null);
    setPathPair({ source: pathSource.trim(), target: pathTarget.trim() });
  };
  const clearGraphFilters = () => {
    setRootId(null); setSelectedAccountId(null); setSelectedTransactionId(null);
    setDepth(2); setDirection('both'); setCurrency(''); setMinimumAmount(''); setMaximumAmount(''); setFrom(''); setTo('');
    setPathPair(null); setPathSource(''); setPathTarget('');
  };
  return (
    <div className="space-y-6 antialiased">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><div className="flex items-center gap-3"><h1 className="text-2xl font-black text-[#1E1B4B]">Mule Network Graph</h1><span className="rounded-full border border-purple-200 bg-purple-100 px-3 py-1 text-xs font-semibold text-[#7C3AED]">Cytoscape.js</span></div><p className="mt-1 text-sm text-purple-900/60">Bounded transaction neighborhood · every edge is one persisted transaction · {dataset?.name}</p></div><button onClick={onNavigateHome} className="self-start rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-bold text-[#6D28D9]">← Back to Overview</button></div>

      <ErrorMessage error={overview.error}/>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[
        ['Accounts', overview.data?.node_count], ['Transactions', overview.data?.edge_count], ['Directed density', overview.data?.directed_density.toFixed(6)], ['Total currencies', overview.data?.currency_totals.length],
      ].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><span className="text-[10px] font-bold uppercase tracking-wide text-purple-900/60">{label}</span><p className="mt-2 text-xl font-black text-[#1E1B4B]">{value === undefined ? '—' : typeof value === 'number' ? value.toLocaleString() : value}</p></div>)}</div>

      <div className="rounded-2xl border border-purple-200/80 bg-white p-5 shadow-sm"><div className="grid gap-4 lg:grid-cols-[1fr_auto]"><div><label className="block text-xs font-bold text-purple-900">Find account by external ID<input value={rootSearch} onChange={(e) => setRootSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') findAccount(); }} placeholder="Enter an account's external ID" className="mt-1 block w-full rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2.5 text-sm font-normal"/></label>{accounts.data?.items && <div className="mt-2 max-h-32 overflow-y-auto rounded-xl border border-purple-100">{accounts.data.items.map((account: Account) => <div key={account.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-50 px-3 py-2 text-xs last:border-0"><span><strong>{account.external_id}</strong><span className="ml-2 font-mono text-slate-500">{account.id}</span></span><button onClick={() => { setRootId(account.id); setSearchTerm(''); }} className="rounded-lg bg-purple-100 px-3 py-1 font-bold text-purple-800">Explore</button></div>)}</div>}{accounts.error && <ErrorMessage error={accounts.error}/>}</div><div className="flex items-end"><button onClick={findAccount} className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white"><Search className="h-4 w-4"/>Find account</button></div></div>
        <div className="mt-4 grid gap-3 md:grid-cols-6"><label className="text-[11px] font-bold text-purple-900/70">Depth<select value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2">{[1,2,3,4].map((v) => <option key={v} value={v}>{v} hop{v > 1 ? 's' : ''}</option>)}</select></label><label className="text-[11px] font-bold text-purple-900/70">Direction<select value={direction} onChange={(e) => setDirection(e.target.value as Direction)} className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"><option value="both">Both</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select></label><label className="text-[11px] font-bold text-purple-900/70">Currency<input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={3} className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"/></label><label className="text-[11px] font-bold text-purple-900/70">Min amount<input value={minimumAmount} onChange={(e) => setMinimumAmount(e.target.value)} inputMode="decimal" className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"/></label><label className="text-[11px] font-bold text-purple-900/70">Max amount<input value={maximumAmount} onChange={(e) => setMaximumAmount(e.target.value)} inputMode="decimal" className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"/></label><label className="text-[11px] font-bold text-purple-900/70">From<input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"/></label><label className="text-[11px] font-bold text-purple-900/70">To<input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block w-full rounded-lg border border-purple-200 px-2.5 py-2"/></label></div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-purple-100 pt-4">{rootId && <><span className="text-xs text-slate-500">Root account: <code>{rootId}</code></span><button onClick={() => explore()} className="rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-bold text-purple-800">Refresh neighborhood</button></>}<button onClick={clearGraphFilters} className="rounded-lg px-3 py-1.5 text-xs text-rose-700">Clear graph and filters</button></div></div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-2xl border border-purple-200/80 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-100 px-4 py-3"><div><h2 className="text-sm font-extrabold text-[#1E1B4B]">Account neighborhood</h2><p className="mt-1 text-[11px] text-slate-500">{neighborhood.data ? `${neighborhood.data.node_count} accounts · ${neighborhood.data.edge_count} transactions · ${neighborhood.data.direction} · ${neighborhood.data.depth} hops` : 'Select an account to load its bounded network.'}</p></div><div className="flex gap-2">{([['cose','Force-directed'],['breadthfirst','Hierarchical'],['circle','Circular']] as const).map(([value,label]) => <button key={value} onClick={() => setLayout(value)} aria-pressed={layout === value} className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${layout === value ? 'bg-[#7C3AED] text-white' : 'bg-purple-50 text-purple-800'}`}>{label}</button>)}<button onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 1.2)} aria-label="Zoom in" className="rounded-lg border border-purple-100 p-1.5"><ZoomIn className="h-4 w-4"/></button><button onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 0.8)} aria-label="Zoom out" className="rounded-lg border border-purple-100 p-1.5"><ZoomOut className="h-4 w-4"/></button><button onClick={() => cyRef.current?.fit()} aria-label="Fit graph" className="rounded-lg border border-purple-100 p-1.5"><Maximize2 className="h-4 w-4"/></button></div></div>
          {neighborhood.loading && <div className="p-4"><LoadingState label="Exploring bounded neighborhood…"/></div>}<ErrorMessage error={neighborhood.error}/>{neighborhood.error && rootId && <button onClick={neighborhood.reload} className="mt-2 rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-bold text-purple-800">Retry neighborhood</button>}<div className="relative min-h-[420px] bg-[#FCFAFF]"><div ref={canvasRef} data-testid="cytoscape-canvas" aria-label="Interactive transaction network; keyboard-accessible account and transaction controls follow" className="absolute inset-0"/>{(!neighborhood.data || neighborhood.data.node_count === 0) && !neighborhood.loading && <div className="absolute inset-0 flex items-center justify-center p-6 text-center"><div className="max-w-md"><Network className="mx-auto h-12 w-12 text-purple-300"/><h3 className="mt-3 text-sm font-bold text-[#1E1B4B]">No bounded graph loaded</h3><p className="mt-1 text-xs text-slate-500">Search for an account to explore its transaction neighborhood. The graph includes only persisted accounts and transactions.</p></div></div>}</div>
          {neighborhood.data && neighborhood.data.node_count > 0 && <div className="grid gap-4 border-t border-purple-100 p-4 md:grid-cols-2" aria-label="Keyboard graph inspector"><section><h3 className="text-xs font-bold text-[#1E1B4B]">Accounts in this neighborhood</h3><ul className="mt-2 max-h-40 space-y-1 overflow-auto">{neighborhood.data.nodes.slice(0, 100).map((node: GraphNode) => <li key={node.data.id}><button aria-label={`Select account ${node.data.label} ${node.data.id}`} onClick={() => { setSelectedAccountId(node.data.id); setSelectedTransactionId(null); }} className="w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-purple-50 focus:outline-none focus:ring-2 focus:ring-purple-500"><span className="font-semibold">{node.data.label}</span><span className="ml-2 break-all font-mono text-[10px] text-slate-500">{node.data.id}</span></button></li>)}</ul></section><section><h3 className="text-xs font-bold text-[#1E1B4B]">Transactions in this neighborhood</h3><ul className="mt-2 max-h-40 space-y-1 overflow-auto">{neighborhood.data.edges.slice(0, 100).map((edge: GraphEdge) => <li key={edge.data.transaction_id}><button aria-label={`Select transaction ${edge.data.transaction_id}`} onClick={() => { setSelectedTransactionId(edge.data.transaction_id); setSelectedAccountId(null); }} className="w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-purple-50 focus:outline-none focus:ring-2 focus:ring-purple-500"><span className="font-semibold">{edge.data.amount} {edge.data.currency}</span><span className="ml-2 font-mono text-[10px] text-slate-500">{edge.data.transaction_id}</span></button></li>)}</ul></section></div>}
          {neighborhood.data?.filters && <p className="border-t border-purple-100 px-4 py-2 text-[10px] text-slate-500">Backend applied the requested filters. A connected graph does not establish criminal activity.</p>}</section>

        <aside className="space-y-4"><section className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><h2 className="text-sm font-extrabold text-[#1E1B4B]">Account / transaction inspector</h2>{selectedAccountId ? accountDetail.loading ? <div className="mt-3"><LoadingState label="Loading account metrics…"/></div> : accountDetail.data ? <div className="mt-3 space-y-3 text-xs"><div><p className="text-[10px] font-bold uppercase text-slate-500">Account</p><p className="mt-1 break-all font-mono">{accountDetail.data.account.external_id} · {accountDetail.data.account.id}</p></div><div><p className="text-[10px] font-bold uppercase text-slate-500">Network counts</p><pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap rounded-lg bg-purple-50 p-2">{JSON.stringify(accountDetail.data.analytics.network, null, 2)}</pre></div><div><p className="text-[10px] font-bold uppercase text-slate-500">Latest persisted risk</p><pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap rounded-lg bg-purple-50 p-2">{JSON.stringify(accountDetail.data.risk, null, 2)}</pre></div><p>Finding count: {String(accountDetail.data.analytics.finding_count ?? '—')}</p><button onClick={() => setSelectedAccountId(null)} className="text-purple-800">Clear selection</button></div> : <ErrorMessage error={accountDetail.error}/> : selectedTransactionId ? transactionDetail.loading ? <div className="mt-3"><LoadingState label="Loading transaction evidence…"/></div> : transactionDetail.data ? <div className="mt-3 space-y-2 text-xs">{Object.entries(transactionDetail.data as Transaction).map(([key,value]) => <p key={key} className="break-all"><span className="font-semibold text-purple-900/70">{key.replace(/_/g, ' ')}: </span>{String(value ?? '—')}</p>)}<button onClick={() => setSelectedTransactionId(null)} className="text-purple-800">Clear selection</button></div> : <ErrorMessage error={transactionDetail.error}/> : <p className="mt-3 text-xs text-slate-500">Click an account node or transaction edge to inspect persisted details.</p>}</section>
          <section className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><h2 className="text-sm font-extrabold text-[#1E1B4B]">Bounded path search</h2><p className="mt-1 text-[11px] text-slate-500">Find up to 25 paths, bounded to 4 hops by this interface. Currency, amount, and date filters apply.</p><label className="mt-3 block text-[10px] font-bold uppercase text-purple-900/60">Source account UUID<input value={pathSource} onChange={(e) => setPathSource(e.target.value)} aria-invalid={!!detailError} className="mt-1 w-full rounded-lg border border-purple-200 px-2.5 py-2 font-mono text-xs normal-case"/></label><label className="mt-2 block text-[10px] font-bold uppercase text-purple-900/60">Target account UUID<input value={pathTarget} onChange={(e) => setPathTarget(e.target.value)} aria-invalid={!!detailError} className="mt-1 w-full rounded-lg border border-purple-200 px-2.5 py-2 font-mono text-xs normal-case"/></label><button onClick={findPath} disabled={!pathSource.trim() || !pathTarget.trim()} className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><ArrowRight className="h-3 w-3"/>Find paths</button>{paths.loading && <p role="status" className="mt-3 text-xs">Searching bounded paths…</p>}<ErrorMessage error={paths.error}/>{paths.data && <div className="mt-3 max-h-60 space-y-2 overflow-auto"><p className="text-[11px] text-slate-500">{paths.data.paths.length} paths · {paths.data.expanded_edges} expanded transactions{paths.data.truncated ? ' · result truncated by traversal limits' : ''}</p>{paths.data.paths.map((path, index) => <div key={`${index}-${path.account_ids.join('-')}`} className="rounded-lg bg-purple-50 p-2 text-[10px]"><p className="break-all font-mono">{path.account_ids.join(' → ')}</p>{path.transactions.map((tx) => <p key={tx.transaction_id} className="mt-1 font-mono text-slate-600">{tx.amount} {tx.currency} · {new Date(tx.occurred_at).toLocaleString()}</p>)}</div>)}</div>}</section></aside>
      </div>

      {overview.data && <section className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold text-[#1E1B4B]">Transaction totals by currency</h2><button onClick={overview.reload} aria-label="Refresh graph overview" className="rounded-lg p-2 text-purple-800"><RefreshCw className="h-4 w-4"/></button></div><div className="mt-3 flex flex-wrap gap-2">{overview.data.currency_totals.map((item) => <span key={item.currency} className="rounded-xl bg-purple-50 px-3 py-2 text-xs"><strong>{item.currency}</strong> · {item.transaction_count} tx · {item.total_amount}</span>)}</div></section>}
      {detailError && <div className="fixed bottom-4 right-4 z-[80] max-w-md"><ErrorMessage error={detailError}/><button onClick={() => setDetailError(null)} className="mt-1 text-xs text-purple-800">Dismiss</button></div>}
    </div>
  );
};

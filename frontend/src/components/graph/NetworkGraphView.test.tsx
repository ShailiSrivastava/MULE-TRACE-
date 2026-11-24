import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NetworkGraphView } from './NetworkGraphView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

const cytoscapeHarness = vi.hoisted(() => ({ elementSets: [] as Array<Array<{ data: Record<string, unknown> }>> }));

vi.mock('cytoscape', () => ({
  default: (options: { elements: Array<{ data: Record<string, unknown> }> }) => {
    cytoscapeHarness.elementSets.push(options.elements);
    return { on: () => undefined, destroy: () => undefined };
  },
}));
vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));

describe('NetworkGraphView API integration', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses persisted graph overview and account records for the active dataset', async () => {
    const { calls } = installEmptyApi();
    const onNavigateHome = vi.fn();
    render(<NetworkGraphView onNavigateHome={onNavigateHome} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Mule Network Graph' })).toBeInTheDocument();
    expect(screen.getByTestId('cytoscape-canvas')).toBeInTheDocument();
    expect(await screen.findByText('No bounded graph loaded')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/graph/overview`))).toBe(true);
    fireEvent.change(screen.getByLabelText('Find account by external ID'), { target: { value: 'ACC-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find account' }));
    await waitFor(() => expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/accounts?`) && url.includes('external_id=ACC-1'))).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });

  it('bounds graph traversal depth and exposes supported neighborhood filters', async () => {
    installEmptyApi();
    render(<NetworkGraphView onNavigateHome={vi.fn()} />);
    await screen.findByText('No bounded graph loaded');
    expect(screen.getByLabelText('Depth')).toBeInTheDocument();
    expect(screen.getByLabelText('Direction')).toBeInTheDocument();
    expect(screen.getByLabelText('Currency')).toBeInTheDocument();
    expect(screen.getByLabelText('Min amount')).toBeInTheDocument();
    expect(screen.getByLabelText('Max amount')).toBeInTheDocument();
    expect(screen.getByText(/bounded to 4 hops/i)).toBeInTheDocument();
  });

  it('preserves each persisted transaction as a separate parallel graph edge', async () => {
    cytoscapeHarness.elementSets.length = 0;
    const rootId = 'b005b24e-b686-4ec1-bf4d-388892026a88';
    const receiverId = 'fa56b07e-7435-47f9-ae29-4b2af640c02f';
    const txOne = 'ce7623dc-e11b-4d8c-8df2-821e9fd1d9bc';
    const txTwo = '5c46f2a6-12d1-48b1-8ca6-2c87d52f41a0';
    const account = {
      id: rootId, dataset_id: testDataset.id, external_id: 'ACC-1', account_type: null,
      institution_code: null, country_code: null, metadata: {}, transaction_count: 2,
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    };
    const neighborhood = {
      dataset_id: testDataset.id, root_account_id: rootId, depth: 2, direction: 'both',
      node_count: 2, edge_count: 2,
      nodes: [rootId, receiverId].map((id, index) => ({ data: { id, label: `ACC-${index + 1}`, account_type: null, institution_code: null, country_code: null } })),
      edges: [txOne, txTwo].map((id) => ({ data: {
        id, transaction_id: id, source: rootId, target: receiverId, amount: '12.50',
        currency: 'USD', occurred_at: '2026-01-01T00:00:00Z', transaction_type: null, channel: null, status: null,
      } })),
      filters: {},
    };
    installEmptyApi((pathname) => {
      if (pathname.endsWith(`/accounts/${rootId}/neighborhood`)) return neighborhood;
      if (pathname.endsWith('/accounts')) return { items: [account], page: 1, page_size: 20, total: 1, total_pages: 1 };
      return undefined;
    });
    render(<NetworkGraphView onNavigateHome={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Find account by external ID'), { target: { value: 'ACC-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Explore' }));

    await waitFor(() => expect(cytoscapeHarness.elementSets.length).toBeGreaterThan(0));
    const lastElements = cytoscapeHarness.elementSets[cytoscapeHarness.elementSets.length - 1] ?? [];
    const transactionIds = lastElements.map(({ data }) => data.transaction_id).filter((id) => typeof id === 'string');
    expect(transactionIds).toEqual([txOne, txTwo]);
  });

  it('exposes keyboard-accessible account inspection and preserves bounded transaction selection', async () => {
    const rootId = 'b005b24e-b686-4ec1-bf4d-388892026a88';
    const receiverId = 'fa56b07e-7435-47f9-ae29-4b2af640c02f';
    const txId = 'ce7623dc-e11b-4d8c-8df2-821e9fd1d9bc';
    const account = { id: rootId, dataset_id: testDataset.id, external_id: 'ACC-1', account_type: 'business', institution_code: null, country_code: 'US', metadata: {}, transaction_count: 1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
    const neighborhood = { dataset_id: testDataset.id, root_account_id: rootId, depth: 2, direction: 'both', node_count: 2, edge_count: 1,
      nodes: [rootId, receiverId].map((id, index) => ({ data: { id, label: `ACC-${index + 1}`, account_type: null, institution_code: null, country_code: null } })),
      edges: [{ data: { id: txId, transaction_id: txId, source: rootId, target: receiverId, amount: '18.25', currency: 'USD', occurred_at: '2026-01-01T00:00:00Z', transaction_type: 'transfer', channel: 'wire', status: 'completed' } }], filters: {},
    };
    const { calls } = installEmptyApi((pathname) => {
      if (pathname.endsWith(`/accounts/${rootId}/neighborhood`)) return neighborhood;
      if (pathname.endsWith(`/accounts/${rootId}`)) return account;
      if (pathname.endsWith(`/accounts/${rootId}/analytics`)) return { network: { degree: 1 }, finding_count: 0 };
      if (pathname.endsWith(`/accounts/${rootId}/risk`)) return { latest_assessment: null };
      if (pathname.endsWith(`/transactions/${txId}`)) return { id: txId, dataset_id: testDataset.id, sender_account_id: rootId, receiver_account_id: receiverId, external_transaction_id: 'TX-KEYBOARD', amount: '18.25', currency: 'USD', occurred_at: '2026-01-01T00:00:00Z', metadata: {} };
      if (pathname.endsWith('/accounts')) return { items: [account], page: 1, page_size: 20, total: 1, total_pages: 1 };
      return undefined;
    });
    render(<NetworkGraphView onNavigateHome={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Find account by external ID'), { target: { value: 'ACC-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Explore' }));
    const accessibleAccount = await screen.findByRole('button', { name: new RegExp(`Select account ACC-1.*${rootId}`) });
    fireEvent.click(accessibleAccount);
    expect(await screen.findByText(new RegExp(`ACC-1 · ${rootId}`))).toBeInTheDocument();
    expect(calls.some(({ url }) => url.endsWith(`/datasets/${testDataset.id}/accounts/${rootId}`))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Select transaction.*${txId}`) }));
    expect(await screen.findByText(/TX-KEYBOARD/)).toBeInTheDocument();
  });

  it('applies active amount, date, and currency filters to bounded path discovery', async () => {
    const { calls } = installEmptyApi();
    render(<NetworkGraphView onNavigateHome={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'USD' } });
    fireEvent.change(screen.getByLabelText('Min amount'), { target: { value: '5.25' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01T00:00' } });
    fireEvent.change(screen.getByLabelText('Source account UUID'), { target: { value: 'b005b24e-b686-4ec1-bf4d-388892026a88' } });
    fireEvent.change(screen.getByLabelText('Target account UUID'), { target: { value: 'fa56b07e-7435-47f9-ae29-4b2af640c02f' } });
    fireEvent.click(screen.getByRole('button', { name: /Find paths/i }));
    await waitFor(() => expect(calls.some(({ url }) => url.includes('/graph/paths?') && url.includes('currency=USD') && url.includes('minimum_amount=5.25') && url.includes('start_at='))).toBe(true));
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AlertsView } from './AlertsView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

const authHarness = vi.hoisted(() => ({ role: 'ANALYST' }));
vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'investigator-id', role: authHarness.role } }) }));

describe('AlertsView API integration', () => {
  afterEach(() => { vi.unstubAllGlobals(); authHarness.role = 'ANALYST'; });

  it('loads dataset findings through the authenticated findings API', async () => {
    const { calls } = installEmptyApi();
    render(<AlertsView onNavigateHome={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Findings & Alerts' })).toBeInTheDocument();
    expect(await screen.findByText('No findings match these filters.')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/findings?`))).toBe(true);
  });

  it('keeps finding lifecycle controls unavailable to analysts', async () => {
    installEmptyApi();
    render(<AlertsView onNavigateHome={vi.fn()} />);
    await screen.findByText('No findings match these filters.');
    expect(screen.queryByLabelText('Finding status')).not.toBeInTheDocument();
  });

  it('navigates back to the dashboard', () => {
    const onNavigateHome = vi.fn();
    installEmptyApi();
    render(<AlertsView onNavigateHome={onNavigateHome} />);
    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });

  it('loads persisted account and transaction detail from finding evidence references', async () => {
    const findingId = 'c292e783-504a-4ef5-a47e-2ca45027c9e4';
    const accountId = 'b005b24e-b686-4ec1-bf4d-388892026a88';
    const transactionId = 'ce7623dc-e11b-4d8c-8df2-821e9fd1d9bc';
    const finding = {
      id: findingId, dataset_id: testDataset.id, detector_name: 'cycle_detector', detector_version: '1',
      category: 'cycle', severity: 'high', title: 'Cycle pattern', explanation: 'Persisted evidence details',
      deduplication_key: 'cycle-one', status: 'NEW', assigned_to_id: null, first_detected_at: '2026-01-01T00:00:00Z',
      last_detected_at: '2026-01-01T00:00:00Z', event_window_start: null, event_window_end: null,
      account_count: 1, transaction_count: 1, risk_score: '42.00', risk_level: 'medium', scoring_model_version: 'risk-v1',
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', parameters: {}, evidence: {},
      accounts: [{ account_id: accountId, relationship_role: 'subject' }],
      transactions: [{ transaction_id: transactionId, evidence_role: 'cycle_edge' }], observations: [], status_history: [],
    };
    const account = { id: accountId, dataset_id: testDataset.id, external_id: 'ACC-EVIDENCE', account_type: 'business', institution_code: null, country_code: 'US', metadata: {}, transaction_count: 1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
    const transaction = { id: transactionId, dataset_id: testDataset.id, sender_account_id: accountId, receiver_account_id: accountId, external_transaction_id: 'TX-EVIDENCE', amount: '19.95', currency: 'USD', transaction_type: 'transfer', channel: null, status: 'completed', occurred_at: '2026-01-01T00:00:00Z', metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    const { calls } = installEmptyApi((pathname) => {
      if (pathname.endsWith('/findings')) return { items: [finding], page: 1, page_size: 25, total: 1, total_pages: 1 };
      if (pathname.endsWith(`/findings/${findingId}`)) return finding;
      if (pathname.endsWith(`/accounts/${accountId}`)) return account;
      if (pathname.endsWith(`/transactions/${transactionId}`)) return transaction;
      return undefined;
    });
    render(<AlertsView onNavigateHome={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cycle pattern' }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`subject: ${accountId}`) }));
    expect(await screen.findByText('ACC-EVIDENCE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`cycle_edge: ${transactionId}`) }));
    expect(await screen.findByText('TX-EVIDENCE')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.endsWith(`/datasets/${testDataset.id}/accounts/${accountId}`))).toBe(true);
    expect(calls.some(({ url }) => url.endsWith(`/datasets/${testDataset.id}/transactions/${transactionId}`))).toBe(true);
  });

  it('allows investigators to change finding status and validates assignee UUIDs', async () => {
    authHarness.role = 'INVESTIGATOR';
    const findingId = 'c292e783-504a-4ef5-a47e-2ca45027c9e4';
    const finding = {
      id: findingId, dataset_id: testDataset.id, detector_name: 'cycle_detector', detector_version: '1',
      category: 'cycle', severity: 'high', title: 'Cycle pattern', explanation: 'Review this finding',
      deduplication_key: 'cycle-one', status: 'NEW', assigned_to_id: null, first_detected_at: '2026-01-01T00:00:00Z',
      last_detected_at: '2026-01-01T00:00:00Z', event_window_start: null, event_window_end: null,
      account_count: 0, transaction_count: 0, risk_score: null, risk_level: null, scoring_model_version: null,
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', parameters: {}, evidence: {},
      accounts: [], transactions: [], observations: [], status_history: [],
    };
    const { calls } = installEmptyApi((pathname, init) => {
      if (pathname.endsWith('/findings')) return { items: [finding], page: 1, page_size: 25, total: 1, total_pages: 1 };
      if (pathname.endsWith(`/findings/${findingId}/status`) && init.method === 'PATCH') return { ...finding, status: 'REVIEWING' };
      if (pathname.endsWith(`/findings/${findingId}`)) return finding;
      return undefined;
    });
    render(<AlertsView onNavigateHome={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cycle pattern' }));
    fireEvent.change(await screen.findByLabelText('Investigator UUID'), { target: { value: 'bad-id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));
    expect(await screen.findByText('Enter a valid investigator UUID or leave the field blank to unassign.')).toBeInTheDocument();
    expect(calls.some(({ url, init }) => url.endsWith(`/findings/${findingId}/assignment`) && init.method === 'PATCH')).toBe(false);
    fireEvent.change(screen.getByLabelText('Finding status'), { target: { value: 'REVIEWING' } });
    await screen.findByText('Finding changes saved.');
    expect(calls.some(({ url, init }) => url.endsWith(`/datasets/${testDataset.id}/findings/${findingId}/status`) && init.method === 'PATCH')).toBe(true);
  });
});

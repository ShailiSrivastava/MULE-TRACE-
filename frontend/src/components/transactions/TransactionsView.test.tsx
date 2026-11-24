import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TransactionsView } from './TransactionsView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));

describe('TransactionsView API integration', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads transactions, accounts and import history for the selected dataset', async () => {
    const { calls } = installEmptyApi();
    const onNavigateHome = vi.fn();
    render(<TransactionsView onNavigateHome={onNavigateHome} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Transactions Monitor' })).toBeInTheDocument();
    expect(await screen.findByText('No transactions match these filters.')).toBeInTheDocument();
    await waitFor(() => expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/accounts?`))).toBe(true));
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/transactions?`))).toBe(true);
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/imports?`))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });

  it('sends supported transaction filters to the dataset-scoped endpoint', async () => {
    const { calls } = installEmptyApi();
    render(<TransactionsView onNavigateHome={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'USD' } });
    fireEvent.change(screen.getByLabelText('Minimum amount'), { target: { value: '100.25' } });
    fireEvent.change(screen.getByLabelText('Maximum amount'), { target: { value: '900.75' } });

    await waitFor(() => {
      const transactionRequests = calls.filter(({ url }) => url.includes(`/datasets/${testDataset.id}/transactions?`));
      expect(transactionRequests.some(({ url }) => url.includes('currency=USD') && url.includes('min_amount=100.25') && url.includes('max_amount=900.75'))).toBe(true);
    });
  });

  it('updates only permitted account fields and reloads account results', async () => {
    const account = {
      id: 'b005b24e-b686-4ec1-bf4d-388892026a88', dataset_id: testDataset.id,
      external_id: 'ACC-1', account_type: 'retail', institution_code: null,
      country_code: null, metadata: {}, transaction_count: 0,
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    };
    const { calls } = installEmptyApi((pathname, init) => {
      if (pathname.endsWith(`/accounts/${account.id}`) && init.method === 'PATCH') {
        return { ...account, external_id: 'ACC-2' };
      }
      if (pathname.endsWith('/accounts')) return { items: [account], page: 1, page_size: 25, total: 1, total_pages: 1 };
      return undefined;
    });
    render(<TransactionsView onNavigateHome={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'ACC-1' }));
    fireEvent.change(await screen.findByLabelText('External ID'), { target: { value: 'ACC-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save account changes' }));

    await waitFor(() => expect(calls.some(({ url, init }) => url.endsWith(`/accounts/${account.id}`) && init.method === 'PATCH')).toBe(true));
    const patchRequest = calls.find(({ url, init }) => url.endsWith(`/accounts/${account.id}`) && init.method === 'PATCH');
    expect(JSON.parse(String(patchRequest?.init.body))).toEqual({ external_id: 'ACC-2', account_type: 'retail' });
  });

  it('shows backend import history rather than inventing local ingestion results', async () => {
    const { calls } = installEmptyApi();
    render(<TransactionsView onNavigateHome={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'CSV imports' }));
    expect(await screen.findByText('No imports have been run for this dataset.')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/imports?`))).toBe(true);
  });

  it('shows CSV import success only after the API returns its persisted result', async () => {
    const jobId = 'ce7623dc-e11b-4d8c-8df2-821e9fd1d9bc';
    const { calls } = installEmptyApi((pathname, init) => {
      if (pathname.endsWith('/imports/transactions') && init.method === 'POST') return {
        id: jobId, dataset_id: testDataset.id, import_type: 'transactions', original_filename: 'transactions.csv',
        status: 'completed', total_rows: 1, accepted_rows: 1, rejected_rows: 0, skipped_rows: 0, duplicate_rows: 0,
        error_summary: {}, created_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:00:01Z', row_errors: [],
      };
      return undefined;
    });
    const view = render(<TransactionsView onNavigateHome={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'CSV imports' }));
    const input = view.container.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    const file = new File(['external_transaction_id,sender_external_id,receiver_external_id,amount,currency,occurred_at\ntx-1,a,b,10.00,USD,2026-01-01T00:00:00Z\n'], 'transactions.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'slice', { value: () => ({ text: async () => 'external_transaction_id,sender_external_id,receiver_external_id,amount,currency,occurred_at\ntx-1,a,b,10.00,USD,2026-01-01T00:00:00Z\n' }) });
    fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });
    expect(await screen.findByText(/Selected: transactions\.csv/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import CSV' }));
    expect(await screen.findByText('Import completed')).toBeInTheDocument();
    expect(screen.getByText(/accepted 1, rejected 0, skipped 0, duplicates 0/i)).toBeInTheDocument();
    expect(calls.some(({ url, init }) => url.endsWith('/imports/transactions') && init.method === 'POST')).toBe(true);
  });

  it('supports the account CSV import endpoint and shows its backend result', async () => {
    const { calls } = installEmptyApi((pathname, init) => pathname.endsWith('/imports/accounts') && init.method === 'POST' ? {
      id: '5c46f2a6-12d1-48b1-8ca6-2c87d52f41a0', dataset_id: testDataset.id, import_type: 'accounts',
      original_filename: 'accounts.csv', status: 'completed', total_rows: 1, accepted_rows: 1, rejected_rows: 0,
      skipped_rows: 0, duplicate_rows: 0, error_summary: {}, created_at: '2026-01-01T00:00:00Z',
      completed_at: '2026-01-01T00:00:01Z', row_errors: [],
    } : undefined);
    const view = render(<TransactionsView onNavigateHome={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'CSV imports' }));
    fireEvent.change(screen.getByLabelText('CSV import type'), { target: { value: 'accounts' } });
    const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['external_id\nACC-CSV-1\n'], 'accounts.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'slice', { value: () => ({ text: async () => 'external_id\nACC-CSV-1\n' }) });
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByText(/Selected: accounts\.csv/);
    fireEvent.click(screen.getByRole('button', { name: 'Import CSV' }));
    expect(await screen.findByText('Import completed')).toBeInTheDocument();
    expect(calls.some(({ url, init }) => url.endsWith('/imports/accounts') && init.method === 'POST')).toBe(true);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CasesView } from './CasesView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'investigator-id', role: 'INVESTIGATOR' } }) }));

describe('CasesView API integration', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads persisted cases from the selected dataset', async () => {
    const { calls } = installEmptyApi();
    render(<CasesView onNavigateHome={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Investigation Cases' })).toBeInTheDocument();
    expect(await screen.findByText('No cases are available for this dataset and filter.')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/cases?`))).toBe(true);
  });

  it('opens the create form and requires a case title', async () => {
    installEmptyApi();
    render(<CasesView onNavigateHome={vi.fn()} />);
    await screen.findByText('No cases are available for this dataset and filter.');
    fireEvent.click(screen.getByRole('button', { name: 'New case' }));
    expect(screen.getByRole('heading', { name: 'Create investigation case' })).toBeInTheDocument();
    expect(screen.getByLabelText('Case title')).toBeRequired();
    expect(screen.getByRole('button', { name: 'Create case' })).toBeDisabled();
  });

  it('supports Escape dismissal and returns focus to the opening control', async () => {
    installEmptyApi();
    render(<CasesView onNavigateHome={vi.fn()} />);
    await screen.findByText('No cases are available for this dataset and filter.');
    const opener = screen.getByRole('button', { name: 'New case' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Create investigation case' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create investigation case' })).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('sends the supported category case filter to the backend', async () => {
    const { calls } = installEmptyApi();
    render(<CasesView onNavigateHome={vi.fn()} />);
    await screen.findByText('No cases are available for this dataset and filter.');
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'fraud-review' } });
    await waitFor(() => expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/cases?`) && url.includes('category=fraud-review'))).toBe(true));
  });

  it('persists a new case through the dataset-scoped case API', async () => {
    const caseId = 'c292e783-504a-4ef5-a47e-2ca45027c9e4';
    let createdCase: Record<string, unknown> | null = null;
    const { calls } = installEmptyApi((pathname, init) => {
      if (pathname.endsWith('/cases') && init.method === 'POST') {
        createdCase = {
          id: caseId, dataset_id: testDataset.id, title: 'Layering review', description: null,
          category: 'general', priority: 'high', status: 'open', created_by_id: 'investigator-id',
          created_by: null, assigned_to_id: null, assigned_to: null,
          opened_at: '2026-01-01T00:00:00Z', closed_at: null,
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', archived_at: null,
          account_count: 0, finding_count: 0, note_count: 0,
        };
        return createdCase;
      }
      if (pathname.endsWith('/cases')) return { items: createdCase ? [createdCase] : [], page: 1, page_size: 25, total: createdCase ? 1 : 0, total_pages: createdCase ? 1 : 0 };
      if (pathname.endsWith(`/cases/${caseId}/assignments`)) return { case_id: caseId, current_assignee: null, history: { items: [], page: 1, page_size: 100, total: 0, total_pages: 0 } };
      if (pathname.endsWith(`/cases/${caseId}`)) return createdCase;
      if (pathname.includes(`/cases/${caseId}/`)) return { items: [], page: 1, page_size: 100, total: 0, total_pages: 0 };
      return undefined;
    });
    render(<CasesView onNavigateHome={vi.fn()} />);
    await screen.findByText('No cases are available for this dataset and filter.');
    fireEvent.click(screen.getByRole('button', { name: 'New case' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Case title'), { target: { value: 'Layering review' } });
    fireEvent.change(dialog.getByLabelText('Priority'), { target: { value: 'high' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Create case' }));

    await waitFor(() => expect(calls.some(({ url, init }) => url.endsWith(`/datasets/${testDataset.id}/cases`) && init.method === 'POST')).toBe(true));
    const request = calls.find(({ url, init }) => url.endsWith(`/datasets/${testDataset.id}/cases`) && init.method === 'POST');
    expect(JSON.parse(String(request?.init.body))).toEqual({ title: 'Layering review', category: 'general', priority: 'high' });
    expect((await screen.findAllByText('Layering review')).length).toBeGreaterThan(0);
    const assigneeField = await screen.findByLabelText('Assign to active investigator UUID');
    fireEvent.change(assigneeField, { target: { value: 'not-a-uuid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update assignment' }));
    expect(await screen.findByText('Enter a valid investigator UUID or leave the field blank to unassign.')).toBeInTheDocument();
    expect(calls.some(({ url, init }) => url.endsWith(`/cases/${caseId}/assignment`) && init.method === 'PATCH')).toBe(false);
    fireEvent.change(assigneeField, { target: { value: 'b9ed8e2a-1527-4f46-9d61-18f6e9a74480' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update assignment' }));
    await waitFor(() => expect(calls.some(({ url, init }) => url.endsWith(`/cases/${caseId}/assignment`) && init.method === 'PATCH')).toBe(true));
    expect(await screen.findByText('Case changes saved.')).toBeInTheDocument();
  });

  it('returns to the dashboard when requested', async () => {
    installEmptyApi();
    const onNavigateHome = vi.fn();
    render(<CasesView onNavigateHome={onNavigateHome} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Back to Overview/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });
});

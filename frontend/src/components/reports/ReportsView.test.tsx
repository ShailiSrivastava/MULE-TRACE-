import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReportsView } from './ReportsView';
import { installEmptyApi, testDataset } from '../../test/dataset-view-fixture';

vi.mock('../../datasets/DatasetContext', () => ({ useDataset: () => ({ dataset: testDataset }) }));

describe('ReportsView API integration', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('loads cases and offers only the backend-supported case exports', async () => {
    const { calls } = installEmptyApi();
    const onNavigateHome = vi.fn();
    render(<ReportsView onNavigateHome={onNavigateHome} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Reports & Export' })).toBeInTheDocument();
    expect(await screen.findByText('No cases are available for export in this dataset.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download investigation PDF/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Download evidence CSV/i })).toBeDisabled();
    expect(calls.some(({ url }) => url.includes(`/datasets/${testDataset.id}/cases?`))).toBe(true);
    expect(screen.getByText(/general dashboard report and JSON export are not available/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(onNavigateHome).toHaveBeenCalledOnce();
  });

  it('downloads a selected case PDF through the report endpoint', async () => {
    const caseId = 'c292e783-504a-4ef5-a47e-2ca45027c9e4';
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const pathname = new URL(url).pathname;
      calls.push(pathname);
      if (pathname.endsWith('/cases')) return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ items: [{ id: caseId, title: 'Review case', status: 'open' }], page: 1, page_size: 100, total: 1, total_pages: 1 }),
      } as Response;
      return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/pdf', 'Content-Disposition': 'attachment; filename="case-review.pdf"' }),
        blob: async () => new Blob(['verified report']),
      } as Response;
    }));
    const DownloadURL = Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => 'blob:muletrace-report'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal('URL', DownloadURL);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<ReportsView onNavigateHome={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText('Report case'), { target: { value: caseId } });
    fireEvent.click(screen.getByRole('button', { name: /Download investigation PDF/i }));
    expect(await screen.findByRole('status')).toHaveTextContent('Investigation PDF download started.');
    expect(calls).toContain(`/api/v1/datasets/${testDataset.id}/cases/${caseId}/reports/investigation.pdf`);
    fireEvent.click(screen.getByRole('button', { name: /Download evidence CSV/i }));
    expect(await screen.findByText('Evidence CSV download started.')).toBeInTheDocument();
    expect(calls).toContain(`/api/v1/datasets/${testDataset.id}/cases/${caseId}/exports/evidence.csv`);
  });
});

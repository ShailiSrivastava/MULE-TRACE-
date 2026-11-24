import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';

const user = {
  id: 'b9ed8e2a-1527-4f46-9d61-18f6e9a74480',
  email: 'analyst@example.test',
  display_name: 'Test Analyst',
  role: 'ANALYST',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
};

const dataset = {
  id: '75520c10-b648-4df1-a4c4-1991dbec23c8',
  name: 'Reviewed dataset',
  description: null,
  source: null,
  status: 'draft',
  is_synthetic: false,
  metadata: {},
  account_count: 0,
  transaction_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const page = (items: unknown[] = []) => ({ items, page: 1, page_size: 100, total: items.length, total_pages: items.length ? 1 : 0 });
const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ 'content-type': 'application/json', 'X-Request-ID': 'test-request-id' }),
  json: async () => body,
  text: async () => JSON.stringify(body),
}) as Response;

describe('MuleTrace API connected application flow', () => {
  let requests: Array<{ url: string; init: RequestInit }>;
  let rejectLogin: boolean;
  let accessibleDatasets: unknown[];

  beforeEach(() => {
    requests = [];
    rejectLogin = false;
    accessibleDatasets = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      const path = new URL(url).pathname;
      requests.push({ url, init });
      if (path.endsWith('/auth/login')) {
        if (rejectLogin) return jsonResponse({ detail: 'Email or password is incorrect.' }, 401);
        return jsonResponse({ access_token: 'short-lived-test-token', token_type: 'bearer', expires_in: 900 });
      }
      if (path.endsWith('/auth/me')) return jsonResponse(user);
      if (path.endsWith('/datasets') && init.method === 'POST') return jsonResponse(dataset, 201);
      if (path.endsWith('/datasets')) return jsonResponse(page(accessibleDatasets));
      if (path.endsWith('/cases') || path.endsWith('/analysis')) return jsonResponse(page());
      return jsonResponse(null);
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('starts on the real sign-in form and does not expose a demo login', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Analyst Sign In' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Analyst Email/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Demo Session|Preview Investigator/i })).not.toBeInTheDocument();
  });

  it('shows a generic backend credential error and does not load the user profile', async () => {
    rejectLogin = true;
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Analyst Email/i), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'IncorrectPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
    expect(requests.map(({ url }) => new URL(url).pathname)).toEqual(['/api/v1/auth/login']);
  });

  it('authenticates against the API, selects an accessible dataset, creates one and signs out', async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Analyst Email/i), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'CorrectPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(await screen.findByText('No accessible datasets yet. Create one to begin.')).toBeInTheDocument();
    const meRequest = requests.find(({ url }) => url.endsWith('/auth/me'));
    expect(new Headers(meRequest?.init.headers).get('Authorization')).toBe('Bearer short-lived-test-token');

    fireEvent.click(screen.getByText('Create dataset'));
    fireEvent.change(screen.getByLabelText('Dataset name'), { target: { value: 'Reviewed dataset' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create dataset' }));

    await waitFor(() => expect(screen.getByText('Financial Intelligence Overview')).toBeInTheDocument());
    const createRequest = requests.find(({ url, init }) => url.endsWith('/datasets') && init.method === 'POST');
    expect(JSON.parse(String(createRequest?.init.body))).toMatchObject({ name: 'Reviewed dataset' });
    expect(screen.getByText(/No analysis job has been recorded/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Sign Out/i })[0]);
    expect(await screen.findByRole('heading', { name: 'Analyst Sign In' })).toBeInTheDocument();
  });

  it('scopes screen requests to the newly selected accessible dataset', async () => {
    const secondDataset = { ...dataset, id: 'd950e69f-3ac3-45a4-9626-719188dc2e04', name: 'Second dataset' };
    accessibleDatasets = [dataset, secondDataset];
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Analyst Email/i), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'CorrectPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(await screen.findByText('Financial Intelligence Overview')).toBeInTheDocument();
    expect(screen.getByText('Test Analyst')).toBeInTheDocument();
    fireEvent.change(screen.getAllByLabelText('Active dataset')[0], { target: { value: secondDataset.id } });

    await waitFor(() => expect(requests.some(({ url }) => url.includes(`/datasets/${secondDataset.id}/analytics`))).toBe(true));
    expect(sessionStorage.getItem('muletrace_active_dataset')).toBe(secondDataset.id);
  });
});

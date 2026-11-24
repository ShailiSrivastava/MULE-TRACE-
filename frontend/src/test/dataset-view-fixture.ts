import { vi } from 'vitest';

export const testDataset = {
  id: '75520c10-b648-4df1-a4c4-1991dbec23c8',
  name: 'Reviewed dataset',
  description: null,
  source: null,
  status: 'ready',
  is_synthetic: false,
  metadata: {},
  account_count: 0,
  transaction_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

export const emptyPage = (page = 1, pageSize = 25) => ({
  items: [], page, page_size: pageSize, total: 0, total_pages: 0,
});

export function installEmptyApi(override?: (pathname: string, init: RequestInit) => unknown | undefined) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    const pathname = new URL(url).pathname;
    let body = override?.(pathname, init);
    if (body === undefined && /\/(transactions|accounts|imports|findings|cases|analysis|models|anomalies)$/.test(pathname)) {
      body = emptyPage();
    }
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json', 'X-Request-ID': 'component-test-request' }),
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

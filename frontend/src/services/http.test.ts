import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, queryString, setAccessToken, setUnauthorizedHandler, uploadFile } from './http';

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json', 'X-Request-ID': 'response-request-id' }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe('HTTP client contract', () => {
  afterEach(() => {
    setAccessToken(null);
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('uses the versioned API path and sends bearer, correlation and JSON headers', async () => {
    setAccessToken('test-access-token');
    const fetchMock = vi.fn(async () => jsonResponse({ id: 'persisted-id' }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiRequest<{ id: string }>('/datasets', { method: 'POST', json: { name: 'Case dataset' } });
    expect(result).toEqual({ id: 'persisted-id' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(new URL(url).pathname).toBe('/api/v1/datasets');
    expect(headers.get('Authorization')).toBe('Bearer test-access-token');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('X-Request-ID')).toBeTruthy();
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Case dataset' });
  });

  it('preserves the backend error envelope and request correlation ID', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      error: { code: 'DATASET_FORBIDDEN', message: 'Dataset not found.', request_id: 'backend-request-id', details: null },
    }, 403)));

    await expect(apiRequest('/datasets/private')).rejects.toMatchObject({
      name: 'ApiError', status: 403, code: 'DATASET_FORBIDDEN',
      message: 'Dataset not found.', requestId: 'backend-request-id',
    });
  });

  it('clears the unauthorized session for protected requests, but not a failed login', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'Unauthorized' }, 401)));

    await expect(apiRequest('/datasets')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();
    onUnauthorized.mockClear();
    await expect(apiRequest('/auth/login', { method: 'POST', json: { email: 'user@example.test', password: 'bad' } })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('uploads a file without overriding the browser multipart boundary', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ id: 'import-job-id' }));
    vi.stubGlobal('fetch', fetchMock);
    const file = new File(['external_id\nACC-1\n'], 'accounts.csv', { type: 'text/csv' });

    await uploadFile('/datasets/test/imports/accounts', file);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBeInstanceOf(FormData);
    expect(new Headers(init.headers).has('Content-Type')).toBe(false);
  });

  it('omits unset query parameters and encodes filter values', () => {
    expect(queryString({ page: 2, currency: 'USD & EUR', ignored: undefined, none: null })).toBe('?page=2&currency=USD+%26+EUR');
  });
});

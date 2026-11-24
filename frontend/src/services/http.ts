import type { Page } from './types';

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (configuredBase || 'http://localhost:8000').replace(/\/+$/, '');
const API_PREFIX = '/api/v1';
const REQUEST_TIMEOUT_MS = 30_000;

let accessToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: unknown;

  constructor(message: string, options: {
    status?: number;
    code?: string;
    requestId?: string | null;
    details?: unknown;
  } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.code = options.code ?? 'REQUEST_FAILED';
    this.requestId = options.requestId ?? null;
    this.details = options.details;
  }
}

function errorFromPayload(status: number, payload: unknown, requestId: string | null) {
  const body = payload && typeof payload === 'object'
    ? payload as Record<string, unknown>
    : {};
  const envelope = body.error && typeof body.error === 'object'
    ? body.error as Record<string, unknown>
    : body;
  const code = typeof envelope.code === 'string' ? envelope.code : `HTTP_${status}`;
  const message = typeof envelope.message === 'string'
    ? envelope.message
    : typeof body.detail === 'string'
      ? body.detail
      : status === 401
        ? 'Your session has expired. Please sign in again.'
        : status === 403
          ? 'You do not have permission to perform this action.'
          : 'The request could not be completed.';
  const id = typeof envelope.request_id === 'string'
    ? envelope.request_id
    : requestId;
  return new ApiError(message, { status, code, requestId: id, details: envelope.details });
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { json?: unknown; api?: boolean } = {},
): Promise<T> {
  const { json, api = true, ...requestInit } = init;
  const controller = new AbortController();
  const externalSignal = requestInit.signal;
  let timedOut = false;
  const relayAbort = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener('abort', relayAbort, { once: true });
  const timeout = globalThis.setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
  const headers = new Headers(requestInit.headers);
  if (json !== undefined) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const requestId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  headers.set('X-Request-ID', requestId);
  let body = requestInit.body;
  if (json !== undefined) body = JSON.stringify(json);
  const url = `${API_BASE_URL}${api ? API_PREFIX : ''}${path.startsWith('/') ? path : `/${path}`}`;

  try {
    const response = await fetch(url, {
      ...requestInit,
      headers,
      body,
      signal: controller.signal,
    });
    const responseRequestId = response.headers.get('X-Request-ID') ?? requestId;
    if (!response.ok) {
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      const error = errorFromPayload(response.status, payload, responseRequestId);
      if (response.status === 401 && !path.endsWith('/auth/login')) unauthorizedHandler?.();
      throw error;
    }
    if (response.status === 204) return undefined as T;
    if (response.headers.get('content-type')?.includes('application/json')) {
      return await response.json() as T;
    }
    return await response.text() as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (isAbortError(error)) {
      throw new ApiError(timedOut ? 'The request timed out.' : 'The request was cancelled.', { code: timedOut ? 'REQUEST_TIMEOUT' : 'REQUEST_CANCELLED' });
    }
    throw new ApiError('Cannot reach the MuleTrace API. Check the backend connection and try again.', {
      code: 'NETWORK_ERROR',
      details: error,
    });
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', relayAbort);
  }
}

export function queryString<T extends object>(values: T) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values) as Array<[string, string | number | boolean | null | undefined]>) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  const value = query.toString();
  return value ? `?${value}` : '';
}

export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  return apiRequest<T>(path, { method: 'POST', body: form });
}

export async function downloadFile(path: string, suggestedName: string): Promise<void> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = globalThis.setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
  const headers = new Headers();
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  headers.set('X-Request-ID', crypto.randomUUID?.() ?? `${Date.now()}`);
  try {
    const response = await fetch(`${API_BASE_URL}${API_PREFIX}${path.startsWith('/') ? path : `/${path}`}`, { headers, signal: controller.signal });
    if (!response.ok) {
      let payload: unknown;
      try { payload = await response.json(); } catch { payload = null; }
      const error = errorFromPayload(response.status, payload, response.headers.get('X-Request-ID'));
      if (response.status === 401) unauthorizedHandler?.();
      throw error;
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const filenameMatch = disposition.match(/filename\*?=(?:UTF-8''|\")?([^;\"]+)/i);
    let filename = filenameMatch?.[1] ?? suggestedName;
    try { filename = decodeURIComponent(filename.replace(/^"|"$/g, '')); } catch { /* Use the server-provided text as-is. */ }
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl; anchor.download = filename;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (isAbortError(error)) throw new ApiError(timedOut ? 'The download timed out.' : 'The download was cancelled.', { code: timedOut ? 'REQUEST_TIMEOUT' : 'REQUEST_CANCELLED' });
    throw new ApiError('Cannot reach the MuleTrace API to download this file.', { code: 'NETWORK_ERROR' });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export function firstPage<T>(page: Page<T>): T[] {
  return page.items;
}

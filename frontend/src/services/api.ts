import { apiRequest, downloadFile, queryString, uploadFile } from './http';
import type {
  Account, AccountCreate, AccountUpdate, AnalysisJob, Case, CaseAccountLink, CaseFindingLink, CaseNote,
  CaseNoteRevision, Dataset, DatasetAnalytics, DatasetCreate, Finding,
  FindingDetail, GraphEdge, GraphNeighborhood, GraphNode, GraphOverview,
  GraphPaths, ImportJob, MLModelMetadata, Page, RiskDistribution,
  RiskSummary, SyntheticGenerationRequest, SyntheticGenerationResult,
  TokenResponse, Transaction, TransactionCreate, TransactionUpdate, User, UUID,
} from './types';

export const authApi = {
  login: (email: string, password: string) => apiRequest<TokenResponse>('/auth/login', {
    method: 'POST', json: { email, password },
  }),
  me: (signal?: AbortSignal) => apiRequest<User>('/auth/me', { signal }),
};

export const healthApi = {
  live: (signal?: AbortSignal) => apiRequest<Record<string, string>>('/health/live', { api: false, signal }),
  ready: (signal?: AbortSignal) => apiRequest<Record<string, string>>('/health/ready', { api: false, signal }),
};

export const datasetApi = {
  list: (page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<Dataset>>(`/datasets${queryString({ page, page_size })}`, { signal }),
  get: (datasetId: UUID, signal?: AbortSignal) => apiRequest<Dataset>(`/datasets/${encodeURIComponent(datasetId)}`, { signal }),
  create: (payload: DatasetCreate) => apiRequest<Dataset>('/datasets', { method: 'POST', json: payload }),
  update: (datasetId: UUID, payload: Partial<DatasetCreate>) => apiRequest<Dataset>(`/datasets/${encodeURIComponent(datasetId)}`, { method: 'PATCH', json: payload }),
};

export interface AccountFilters {
  page?: number; page_size?: number; account_type?: string; country_code?: string; external_id?: string;
}
export interface TransactionFilters {
  page?: number; page_size?: number; account_id?: UUID; sender_account_id?: UUID;
  receiver_account_id?: UUID; min_amount?: string; max_amount?: string; currency?: string;
  start_at?: string; end_at?: string; sort_by?: 'occurred_at' | 'created_at' | 'amount' | 'currency';
  sort_order?: 'asc' | 'desc';
}

export const accountApi = {
  list: (datasetId: UUID, filters: AccountFilters = {}, signal?: AbortSignal) => apiRequest<Page<Account>>(`/datasets/${datasetId}/accounts${queryString(filters)}`, { signal }),
  get: (datasetId: UUID, accountId: UUID, signal?: AbortSignal) => apiRequest<Account>(`/datasets/${datasetId}/accounts/${accountId}`, { signal }),
  create: (datasetId: UUID, payload: AccountCreate) => apiRequest<Account>(`/datasets/${datasetId}/accounts`, { method: 'POST', json: payload }),
  update: (datasetId: UUID, accountId: UUID, payload: AccountUpdate) => apiRequest<Account>(`/datasets/${datasetId}/accounts/${accountId}`, { method: 'PATCH', json: payload }),
};

export const transactionApi = {
  list: (datasetId: UUID, filters: TransactionFilters = {}, signal?: AbortSignal) => apiRequest<Page<Transaction>>(`/datasets/${datasetId}/transactions${queryString(filters)}`, { signal }),
  get: (datasetId: UUID, transactionId: UUID, signal?: AbortSignal) => apiRequest<Transaction>(`/datasets/${datasetId}/transactions/${transactionId}`, { signal }),
  create: (datasetId: UUID, payload: TransactionCreate) => apiRequest<Transaction>(`/datasets/${datasetId}/transactions`, { method: 'POST', json: payload }),
  update: (datasetId: UUID, transactionId: UUID, payload: TransactionUpdate) => apiRequest<Transaction>(`/datasets/${datasetId}/transactions/${transactionId}`, { method: 'PATCH', json: payload }),
};

export const importApi = {
  accounts: (datasetId: UUID, file: File) => uploadFile<ImportJob>(`/datasets/${datasetId}/imports/accounts`, file),
  transactions: (datasetId: UUID, file: File) => uploadFile<ImportJob>(`/datasets/${datasetId}/imports/transactions`, file),
  list: (datasetId: UUID, page = 1, page_size = 25, signal?: AbortSignal) => apiRequest<Page<ImportJob>>(`/datasets/${datasetId}/imports${queryString({ page, page_size })}`, { signal }),
  get: (datasetId: UUID, jobId: UUID, signal?: AbortSignal) => apiRequest<ImportJob>(`/datasets/${datasetId}/imports/${jobId}`, { signal }),
};

export const syntheticApi = {
  generate: (datasetId: UUID, payload: SyntheticGenerationRequest) => apiRequest<SyntheticGenerationResult>(`/datasets/${datasetId}/synthetic-data`, { method: 'POST', json: payload }),
};

export const graphApi = {
  overview: (datasetId: UUID, filters: Record<string, string | number | undefined> = {}, signal?: AbortSignal) => apiRequest<GraphOverview>(`/datasets/${datasetId}/graph/overview${queryString(filters)}`, { signal }),
  nodes: (datasetId: UUID, page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<GraphNode>>(`/datasets/${datasetId}/graph/nodes${queryString({ page, page_size })}`, { signal }),
  edges: (datasetId: UUID, page = 1, page_size = 500, signal?: AbortSignal) => apiRequest<Page<GraphEdge>>(`/datasets/${datasetId}/graph/edges${queryString({ page, page_size, sort_by: 'occurred_at', sort_order: 'asc' })}`, { signal }),
  network: (datasetId: UUID, accountId: UUID, filters: Record<string, string | number | undefined> = {}, signal?: AbortSignal) => apiRequest<Record<string, unknown>>(`/datasets/${datasetId}/accounts/${accountId}/network${queryString(filters)}`, { signal }),
  neighborhood: (datasetId: UUID, accountId: UUID, depth: number, direction: 'incoming' | 'outgoing' | 'both' = 'both', filters: Record<string, string | number | undefined> = {}, signal?: AbortSignal) => apiRequest<GraphNeighborhood>(`/datasets/${datasetId}/accounts/${accountId}/neighborhood${queryString({ depth, direction, ...filters })}`, { signal }),
  paths: (datasetId: UUID, source: UUID, target: UUID, max_hops = 4, signal?: AbortSignal, filters: Record<string, string | number | undefined> = {}) => apiRequest<GraphPaths>(`/datasets/${datasetId}/graph/paths${queryString({ source_account_id: source, target_account_id: target, max_hops, max_paths: 25, ...filters })}`, { signal }),
};

export const analyticsApi = {
  dataset: (datasetId: UUID, signal?: AbortSignal) => apiRequest<DatasetAnalytics>(`/datasets/${datasetId}/analytics`, { signal }),
  riskDistribution: (datasetId: UUID, signal?: AbortSignal) => apiRequest<RiskDistribution>(`/datasets/${datasetId}/analytics/risk-distribution`, { signal }),
  models: (datasetId: UUID, page = 1, page_size = 25, signal?: AbortSignal) => apiRequest<Page<MLModelMetadata>>(`/datasets/${datasetId}/analytics/ml/models${queryString({ page, page_size })}`, { signal }),
  anomalies: (datasetId: UUID, page = 1, page_size = 25, signal?: AbortSignal) => apiRequest<Page<Finding>>(`/datasets/${datasetId}/analytics/ml/anomalies${queryString({ page, page_size })}`, { signal }),
  account: (datasetId: UUID, accountId: UUID, signal?: AbortSignal) => apiRequest<Record<string, unknown>>(`/datasets/${datasetId}/accounts/${accountId}/analytics`, { signal }),
};

export interface FindingFilters {
  page?: number; page_size?: number; category?: string; severity?: string; risk_level?: string;
  status?: string; assigned_to_id?: UUID; unassigned?: boolean; start_at?: string; end_at?: string;
  sort_by?: 'created_at' | 'first_detected_at' | 'last_detected_at' | 'severity' | 'status';
  sort_order?: 'asc' | 'desc';
}
export const findingApi = {
  list: (datasetId: UUID, filters: FindingFilters = {}, signal?: AbortSignal) => apiRequest<Page<Finding>>(`/datasets/${datasetId}/findings${queryString(filters)}`, { signal }),
  get: (datasetId: UUID, findingId: UUID, signal?: AbortSignal) => apiRequest<FindingDetail>(`/datasets/${datasetId}/findings/${findingId}`, { signal }),
  setStatus: (datasetId: UUID, findingId: UUID, status: string, reason?: string) => apiRequest<FindingDetail>(`/datasets/${datasetId}/findings/${findingId}/status`, { method: 'PATCH', json: { status, reason } }),
  assign: (datasetId: UUID, findingId: UUID, assigned_to_id: UUID | null) => apiRequest<FindingDetail>(`/datasets/${datasetId}/findings/${findingId}/assignment`, { method: 'PATCH', json: { assigned_to_id } }),
  summary: (datasetId: UUID, signal?: AbortSignal) => apiRequest<RiskSummary>(`/datasets/${datasetId}/risk-summary`, { signal }),
  accountRisk: (datasetId: UUID, accountId: UUID, signal?: AbortSignal) => apiRequest<Record<string, unknown>>(`/datasets/${datasetId}/accounts/${accountId}/risk`, { signal }),
};

export const analysisApi = {
  submit: (datasetId: UUID, idempotencyKey: string) => apiRequest<AnalysisJob>(`/datasets/${datasetId}/analysis`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, json: {} }),
  list: (datasetId: UUID, page = 1, page_size = 25, signal?: AbortSignal) => apiRequest<Page<AnalysisJob>>(`/datasets/${datasetId}/analysis${queryString({ page, page_size })}`, { signal }),
  get: (datasetId: UUID, jobId: UUID, signal?: AbortSignal) => apiRequest<AnalysisJob>(`/datasets/${datasetId}/analysis/${jobId}`, { signal }),
  cancel: (datasetId: UUID, jobId: UUID) => apiRequest<{ job: AnalysisJob; cancellation: string }>(`/datasets/${datasetId}/analysis/${jobId}/cancel`, { method: 'POST' }),
};

export interface CaseFilters {
  page?: number; page_size?: number; status?: string; priority?: string; category?: string;
  assigned_to_id?: UUID; unassigned?: boolean; include_archived?: boolean;
  sort_by?: 'created_at' | 'updated_at' | 'opened_at' | 'status' | 'priority' | 'title';
  sort_order?: 'asc' | 'desc';
}
export const caseApi = {
  list: (datasetId: UUID, filters: CaseFilters = {}, signal?: AbortSignal) => apiRequest<Page<Case>>(`/datasets/${datasetId}/cases${queryString(filters)}`, { signal }),
  get: (datasetId: UUID, caseId: UUID, signal?: AbortSignal) => apiRequest<Case>(`/datasets/${datasetId}/cases/${caseId}`, { signal }),
  create: (datasetId: UUID, payload: { title: string; description?: string; category?: string; priority?: Case['priority'] }) => apiRequest<Case>(`/datasets/${datasetId}/cases`, { method: 'POST', json: payload }),
  update: (datasetId: UUID, caseId: UUID, payload: Partial<Pick<Case, 'title' | 'description' | 'category' | 'priority' | 'status'>>) => apiRequest<Case>(`/datasets/${datasetId}/cases/${caseId}`, { method: 'PATCH', json: payload }),
  archive: (datasetId: UUID, caseId: UUID) => apiRequest<Case>(`/datasets/${datasetId}/cases/${caseId}`, { method: 'DELETE' }),
  assign: (datasetId: UUID, caseId: UUID, assigned_to_id: UUID | null) => apiRequest<Case>(`/datasets/${datasetId}/cases/${caseId}/assignment`, { method: 'PATCH', json: { assigned_to_id } }),
  accounts: (datasetId: UUID, caseId: UUID, page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<CaseAccountLink>>(`/datasets/${datasetId}/cases/${caseId}/accounts${queryString({ page, page_size })}`, { signal }),
  addAccount: (datasetId: UUID, caseId: UUID, account_id: UUID, note?: string) => apiRequest<CaseAccountLink>(`/datasets/${datasetId}/cases/${caseId}/accounts`, { method: 'POST', json: { account_id, note } }),
  removeAccount: (datasetId: UUID, caseId: UUID, accountId: UUID) => apiRequest<void>(`/datasets/${datasetId}/cases/${caseId}/accounts/${accountId}`, { method: 'DELETE' }),
  findings: (datasetId: UUID, caseId: UUID, page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<CaseFindingLink>>(`/datasets/${datasetId}/cases/${caseId}/findings${queryString({ page, page_size })}`, { signal }),
  addFinding: (datasetId: UUID, caseId: UUID, finding_id: UUID, note?: string) => apiRequest<CaseFindingLink>(`/datasets/${datasetId}/cases/${caseId}/findings`, { method: 'POST', json: { finding_id, note } }),
  removeFinding: (datasetId: UUID, caseId: UUID, findingId: UUID) => apiRequest<void>(`/datasets/${datasetId}/cases/${caseId}/findings/${findingId}`, { method: 'DELETE' }),
  notes: (datasetId: UUID, caseId: UUID, page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<CaseNote>>(`/datasets/${datasetId}/cases/${caseId}/notes${queryString({ page, page_size })}`, { signal }),
  addNote: (datasetId: UUID, caseId: UUID, content: string) => apiRequest<CaseNote>(`/datasets/${datasetId}/cases/${caseId}/notes`, { method: 'POST', json: { content } }),
  updateNote: (datasetId: UUID, caseId: UUID, noteId: UUID, content: string) => apiRequest<CaseNote>(`/datasets/${datasetId}/cases/${caseId}/notes/${noteId}`, { method: 'PATCH', json: { content } }),
  archiveNote: (datasetId: UUID, caseId: UUID, noteId: UUID) => apiRequest<CaseNote>(`/datasets/${datasetId}/cases/${caseId}/notes/${noteId}`, { method: 'DELETE' }),
  noteHistory: (datasetId: UUID, caseId: UUID, noteId: UUID, signal?: AbortSignal) => apiRequest<Page<CaseNoteRevision>>(`/datasets/${datasetId}/cases/${caseId}/notes/${noteId}/history`, { signal }),
  timeline: (datasetId: UUID, caseId: UUID, page = 1, page_size = 100, signal?: AbortSignal) => apiRequest<Page<import('./types').TimelineEvent>>(`/datasets/${datasetId}/cases/${caseId}/timeline${queryString({ page, page_size })}`, { signal }),
  assignments: (datasetId: UUID, caseId: UUID, signal?: AbortSignal) => apiRequest<Record<string, unknown>>(`/datasets/${datasetId}/cases/${caseId}/assignments`, { signal }),
  downloadPdf: (datasetId: UUID, caseId: UUID) => downloadFile(`/datasets/${datasetId}/cases/${caseId}/reports/investigation.pdf`, `case-${caseId}.pdf`),
  downloadCsv: (datasetId: UUID, caseId: UUID) => downloadFile(`/datasets/${datasetId}/cases/${caseId}/exports/evidence.csv`, `case-${caseId}-evidence.csv`),
};

// Feature groups share this client so the API prefix and authentication stay consistent.
export type { Page };

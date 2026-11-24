export type UUID = string;
export type Role = 'ADMIN' | 'INVESTIGATOR' | 'ANALYST';
export type FindingStatus = 'NEW' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';
export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface Page<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface User {
  id: UUID;
  email: string;
  display_name: string | null;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
}

export interface Dataset {
  id: UUID;
  name: string;
  description: string | null;
  source: string | null;
  status: 'draft' | 'ready' | 'failed' | 'archived';
  is_synthetic: boolean;
  metadata: Record<string, unknown>;
  account_count: number;
  transaction_count: number;
  created_at: string;
  updated_at: string;
}

export interface DatasetCreate {
  name: string;
  description?: string | null;
  source?: string | null;
  metadata?: Record<string, unknown>;
}

export interface Account {
  id: UUID;
  dataset_id: UUID;
  external_id: string;
  account_type: string | null;
  institution_code: string | null;
  country_code: string | null;
  metadata: Record<string, unknown>;
  transaction_count: number;
  created_at: string;
  updated_at: string;
}

export type AccountCreate = Pick<Account, 'external_id'> & Partial<Pick<Account, 'account_type' | 'institution_code' | 'country_code' | 'metadata'>>;
export type AccountUpdate = Partial<Pick<Account, 'external_id' | 'account_type' | 'institution_code' | 'country_code' | 'metadata'>>;

export interface Transaction {
  id: UUID;
  dataset_id: UUID;
  sender_account_id: UUID;
  receiver_account_id: UUID;
  external_transaction_id: string | null;
  amount: string;
  currency: string;
  transaction_type: string | null;
  channel: string | null;
  status: string | null;
  occurred_at: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type TransactionCreate = Pick<Transaction, 'sender_account_id' | 'receiver_account_id' | 'amount' | 'currency' | 'occurred_at'> & Partial<Pick<Transaction, 'external_transaction_id' | 'transaction_type' | 'channel' | 'status' | 'metadata'>>;
export type TransactionUpdate = Partial<Pick<Transaction, 'external_transaction_id' | 'amount' | 'currency' | 'transaction_type' | 'channel' | 'status' | 'occurred_at' | 'metadata'>>;

export interface CurrencyTotal {
  currency: string;
  transaction_count: number;
  total_amount: string;
}

export interface RiskSummary {
  dataset_id: UUID;
  total_findings: number;
  findings_by_category: Record<string, number>;
  findings_by_severity: Record<string, number>;
  findings_by_status: Record<string, number>;
  findings_by_risk_level: Record<string, number>;
  affected_account_count: number;
  affected_transaction_count: number;
  latest_analysis_at: string | null;
}

export interface RiskAssessment {
  score: string;
  risk_level: RiskLevel;
  scoring_model_version: string;
  score_components: Record<string, unknown>;
  assessed_at: string;
  analysis_job_id: UUID;
}

export interface AnalysisJob {
  id: UUID;
  dataset_id: UUID;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress_percent: number;
  current_stage: string | null;
  retry_count: number;
  cancel_requested: boolean;
  result_summary: Record<string, unknown> | null;
  error_summary: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface DatasetAnalytics {
  dataset_id: UUID;
  dataset_name: string;
  dataset_status: string;
  is_synthetic: boolean;
  created_at: string;
  account_count: number;
  transaction_count: number;
  transaction_volume_by_currency: CurrencyTotal[];
  finding_summary: RiskSummary;
  latest_analysis: AnalysisJob | null;
}

export interface RiskBand {
  risk_level: RiskLevel;
  account_count: number;
  average_score: string | null;
}

export interface RiskDistribution {
  dataset_id: UUID;
  accounts_by_risk_level: RiskBand[];
  unscored_account_count: number;
  latest_account_assessment_at: string | null;
  findings_by_risk_level: Record<string, number>;
}

export interface GraphNode {
  data: {
    id: UUID;
    label: string;
    account_type: string | null;
    institution_code: string | null;
    country_code: string | null;
  };
}

export interface GraphEdge {
  data: {
    id: UUID;
    transaction_id: UUID;
    source: UUID;
    target: UUID;
    amount: string;
    currency: string;
    occurred_at: string;
    transaction_type: string | null;
    channel: string | null;
    status: string | null;
  };
}

export interface GraphOverview {
  schema_version: string;
  dataset_id: UUID;
  node_count: number;
  edge_count: number;
  directed_density: number;
  currency_totals: CurrencyTotal[];
  filters: Record<string, unknown>;
}

export interface GraphNeighborhood {
  dataset_id: UUID;
  root_account_id: UUID;
  depth: number;
  direction: 'incoming' | 'outgoing' | 'both';
  node_count: number;
  edge_count: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  filters: Record<string, unknown>;
}

export interface GraphPath {
  account_ids: UUID[];
  transactions: Array<{
    transaction_id: UUID;
    source: UUID;
    target: UUID;
    amount: string;
    currency: string;
    occurred_at: string;
  }>;
}

export interface GraphPaths {
  dataset_id: UUID;
  source_account_id: UUID;
  target_account_id: UUID;
  source_found: boolean;
  target_found: boolean;
  paths: GraphPath[];
  truncated: boolean;
  expanded_edges: number;
}

export interface Finding {
  id: UUID;
  dataset_id: UUID;
  detector_name: string;
  detector_version: string;
  category: string;
  severity: Severity;
  title: string;
  explanation: string;
  deduplication_key: string;
  status: FindingStatus;
  assigned_to_id: UUID | null;
  first_detected_at: string;
  last_detected_at: string;
  event_window_start: string | null;
  event_window_end: string | null;
  account_count: number;
  transaction_count: number;
  risk_score: string | null;
  risk_level: RiskLevel | null;
  scoring_model_version: string | null;
  created_at: string;
  updated_at: string;
}

export interface FindingDetail extends Finding {
  parameters: Record<string, unknown>;
  evidence: Record<string, unknown>;
  accounts: Array<{ account_id: UUID; relationship_role: string }>;
  transactions: Array<{ transaction_id: UUID; evidence_role: string }>;
  observations: Array<Record<string, unknown>>;
  status_history: Array<{
    id: UUID;
    from_status: FindingStatus | null;
    to_status: FindingStatus;
    reason: string | null;
    changed_by_id: UUID | null;
    changed_at: string;
  }>;
}

export interface MLModelMetadata {
  id: UUID;
  model_name: string;
  model_version: string;
  feature_schema_version: string;
  entity_type: 'ACCOUNT' | 'TRANSACTION';
  training_dataset_id: UUID | null;
  training_timestamp: string;
  training_sample_count: number;
  feature_names: string[];
  model_parameters: Record<string, unknown>;
  preprocessing_config: Record<string, unknown>;
  evaluation_metrics: Record<string, unknown> | null;
  random_seed: number;
  status: 'TRAINED' | 'EVALUATED' | 'ARCHIVED';
  created_at: string;
}

export interface ImportJob {
  id: UUID;
  dataset_id: UUID;
  import_type: 'accounts' | 'transactions';
  original_filename: string;
  status: 'pending' | 'completed' | 'failed';
  total_rows: number;
  accepted_rows: number;
  rejected_rows: number;
  skipped_rows: number;
  duplicate_rows: number;
  error_summary: Record<string, unknown>;
  created_at: string;
  completed_at: string | null;
  row_errors?: Array<{ row: number; code: string; message: string }>;
}

export type SyntheticPattern = 'rapid_successive' | 'fan_in' | 'fan_out' | 'circular' | 'multi_hop' | 'unusual_amount' | 'unusual_frequency';

export interface SyntheticGenerationRequest {
  account_count: number;
  transaction_count: number;
  start_at: string;
  end_at: string;
  currencies: string[];
  seed: number;
  patterns: SyntheticPattern[];
}

export interface SyntheticGenerationResult {
  dataset_id: UUID;
  seed: number;
  account_count: number;
  transaction_count: number;
  normal_transaction_count: number;
  ground_truth_label_count: number;
  patterns: string[];
  is_synthetic: boolean;
}

export interface Case {
  id: UUID;
  dataset_id: UUID;
  title: string;
  description: string | null;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_review' | 'resolved' | 'closed';
  created_by_id: UUID | null;
  created_by?: Investigator | null;
  assigned_to_id: UUID | null;
  assigned_to?: Investigator | null;
  opened_at: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  account_count: number;
  finding_count: number;
  note_count: number;
}

export interface Investigator {
  id: UUID;
  display_name: string | null;
  role: Role;
  is_active: boolean;
}

export interface CaseAccountLink {
  dataset_id: UUID;
  case_id: UUID;
  account_id: UUID;
  account_type: string | null;
  institution_code: string | null;
  country_code: string | null;
  evidence_snapshot: Record<string, unknown> | null;
  note: string | null;
  added_by_id: UUID | null;
  linked_at: string;
  removed_at: string | null;
}

export interface CaseFindingLink {
  dataset_id: UUID;
  case_id: UUID;
  finding_id: UUID;
  category: string;
  severity: Severity;
  status: FindingStatus;
  title: string;
  explanation: string;
  evidence_snapshot: Record<string, unknown>;
  note: string | null;
  linked_by_id: UUID | null;
  linked_at: string;
  removed_at: string | null;
}

export interface CaseNote {
  id: UUID;
  dataset_id: UUID;
  case_id: UUID;
  author_id: UUID | null;
  author: Investigator | null;
  content: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  revision_count: number;
}

export interface CaseNoteRevision {
  id: UUID;
  note_id: UUID;
  revision_number: number;
  content: string;
  edited_by_id: UUID | null;
  edited_by: Investigator | null;
  created_at: string;
}

export interface TimelineEvent {
  id: UUID;
  event_type: string;
  actor_id: UUID | null;
  actor_name: string | null;
  actor_role: Role | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

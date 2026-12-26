export interface KpiCard {
  id: string;
  label: string;
  value: number;
  format: 'currency' | 'percent' | 'number';
  growth_pct: number;
  sparkline: number[];
  aggregation: 'sum' | 'mean';
}

export interface CorrelationPair {
  col_a: string;
  col_b: string;
  correlation: number;
  strength: string;
}

export interface ColumnProfile {
  name: string;
  dtype: string;
  kind: 'numeric' | 'datetime' | 'categorical';
  missing: number;
  missing_pct: number;
  unique: number;
  min?: number | string | null;
  max?: number | string | null;
  mean?: number | null;
  std?: number | null;
  top_values?: string[];
  histogram_bins?: number[];
}

export interface EdaResponse {
  dataset_id?: string;
  dataset_name: string;
  row_count: number;
  column_count: number;
  missing_values: number;
  missing_pct: number;
  date_column: string | null;
  numeric_columns: string[];
  kpis: KpiCard[];
  top_correlations: CorrelationPair[];
  profiles: ColumnProfile[];
  suggested_prompts?: string[];
  sample_rows?: Record<string, unknown>[];
  cleaned_rows_dropped?: number;
  health_warnings?: string[];
  data_health?: {
    duplicate_rows: number;
    columns_with_missing: { name: string; missing: number; missing_pct: number }[];
    small_sample_warning: boolean;
    cleaned_rows_dropped?: number;
  };
}

export interface ExecutiveInsight {
  observation: string;
  root_cause_hypothesis: string;
  recommended_action: string;
}

export interface QueryResponse {
  id?: string;
  title?: string;
  note?: string;
  pinned?: boolean;
  question: string;
  sql: string;
  attempts: number;
  correction_log: string[];
  provider_used: string;
  mode: string;
  verified?: boolean;
  llm_latency_ms?: number;
  chart: {
    type: 'line' | 'bar' | 'scatter' | 'heatmap';
    x_col?: string;
    y_col?: string;
    z_col?: string;
    label_col?: string;
  };
  data: {
    sql: string;
    columns: string[];
    rows: Record<string, unknown>[];
    row_count: number;
    truncated: boolean;
    execution_ms: number;
  };
  insight: ExecutiveInsight;
}

export interface AnomalyPoint {
  date: string;
  value: number;
  expected: number;
  z_score: number;
  is_anomaly: boolean;
  is_zscore: boolean;
  is_iforest: boolean;
  direction: 'spike' | 'drop';
}

export interface AnomalyEvent {
  id: string;
  date: string;
  metric: string;
  value: number;
  expected_value: number;
  z_score: number;
  deviation_pct: number;
  direction: 'spike' | 'drop';
  severity: 'critical' | 'high' | 'moderate';
  detection_method: string;
}

export interface AnomalyResponse {
  metric: string;
  date_column: string | null;
  no_date_column?: boolean;
  message?: string;
  z_threshold: number;
  series: AnomalyPoint[];
  anomalies: AnomalyEvent[];
  summary: {
    total_points: number;
    anomaly_count: number;
    global_mean?: number;
    global_std?: number;
  };
}

export interface RootCauseResponse {
  date: string;
  metric: string;
  observation: string;
  root_cause_hypothesis: string;
  recommended_action: string;
  breakdown: {
    dimension: string;
    segment: string;
    day_value: number;
    baseline_value: number;
    change_pct: number;
  }[];
}

export interface AISettings {
  mode: 'cloud' | 'byok' | 'ollama';
  provider: 'auto' | 'gemini' | 'openai' | 'ollama';
  customApiKey: string;
  ollamaUrl: string;
  ollamaModel: string;
}

export interface PrivacyPayloadLog {
  timestamp: string | null;
  provider: string;
  mode: string;
  zero_row_exposure: boolean;
  pii_redactions: number;
  payload: unknown;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  formula: string;
  sql_expression: string;
  description: string;
  active: boolean;
  required_columns?: string[];
  missing_columns?: string[];
  compatible?: boolean;
}

export interface DatasetSummary {
  id: string;
  name: string;
  filename: string;
  row_count: number;
  column_count: number;
  created_at: string;
  is_sample: boolean;
  cell_count: number;
  pinned_count?: number;
  pinned_titles?: { id: string; title: string }[];
}

export interface DatasetsListResponse {
  active_dataset_id: string;
  datasets: DatasetSummary[];
}

export interface ConversationTurn {
  question: string;
  sql: string;
}

export interface PowerBiBundle {
  dataset_name: string;
  row_count: number;
  push_script: string;
  dax_measures: {
    term: string;
    source_formula: string;
    dax: string;
  }[];
  kpis: KpiCard[];
  anomalies: AnomalyEvent[];
  anomaly_metric: string;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
}

export interface AuthWorkspace {
  id: string;
  name: string;
  plan_tier: string;
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  is_demo: boolean;
  user: AuthUser;
  workspace: AuthWorkspace;
}

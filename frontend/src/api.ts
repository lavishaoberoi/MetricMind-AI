import type {
  AISettings,
  AnomalyResponse,
  ConversationTurn,
  DatasetsListResponse,
  EdaResponse,
  GlossaryTerm,
  PowerBiBundle,
  PrivacyPayloadLog,
  QueryResponse,
  RootCauseResponse,
} from './types';

export async function fetchEda(): Promise<EdaResponse> {
  const res = await fetch('/api/eda');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function uploadDataset(file: File): Promise<EdaResponse> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/upload', { method: 'POST', body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Upload failed' }));
    throw new Error(err.detail || 'Upload failed');
  }
  return res.json();
}

export async function resetSampleDataset(): Promise<EdaResponse> {
  const res = await fetch('/api/reset-sample', { method: 'POST' });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function runNlQuery(
  question: string,
  settings: AISettings,
  conversationHistory: ConversationTurn[] = []
): Promise<QueryResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.mode === 'byok' && settings.customApiKey.trim()) {
    headers['X-Custom-API-Key'] = settings.customApiKey.trim();
    headers['X-Custom-Provider'] = settings.provider === 'openai' ? 'openai' : 'gemini';
  }

  const res = await fetch('/api/query', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      question,
      ai_mode: settings.mode,
      ai_provider: settings.provider,
      ollama_url: settings.ollamaUrl,
      ollama_model: settings.ollamaModel,
      conversation_history: conversationHistory.slice(-3),
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Query failed' }));
    const msg =
      typeof err.detail === 'object' ? err.detail.message : err.detail || 'Query failed';
    throw new Error(msg);
  }
  return res.json();
}

export async function fetchAnomalies(
  metric: string,
  zThreshold = 2.5
): Promise<AnomalyResponse> {
  const res = await fetch(
    `/api/anomalies?metric=${encodeURIComponent(metric)}&z_threshold=${zThreshold}`
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function investigateAnomaly(
  metric: string,
  date: string
): Promise<RootCauseResponse> {
  const res = await fetch('/api/anomalies/investigate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ metric, date }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchLastPrivacyPayload(): Promise<PrivacyPayloadLog> {
  const res = await fetch('/api/privacy/last-payload');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchGlossary(): Promise<GlossaryTerm[]> {
  const res = await fetch('/api/glossary');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function createGlossaryTerm(payload: {
  term: string;
  formula: string;
  description?: string;
  sql_expression?: string;
}): Promise<GlossaryTerm> {
  const res = await fetch('/api/glossary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function toggleGlossaryTerm(id: string): Promise<GlossaryTerm> {
  const res = await fetch(`/api/glossary/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function deleteGlossaryTerm(id: string): Promise<void> {
  const res = await fetch(`/api/glossary/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await res.text());
}

export async function verifyAndSaveMetric(item: QueryResponse): Promise<void> {
  const res = await fetch('/api/verified-queries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: item.question,
      sql: item.sql,
      chart: item.chart,
      insight: item.insight,
    }),
  });
  if (!res.ok) throw new Error(await res.text());
}

export async function fetchPowerBiBundle(): Promise<PowerBiBundle> {
  const res = await fetch('/api/powerbi/bundle');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchDatasets(): Promise<DatasetsListResponse> {
  const res = await fetch('/api/datasets');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function activateDataset(datasetId: string): Promise<{
  dataset_id: string;
  eda: EdaResponse;
  cells: QueryResponse[];
}> {
  const res = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}/activate`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function renameDataset(datasetId: string, name: string): Promise<void> {
  const res = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(await res.text());
}

export async function deleteDataset(datasetId: string): Promise<void> {
  const res = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await res.text());
}

export async function fetchNotebookCells(datasetId: string): Promise<QueryResponse[]> {
  const res = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}/notebook`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function updateNotebookCell(
  datasetId: string,
  cellId: string,
  updates: { title?: string; note?: string; pinned?: boolean; verified?: boolean }
): Promise<QueryResponse> {
  const res = await fetch(
    `/api/datasets/${encodeURIComponent(datasetId)}/notebook/cells/${encodeURIComponent(cellId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function deleteNotebookCellApi(
  datasetId: string,
  cellId: string
): Promise<void> {
  const res = await fetch(
    `/api/datasets/${encodeURIComponent(datasetId)}/notebook/cells/${encodeURIComponent(cellId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) throw new Error(await res.text());
}

export async function reorderNotebookCellsApi(
  datasetId: string,
  cellIds: string[]
): Promise<void> {
  const res = await fetch(
    `/api/datasets/${encodeURIComponent(datasetId)}/notebook/reorder`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cell_ids: cellIds }),
    }
  );
  if (!res.ok) throw new Error(await res.text());
}

export async function restoreNotebookCellApi(
  datasetId: string,
  cell: QueryResponse,
  index: number
): Promise<QueryResponse> {
  const res = await fetch(
    `/api/datasets/${encodeURIComponent(datasetId)}/notebook/cells/restore`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cell, index }),
    }
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

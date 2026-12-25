import type {
  AISettings,
  AnomalyResponse,
  EdaResponse,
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
  settings: AISettings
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

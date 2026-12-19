import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY || '';

/** Shared standard Interactions API & Embeddings client */
export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

/** Dedicated v1beta client (300s timeout) for Omni Flash video & Lyria music */
export const mediaBetaAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

/** Dedicated v1beta client for TTS & Audio Transcription */
export const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

/** Dedicated v1beta client for Live API WebSocket sessions */
export const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export interface NormalizedApiError {
  status: number;
  error: string;
  code: string;
  requiresPaidKey: boolean;
  model?: string;
  hint?: string;
}

export function normalizeGeminiError(err: unknown, model?: string): NormalizedApiError {
  const raw = err as { status?: number; message?: string; code?: string } | undefined;
  const message = raw?.message || (typeof err === 'string' ? err : 'Unexpected Gemini API error.');
  const status = typeof raw?.status === 'number' ? raw.status : 500;
  const upper = message.toUpperCase();

  if (!hasApiKey() || upper.includes('API_KEY_INVALID') || upper.includes('API KEY NOT VALID')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      requiresPaidKey: false,
      model,
      error: 'Gemini API key is missing or invalid.',
      hint: 'Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (
    status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA') ||
    upper.includes('BILLING')
  ) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      requiresPaidKey: true,
      model,
      error: model
        ? `Quota or paid-tier billing required for ${model}.`
        : 'API quota exhausted or paid-tier billing required.',
      hint: 'Enable a billing-backed Gemini API key in Settings > Secrets to use paid models and higher quotas.',
    };
  }

  if (status === 403 || upper.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      requiresPaidKey: true,
      model,
      error: model
        ? `Access denied for ${model}. This model may require a paid billing-enabled API key.`
        : 'Permission denied by Gemini API.',
      hint: 'Verify your API key and billing access in Settings > Secrets.',
    };
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      requiresPaidKey: false,
      model,
      error: model
        ? `Model ${model} was not found or is unavailable for this API key.`
        : 'Requested Gemini model was not found.',
      hint: 'Some preview/media models require paid access or regional availability.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: raw?.code || 'UPSTREAM_ERROR',
    requiresPaidKey: false,
    model,
    error: message.slice(0, 420),
  };
}

export function extractFullInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  if (interaction.steps && interaction.steps.length > 0) {
    let combined = '';
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block.type === 'text' && block.text) {
            combined += block.text;
          }
        }
      }
    }
    if (combined.trim()) return combined;
  }
  return interaction.output_text || '';
}

export function extractThoughtSummaries(interaction: {
  steps?: Array<{
    type?: string;
    summary?: Array<{ type?: string; text?: string }>;
  }>;
}): string[] {
  const out: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'thought' && Array.isArray(step.summary)) {
      const txt = step.summary
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join(' ')
        .trim();
      if (txt) out.push(txt);
    }
  }
  return out;
}

export function extractCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ title?: string; url: string }> {
  const seen = new Set<string>();
  const citations: Array<{ title?: string; url: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              citations.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return citations;
}

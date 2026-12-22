import type { AppConfig } from '../../../config/env.js';
import { logger } from '../../../config/logger.js';
import { metrics } from '../../../config/metrics.js';

export interface LlmGenerateOptions {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  task?: 'commentary' | 'ask' | 'moderation' | 'summary' | 'generic';
}

export interface LlmResult {
  text: string;
  provider: 'gemini' | 'groq' | 'openrouter';
}

export interface ProviderHealth {
  name: 'gemini' | 'groq' | 'openrouter';
  coolingDown: boolean;
  cooldownUntil: string | null;
  lastError: string | null;
}

class RateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number,
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

interface ProviderImpl {
  name: 'gemini' | 'groq' | 'openrouter';
  generate(opts: LlmGenerateOptions): Promise<string>;
}

const DEFAULT_COOLDOWN_MS = 30_000;
const MAX_COOLDOWN_MS = 5 * 60_000;

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return DEFAULT_COOLDOWN_MS;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(MAX_COOLDOWN_MS, Math.max(1000, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    return Math.min(MAX_COOLDOWN_MS, Math.max(1000, dateMs - Date.now()));
  }
  return DEFAULT_COOLDOWN_MS;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function createGeminiProvider(apiKey: string, model: string, defaultTimeout: number): ProviderImpl {
  return {
    name: 'gemini',
    async generate(opts) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: opts.systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: opts.userPrompt }] }],
            generationConfig: {
              temperature: opts.temperature ?? 0.3,
              maxOutputTokens: opts.maxTokens ?? 220,
            },
          }),
        },
        opts.timeoutMs ?? defaultTimeout,
      );
      if (res.status === 429) {
        throw new RateLimitError('Gemini HTTP 429', parseRetryAfterMs(res.headers.get('retry-after')));
      }
      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();
      if (!text) throw new Error('Gemini returned empty response');
      return text;
    },
  };
}

function createOpenAiCompatProvider(
  name: 'groq' | 'openrouter',
  endpoint: string,
  apiKey: string,
  model: string,
  defaultTimeout: number,
): ProviderImpl {
  return {
    name,
    async generate(opts) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
      if (name === 'openrouter') {
        headers['X-Title'] = 'Krikbuzz Live';
      }
      const payload: Record<string, unknown> = {
        model,
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
        temperature: opts.temperature ?? 0.3,
        max_tokens: opts.maxTokens ?? 220,
      };
      if (name === 'groq' && model.includes('gpt-oss')) {
        payload.reasoning_effort = 'low';
        payload.max_tokens = Math.max(opts.maxTokens ?? 220, 320);
      }
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        },
        opts.timeoutMs ?? defaultTimeout,
      );
      if (res.status === 429) {
        throw new RateLimitError(`${name} HTTP 429`, parseRetryAfterMs(res.headers.get('retry-after')));
      }
      if (!res.ok) {
        throw new Error(`${name} HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error(`${name} returned empty response`);
      return text;
    },
  };
}

/**
 * Multi-provider LLM abstraction selected via AI_PROVIDER env var.
 * Supports Gemini, Groq, and OpenRouter with automatic failover and HTTP 429 cooldown gating.
 */
export class LlmService {
  readonly configuredLabel: string;
  private providers: ProviderImpl[] = [];
  private cooldownUntil = new Map<string, number>();
  private lastErrors = new Map<string, string>();

  constructor(config: AppConfig) {
    if (config.aiProvider === 'none') {
      this.configuredLabel = 'none';
      return;
    }

    const available: Record<'gemini' | 'groq' | 'openrouter', ProviderImpl | null> = {
      gemini: config.geminiApiKey
        ? createGeminiProvider(config.geminiApiKey, config.geminiModel, config.aiTimeoutMs)
        : null,
      groq: config.groqApiKey
        ? createOpenAiCompatProvider(
            'groq',
            'https://api.groq.com/openai/v1/chat/completions',
            config.groqApiKey,
            config.groqModel,
            config.aiTimeoutMs,
          )
        : null,
      openrouter: config.openrouterApiKey
        ? createOpenAiCompatProvider(
            'openrouter',
            'https://openrouter.ai/api/v1/chat/completions',
            config.openrouterApiKey,
            config.openrouterModel,
            config.aiTimeoutMs,
          )
        : null,
    };

    if (config.aiProvider === 'auto') {
      for (const p of [available.gemini, available.groq, available.openrouter]) {
        if (p) this.providers.push(p);
      }
    } else if (available[config.aiProvider]) {
      this.providers.push(available[config.aiProvider]!);
    }

    this.configuredLabel =
      this.providers.length > 0
        ? this.providers.map((p) => p.name).join('+')
        : `unconfigured (${config.aiProvider})`;
  }

  hasLiveProvider(): boolean {
    return this.providers.length > 0;
  }

  getProviderHealth(): ProviderHealth[] {
    const now = Date.now();
    return this.providers.map((p) => {
      const until = this.cooldownUntil.get(p.name) ?? 0;
      return {
        name: p.name,
        coolingDown: until > now,
        cooldownUntil: until > now ? new Date(until).toISOString() : null,
        lastError: this.lastErrors.get(p.name) ?? null,
      };
    });
  }

  async generate(opts: LlmGenerateOptions): Promise<LlmResult | null> {
    if (this.providers.length === 0) return null;
    const task = opts.task ?? 'generic';
    const now = Date.now();

    for (const provider of this.providers) {
      const until = this.cooldownUntil.get(provider.name) ?? 0;
      if (until > now) {
        metrics.aiRequestsTotal.inc({ task, provider: provider.name, outcome: 'cooldown_skip' });
        continue;
      }

      try {
        const text = await provider.generate(opts);
        this.cooldownUntil.delete(provider.name);
        this.lastErrors.delete(provider.name);
        metrics.aiRequestsTotal.inc({ task, provider: provider.name, outcome: 'success' });
        return { text, provider: provider.name };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.lastErrors.set(provider.name, message);

        if (err instanceof RateLimitError) {
          this.cooldownUntil.set(provider.name, Date.now() + err.retryAfterMs);
          metrics.aiRequestsTotal.inc({ task, provider: provider.name, outcome: 'rate_limited' });
          logger.warn('AI provider rate-limited; entering cooldown window', {
            scope: 'ai',
            provider: provider.name,
            cooldownMs: err.retryAfterMs,
          });
        } else {
          metrics.aiRequestsTotal.inc({ task, provider: provider.name, outcome: 'error' });
          logger.warn('AI provider request failed; trying next if available', {
            scope: 'ai',
            provider: provider.name,
            reason: message,
          });
        }
      }
    }
    return null;
  }
}

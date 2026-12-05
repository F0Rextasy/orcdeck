import { PROVIDER_PRESETS } from './config-cmd.mjs';
import { collectSecretValues, loadEnv, redactSecrets } from './env.mjs';

function deriveModelsUrl(provider, baseUrl, envValues) {
  if (baseUrl) {
    const clean = baseUrl.replace(/\/+$/, '');
    if (clean.endsWith('/models') || clean.endsWith('/api/tags')) return clean;
    if (clean.endsWith('/chat/completions')) return clean.replace(/\/chat\/completions$/, '/models');
    if (clean.endsWith('/v1')) return `${clean}/models`;
    return `${clean}/v1/models`;
  }

  if (provider === '9router') {
    if (envValues.N9ROUTER_BASE_URL) {
      return deriveModelsUrl('9router', envValues.N9ROUTER_BASE_URL, envValues);
    }
    return PROVIDER_PRESETS['9router'].modelsUrl;
  }

  if (provider === 'ollama') {
    const host = (envValues.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    return `${host}/api/tags`;
  }

  const preset = PROVIDER_PRESETS[provider];
  if (preset?.modelsUrl) return preset.modelsUrl;
  return null;
}

function classifyFamily(id) {
  const s = String(id).toLowerCase();
  if (/claude|anthropic|opus|sonnet|haiku|fable/.test(s)) return 'claude';
  if (/gpt|openai|o3|o4|codex/.test(s)) return 'openai';
  if (/gemini|google/.test(s)) return 'gemini';
  if (/deepseek/.test(s)) return 'deepseek';
  if (/qwen/.test(s)) return 'qwen';
  if (/llama|meta/.test(s)) return 'llama';
  return 'other';
}

/**
 * Deterministically recommend role assignments from real returned model IDs.
 * Never invents model IDs that are not present in `modelIds`.
 */
export function recommendModels(modelIds = []) {
  const ids = [...new Set(modelIds.filter(Boolean))];
  if (ids.length === 0) {
    return { architect: null, review: [], fast: null };
  }

  const architectScore = (id) => {
    const s = id.toLowerCase();
    if (/opus|fable|astra|carbon|v4-pro|reasoner|r1/.test(s)) return 100;
    if (/sonnet|sol|pro|max/.test(s)) return 70;
    if (/codex|coder|qwen3/.test(s)) return 55;
    return 20;
  };

  const fastScore = (id) => {
    const s = id.toLowerCase();
    if (/flash-lite|flash|hydrogen|luna|haiku|mini|smol/.test(s)) return 100;
    if (/sonnet|sol|neon|chat/.test(s)) return 60;
    return 20;
  };

  const byArch = [...ids].sort((a, b) => architectScore(b) - architectScore(a));
  const byFast = [...ids].sort((a, b) => fastScore(b) - fastScore(a));

  const architect = byArch[0];
  const fast = byFast[0];

  // Pick up to 3 models from distinct model families for cross-family code review.
  const review = [];
  const seenFamilies = new Set();
  for (const id of byArch) {
    const fam = classifyFamily(id);
    if (!seenFamilies.has(fam) || seenFamilies.size >= 3) {
      review.push(id);
      seenFamilies.add(fam);
    }
    if (review.length >= 3) break;
  }
  for (const id of byArch) {
    if (review.length >= Math.min(3, ids.length)) break;
    if (!review.includes(id)) review.push(id);
  }

  return { architect, review, fast };
}

/**
 * Fetch live models from an OpenAI-compatible router (9router, openrouter, deepseek, openai,
 * custom --base-url) or Ollama (/api/tags). Never exposes secret keys in output or errors.
 */
export async function fetchProviderModels(options = {}) {
  const cwd = options.cwd || process.cwd();
  const provider = String(options.provider || '9router').trim().toLowerCase();
  const timeoutSec = options.timeoutSec || 10;
  const { values: envValues } = loadEnv(cwd, options.baseEnv || process.env, {
    globalEnvPath: options.globalEnvPath,
  });
  const secretValues = collectSecretValues(envValues);

  const url = deriveModelsUrl(provider, options.baseUrl, envValues);
  if (!url) {
    return {
      provider,
      url: null,
      ok: false,
      count: 0,
      models: [],
      recommended: { architect: null, review: [], fast: null },
      error: `Provider "${provider}" does not expose a standard /v1/models endpoint. Pass --base-url <url>.`,
    };
  }

  const preset = PROVIDER_PRESETS[provider];
  const apiKey = options.apiKey || (preset?.envKey ? envValues[preset.envKey] : null);
  const headers = { accept: 'application/json' };
  if (apiKey && provider !== 'ollama') {
    headers.authorization = `Bearer ${apiKey}`;
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });

    const text = await res.text();
    if (!res.ok) {
      return {
        provider,
        url: redactSecrets(url, secretValues),
        ok: false,
        status: res.status,
        count: 0,
        models: [],
        recommended: { architect: null, review: [], fast: null },
        error: redactSecrets(`HTTP ${res.status}: ${text.slice(0, 300)}`, secretValues),
      };
    }

    const parsed = JSON.parse(text);
    let models = [];
    if (Array.isArray(parsed?.data)) {
      models = parsed.data
        .filter((m) => m && typeof m.id === 'string')
        .map((m) => ({ id: m.id, ownedBy: m.owned_by || null }));
    } else if (Array.isArray(parsed?.models)) {
      models = parsed.models
        .filter((m) => m && typeof (m.name || m.id) === 'string')
        .map((m) => ({ id: m.name || m.id, ownedBy: m.details?.family || null }));
    } else if (Array.isArray(parsed)) {
      models = parsed
        .filter((m) => typeof m === 'string' || (m && typeof m.id === 'string'))
        .map((m) => (typeof m === 'string' ? { id: m, ownedBy: null } : { id: m.id, ownedBy: m.owned_by || null }));
    }

    const recommended = recommendModels(models.map((m) => m.id));
    return {
      provider,
      url: redactSecrets(url, secretValues),
      ok: true,
      count: models.length,
      models,
      recommended,
    };
  } catch (err) {
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return {
      provider,
      url: redactSecrets(url, secretValues),
      ok: false,
      count: 0,
      models: [],
      recommended: { architect: null, review: [], fast: null },
      error: redactSecrets(timedOut ? `Timed out after ${timeoutSec}s` : String(err?.message || err), secretValues),
    };
  }
}

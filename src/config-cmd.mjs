import fs from 'node:fs';
import path from 'node:path';
import { getConfigPaths, loadConfig } from './config.mjs';
import { API_PROVIDERS } from './detect.mjs';
import { extractKeyFromFile, loadEnv, upsertEnvFile } from './env.mjs';

export const VALID_MODES = ['review', 'debate', 'plan', 'implement', 'fix'];

export const PROVIDER_PRESETS = {
  openrouter: {
    type: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    modelsUrl: 'https://openrouter.ai/api/v1/models',
    envKey: 'OPENROUTER_API_KEY',
    defaultModel: 'anthropic/claude-sonnet-5-5',
  },
  '9router': {
    type: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:20128/v1/chat/completions',
    modelsUrl: 'http://127.0.0.1:20128/v1/models',
    envKey: 'N9ROUTER_API_KEY',
    defaultModel: 'claude-sonnet-5-5',
  },
  deepseek: {
    type: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    modelsUrl: 'https://api.deepseek.com/models',
    envKey: 'DEEPSEEK_API_KEY',
    defaultModel: 'deepseek-v4-pro',
  },
  openai: {
    type: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    modelsUrl: 'https://api.openai.com/v1/models',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'gpt-6.2-sol',
  },
  anthropic: {
    type: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    envKey: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-sonnet-5-5',
  },
  'gemini-api': {
    type: 'gemini-api',
    envKey: 'GEMINI_API_KEY',
    defaultModel: 'gemini-3.5-flash-lite',
  },
  ollama: {
    type: 'ollama',
    baseUrl: 'http://127.0.0.1:11434/api/chat',
    modelsUrl: 'http://127.0.0.1:11434/api/tags',
    envKey: 'OLLAMA_HOST',
    defaultModel: 'qwen3:32b',
  },
};

export function resolveEnvKeyName(input) {
  const raw = String(input || '').trim();
  if (!raw) {
    const err = new Error('Missing provider or environment key name.');
    err.exitCode = 2;
    throw err;
  }

  const lower = raw.toLowerCase();
  if (lower === 'gemini') return 'GEMINI_API_KEY';
  if (lower === 'n9router') return 'N9ROUTER_API_KEY';
  if (PROVIDER_PRESETS[lower]) return PROVIDER_PRESETS[lower].envKey;

  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(raw)) return raw;

  const err = new Error(
    `Unknown provider or invalid env key "${raw}". Use openrouter, deepseek, openai, anthropic, gemini-api, ollama, or an UPPER_CASE_ENV_KEY.`
  );
  err.exitCode = 2;
  throw err;
}

function requireScope(scope) {
  if (scope !== 'global' && scope !== 'project') {
    const err = new Error('Specify --global (all projects) or --project (this project only).');
    err.exitCode = 2;
    throw err;
  }
  return scope;
}

function readScopeConfig(configPath) {
  if (!fs.existsSync(configPath)) return {};
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function writeScopeConfig(configPath, data) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function checkDotEnvGitignored(cwd) {
  const gitDir = path.join(cwd, '.git');
  if (!fs.existsSync(gitDir)) return false;
  const gitignorePath = path.join(cwd, '.gitignore');
  if (!fs.existsSync(gitignorePath)) return true;
  const content = fs.readFileSync(gitignorePath, 'utf8');
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  const ignored = lines.some((l) => l === '.env' || l === '/.env' || l === '.env*' || l === '*.env');
  return !ignored;
}

/**
 * Show active merged configuration and masked API key availability (never raw values).
 */
export function showConfig(options = {}) {
  const cwd = options.cwd || process.cwd();
  const paths = getConfigPaths(cwd, options);
  const { values: envValues, sources: envSources } = loadEnv(cwd, options.baseEnv || process.env, {
    globalEnvPath: paths.globalEnvPath,
  });
  const { config, loadedFrom } = loadConfig(cwd, envValues, {
    globalConfigPath: paths.globalConfigPath,
  });

  const keys = {};
  const allEnvKeys = new Set([
    ...API_PROVIDERS.map((p) => p.envKey),
    'OLLAMA_HOST',
    ...Object.values(config.customWorkers || {})
      .map((w) => w?.envKey)
      .filter(Boolean),
  ]);

  for (const keyName of allEnvKeys) {
    const configured = Boolean(envValues[keyName]);
    keys[keyName] = {
      configured,
      source: configured ? envSources[keyName] : null,
    };
  }

  return {
    paths,
    loadedFrom,
    config,
    keys,
  };
}

/**
 * Store an API key into global (~/.config/orcdeck/.env) or project (./.env).
 * Supports direct value or extracting from a local file without echoing secrets.
 */
export function setKey(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const paths = getConfigPaths(cwd, options);
  const envKey = resolveEnvKeyName(options.target);

  let secretValue = typeof options.value === 'string' ? options.value.trim() : '';
  if (!secretValue && options.fromFile) {
    const sourceKey = options.sourceKey ? resolveEnvKeyName(options.sourceKey) : envKey;
    const extracted = extractKeyFromFile(options.fromFile, sourceKey);
    if (!extracted) {
      const err = new Error(`Key "${sourceKey}" was not found in ${options.fromFile}.`);
      err.exitCode = 2;
      throw err;
    }
    secretValue = extracted;
  }

  if (!secretValue) {
    const err = new Error(
      `No value provided for ${envKey}. Pass --value <key>, --from-file <path>, or --from-stdin.`
    );
    err.exitCode = 2;
    throw err;
  }

  const targetPath = scope === 'global' ? paths.globalEnvPath : paths.projectEnvPath;
  const result = upsertEnvFile(targetPath, envKey, secretValue);
  const gitignoreWarning = scope === 'project' ? checkDotEnvGitignored(cwd) : false;

  return {
    scope,
    key: result.key,
    filePath: result.filePath,
    updated: true,
    gitignoreWarning,
  };
}

/**
 * Set or clear default model for a built-in CLI, API provider, or custom worker alias.
 * Pass empty string or "default" to reset back to the worker's built-in default.
 */
export function setModel(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const worker = String(options.worker || '').trim();
  const rawModel = options.model === undefined || options.model === null ? '' : String(options.model).trim();
  if (!worker) {
    const err = new Error('set-model requires <worker>.');
    err.exitCode = 2;
    throw err;
  }

  const clear = !rawModel || rawModel.toLowerCase() === 'default';
  const paths = getConfigPaths(cwd, options);
  const configPath = scope === 'global' ? paths.globalConfigPath : paths.projectConfigPath;
  const data = readScopeConfig(configPath);

  if (data.customWorkers && data.customWorkers[worker]) {
    if (clear) delete data.customWorkers[worker].model;
    else data.customWorkers[worker].model = rawModel;
  } else {
    data.models = { ...(data.models || {}) };
    if (clear) delete data.models[worker];
    else data.models[worker] = rawModel;
  }

  writeScopeConfig(configPath, data);
  return { scope, configPath, worker, model: clear ? null : rawModel, cleared: clear };
}

/**
 * Set ordered worker list for a routing mode (review, debate, plan, implement).
 */
export function setRoute(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const mode = String(options.mode || '').trim().toLowerCase();
  const workers = (options.workers || []).map((w) => String(w).trim()).filter(Boolean);

  if (!VALID_MODES.includes(mode)) {
    const err = new Error(`Invalid route mode "${mode}". Use one of: ${VALID_MODES.join(', ')}.`);
    err.exitCode = 2;
    throw err;
  }
  if (workers.length === 0) {
    const err = new Error('set-route requires at least one worker (comma-separated).');
    err.exitCode = 2;
    throw err;
  }

  const paths = getConfigPaths(cwd, options);
  const configPath = scope === 'global' ? paths.globalConfigPath : paths.projectConfigPath;
  const data = readScopeConfig(configPath);
  data.routes = { ...(data.routes || {}), [mode]: workers };

  writeScopeConfig(configPath, data);
  return { scope, configPath, mode, workers };
}

/**
 * Add a named custom worker alias (e.g. or-claude, r-gpt, or a custom CLI like aider/goose)
 * backed by any supported API/router provider or external CLI binary.
 */
export function addWorker(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const alias = String(options.alias || '').trim();
  const provider = String(options.provider || options.type || '').trim().toLowerCase();

  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(alias)) {
    const err = new Error(`Invalid worker alias "${alias}". Use letters, numbers, "-" or "_".`);
    err.exitCode = 2;
    throw err;
  }

  let spec;
  if (provider === 'cli') {
    const command = String(options.command || '').trim();
    if (!command) {
      const err = new Error('Custom CLI worker requires a non-empty command (e.g. aider, goose, cline).');
      err.exitCode = 2;
      throw err;
    }
    let args;
    if (Array.isArray(options.args)) {
      args = options.args.map((a) => String(a).trim()).filter(Boolean);
    } else if (typeof options.args === 'string' && options.args.trim()) {
      args = options.args.trim().split(/\s+/).filter(Boolean);
    } else {
      args = ['{prompt}'];
    }
    if (args.length === 0) args = ['{prompt}'];
    const model = String(options.model || '').trim();
    spec = {
      type: 'cli',
      command,
      args,
      ...(model ? { model } : {}),
      stdin: Boolean(options.stdin),
    };
  } else {
    const preset = PROVIDER_PRESETS[provider];
    if (!preset) {
      const err = new Error(
        `Unsupported provider "${provider}". Use one of: cli, ${Object.keys(PROVIDER_PRESETS).join(', ')}.`
      );
      err.exitCode = 2;
      throw err;
    }

    const model = String(options.model || preset.defaultModel).trim();
    spec = {
      type: preset.type,
      provider,
      model,
      envKey: options.envKey ? resolveEnvKeyName(options.envKey) : preset.envKey,
    };
    if (options.baseUrl || preset.baseUrl) {
      spec.baseUrl = options.baseUrl || preset.baseUrl;
    }
  }

  const paths = getConfigPaths(cwd, options);
  const configPath = scope === 'global' ? paths.globalConfigPath : paths.projectConfigPath;
  const data = readScopeConfig(configPath);
  data.customWorkers = { ...(data.customWorkers || {}), [alias]: spec };

  writeScopeConfig(configPath, data);
  return { scope, configPath, alias, worker: spec };
}

/**
 * Remove a custom worker alias from global or project config.
 */
export function removeWorker(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const alias = String(options.alias || '').trim();
  if (!alias) {
    const err = new Error('remove-worker requires <alias>.');
    err.exitCode = 2;
    throw err;
  }

  const paths = getConfigPaths(cwd, options);
  const configPath = scope === 'global' ? paths.globalConfigPath : paths.projectConfigPath;
  const data = readScopeConfig(configPath);
  const existed = Boolean(data.customWorkers && data.customWorkers[alias]);
  if (existed) {
    delete data.customWorkers[alias];
    writeScopeConfig(configPath, data);
  }
  return { scope, configPath, alias, removed: existed };
}

/**
 * Disable or re-enable one or more workers in global or project config.
 */
export function setDisabled(options = {}) {
  const scope = requireScope(options.scope);
  const cwd = options.cwd || process.cwd();
  const workers = (options.workers || []).map((w) => String(w).trim()).filter(Boolean);
  if (workers.length === 0) {
    const err = new Error('Specify at least one worker name (comma-separated).');
    err.exitCode = 2;
    throw err;
  }

  const paths = getConfigPaths(cwd, options);
  const configPath = scope === 'global' ? paths.globalConfigPath : paths.projectConfigPath;
  const data = readScopeConfig(configPath);
  const current = new Set(Array.isArray(data.disabledWorkers) ? data.disabledWorkers : []);

  for (const w of workers) {
    if (options.disable) current.add(w);
    else current.delete(w);
  }

  data.disabledWorkers = [...current];
  writeScopeConfig(configPath, data);
  return {
    scope,
    configPath,
    disabledWorkers: data.disabledWorkers,
  };
}

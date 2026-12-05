import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getGlobalEnvPath } from './env.mjs';

export const DEFAULT_CONFIG = {
  timeoutSec: 90,
  maxBytes: 16384,
  confirmDeploy: true,
  disabledWorkers: [],
  models: {
    deepseek: 'deepseek-v4-pro',
    openrouter: 'anthropic/claude-sonnet-5-5',
    '9router': 'claude-sonnet-5-5',
    openai: 'gpt-6.2-sol',
    anthropic: 'claude-sonnet-5-5',
    'gemini-api': 'gemini-3.5-flash-lite',
    ollama: 'qwen3:32b',
  },
  routes: {
    review: ['codex', 'omp', 'deepseek', 'agy', 'openrouter', '9router', 'claude', 'opencode', 'omo', 'pi', 'hermes', 'gemini'],
    debate: ['claude', 'codex', 'agy', 'omp', 'openrouter', '9router', 'deepseek', 'gemini'],
    plan: ['claude', 'agy', 'omp', 'codex', 'openrouter', '9router', 'deepseek'],
    implement: ['omp', 'opencode', 'omo', 'codex', 'claude', 'agy', 'pi', 'hermes', 'gemini'],
    fix: ['omp', 'codex', 'claude', 'agy', 'opencode', 'deepseek', '9router', 'openrouter'],
  },
  customWorkers: {},
};

export function getConfigPaths(cwd = process.cwd(), options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const globalConfigPath =
    options.globalConfigPath === undefined
      ? path.join(homeDir, '.config', 'orcdeck', 'config.json')
      : options.globalConfigPath;
  const globalEnvPath =
    options.globalEnvPath === undefined ? getGlobalEnvPath(homeDir) : options.globalEnvPath;

  return {
    globalConfigPath,
    globalEnvPath,
    projectConfigPath: path.join(cwd, 'orc.config.json'),
    projectEnvPath: path.join(cwd, '.env'),
  };
}

function readJsonIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function mergeConfig(base, override) {
  if (!override || typeof override !== 'object') return base;
  const disabledWorkers = Array.isArray(override.disabledWorkers)
    ? [...new Set(override.disabledWorkers.map((w) => String(w).trim()).filter(Boolean))]
    : base.disabledWorkers;

  return {
    ...base,
    ...override,
    disabledWorkers,
    models: {
      ...base.models,
      ...(override.models || {}),
    },
    routes: {
      ...base.routes,
      ...(override.routes || {}),
    },
    customWorkers: {
      ...base.customWorkers,
      ...(override.customWorkers || {}),
    },
  };
}

/**
 * Load optional orc.config.json (project root overrides ~/.config/orcdeck/config.json).
 */
export function loadConfig(cwd = process.cwd(), envValues = {}, options = {}) {
  const { globalConfigPath, projectConfigPath } = getConfigPaths(cwd, options);

  let config = mergeConfig(DEFAULT_CONFIG, null);
  const loadedFrom = [];

  for (const filePath of [globalConfigPath, projectConfigPath]) {
    if (!filePath) continue;
    try {
      const parsed = readJsonIfExists(filePath);
      if (parsed) {
        config = mergeConfig(config, parsed);
        loadedFrom.push(filePath);
      }
    } catch (err) {
      throw new Error(`Invalid JSON in ${filePath}: ${err.message}`);
    }
  }

  if (envValues.ORC_OPENROUTER_MODEL) {
    config.models.openrouter = envValues.ORC_OPENROUTER_MODEL;
  }
  if (envValues.ORC_DEEPSEEK_MODEL) {
    config.models.deepseek = envValues.ORC_DEEPSEEK_MODEL;
  }
  if (envValues.ORC_OPENAI_MODEL) {
    config.models.openai = envValues.ORC_OPENAI_MODEL;
  }
  if (envValues.ORC_ANTHROPIC_MODEL) {
    config.models.anthropic = envValues.ORC_ANTHROPIC_MODEL;
  }
  if (envValues.ORC_GEMINI_MODEL) {
    config.models['gemini-api'] = envValues.ORC_GEMINI_MODEL;
  }
  if (envValues.ORC_OLLAMA_MODEL) {
    config.models.ollama = envValues.ORC_OLLAMA_MODEL;
  }

  return { config, loadedFrom };
}

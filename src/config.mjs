import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = {
  timeoutSec: 90,
  maxBytes: 16384,
  confirmDeploy: true,
  models: {
    deepseek: 'deepseek-chat',
    openrouter: 'anthropic/claude-sonnet-4',
    openai: 'gpt-4.1-mini',
    anthropic: 'claude-sonnet-4-20250514',
    'gemini-api': 'gemini-3.5-flash-lite',
    ollama: 'llama3.2',
  },
  routes: {
    review: ['codex', 'deepseek', 'agy', 'openrouter', 'claude', 'gemini', 'opencode'],
    debate: ['claude', 'codex', 'agy', 'openrouter', 'deepseek', 'gemini'],
    plan: ['claude', 'agy', 'codex', 'openrouter', 'deepseek'],
    implement: ['codex', 'claude', 'agy', 'opencode', 'gemini'],
  },
  customWorkers: {},
};

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function mergeConfig(base, override) {
  if (!override || typeof override !== 'object') return base;
  return {
    ...base,
    ...override,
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
export function loadConfig(cwd = process.cwd(), envValues = {}) {
  const globalPath = path.join(os.homedir(), '.config', 'orcdeck', 'config.json');
  const projectPath = path.join(cwd, 'orc.config.json');

  let config = mergeConfig(DEFAULT_CONFIG, null);
  const loadedFrom = [];

  for (const filePath of [globalPath, projectPath]) {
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

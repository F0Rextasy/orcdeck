import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const KNOWN_SECRET_KEYS = [
  'DEEPSEEK_API_KEY',
  'OPENROUTER_API_KEY',
  'N9ROUTER_API_KEY',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
];

export function getGlobalEnvPath(homeDir = os.homedir()) {
  return path.join(homeDir, '.config', 'orcdeck', '.env');
}

/**
 * Parse a .env file body into key-value pairs.
 * Handles comments, optional `export ` prefix, single/double quotes, and CRLF.
 */
export function parseDotEnv(content) {
  const result = {};
  if (!content) return result;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = cleaned.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = cleaned.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = cleaned.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"');
      }
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx !== -1) value = value.slice(0, commentIdx).trim();
    }

    result[key] = value;
  }

  return result;
}

/**
 * Load merged environment variables across 4 layers.
 * Precedence (lowest -> highest):
 *   1. global (~/.config/orcdeck/.env)
 *   2. project .env
 *   3. project .env.local
 *   4. process.env
 */
export function loadEnv(cwd = process.cwd(), baseEnv = process.env, options = {}) {
  const sources = {};
  const values = {};

  const files = [];
  const globalPath =
    options.globalEnvPath === undefined ? getGlobalEnvPath() : options.globalEnvPath;
  if (globalPath) {
    files.push({ filePath: globalPath, label: 'global (.config/orcdeck/.env)' });
  }
  files.push({ filePath: path.join(cwd, '.env'), label: '.env' });
  files.push({ filePath: path.join(cwd, '.env.local'), label: '.env.local' });

  for (const { filePath, label } of files) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = parseDotEnv(fs.readFileSync(filePath, 'utf8'));
      for (const [k, v] of Object.entries(parsed)) {
        if (v !== '') {
          values[k] = v;
          sources[k] = label;
        }
      }
    } catch {
      // Ignore unreadable dotenv files rather than crashing detection.
    }
  }

  for (const [k, v] of Object.entries(baseEnv || {})) {
    if (typeof v === 'string' && v !== '') {
      values[k] = v;
      sources[k] = 'process.env';
    }
  }

  return { values, sources };
}

function formatEnvValue(value) {
  const str = String(value);
  if (/[\s#"'\\]/.test(str)) {
    return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`;
  }
  return str;
}

/**
 * Insert or update a KEY=VALUE entry in a .env file with restrictive permissions.
 * Never returns the raw secret value.
 */
export function upsertEnvFile(filePath, key, value) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
    const err = new Error(`Invalid environment variable name "${key}".`);
    err.exitCode = 2;
    throw err;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    const err = new Error(`Value for "${key}" cannot be empty.`);
    err.exitCode = 2;
    throw err;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });

  const formattedLine = `${key}=${formatEnvValue(value.trim())}`;
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const lines = existing ? existing.split(/\r?\n/) : [];
  const keyRe = new RegExp(`^(?:export\\s+)?${key}\\s*=`);

  let replaced = false;
  const nextLines = lines.map((line) => {
    if (!replaced && keyRe.test(line.trim())) {
      replaced = true;
      return formattedLine;
    }
    return line;
  });

  if (!replaced) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] === '') {
      nextLines.splice(nextLines.length - 1, 0, formattedLine);
    } else {
      nextLines.push(formattedLine);
    }
  }

  const body = nextLines.join('\n').replace(/\n*$/, '\n');
  fs.writeFileSync(filePath, body, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort on Windows.
  }

  return { filePath, key, updated: true };
}

/**
 * Extract the last non-empty value of `key` from an env/secrets file in memory.
 */
export function extractKeyFromFile(sourcePath, key) {
  if (!fs.existsSync(sourcePath)) {
    const err = new Error(`Source file not found: ${sourcePath}`);
    err.exitCode = 2;
    throw err;
  }
  const parsed = parseDotEnv(fs.readFileSync(sourcePath, 'utf8'));
  const val = parsed[key];
  return typeof val === 'string' && val.trim() !== '' ? val.trim() : null;
}

/**
 * Collect secret values from loaded env for redaction.
 */
export function collectSecretValues(envValues, extraKeys = []) {
  const keys = new Set([...KNOWN_SECRET_KEYS, ...extraKeys]);
  const secrets = [];

  for (const [k, v] of Object.entries(envValues || {})) {
    if (typeof v !== 'string' || v.length < 8) continue;
    if (keys.has(k) || /(?:API_KEY|SECRET|TOKEN)$/i.test(k)) {
      secrets.push(v);
    }
  }

  // Redact longer secrets first to prevent partial-substring leaks.
  return [...new Set(secrets)].sort((a, b) => b.length - a.length);
}

/**
 * Replace any known secret value inside text with [REDACTED].
 */
export function redactSecrets(text, secretValues = []) {
  if (typeof text !== 'string' || text.length === 0) return text;
  let out = text;
  for (const secret of secretValues) {
    if (typeof secret === 'string' && secret.length >= 8 && out.includes(secret)) {
      out = out.split(secret).join('[REDACTED]');
    }
  }
  return out;
}

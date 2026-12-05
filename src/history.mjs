import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const MAX_HISTORY_ENTRIES = 200;

export function getHistoryPath(homeDir = os.homedir()) {
  return path.join(homeDir, '.config', 'orcdeck', 'history.jsonl');
}

/**
 * Append a sanitized run entry (metadata + timings only, NEVER prompts or secrets).
 */
export function appendHistory(entry, options = {}) {
  if (options.recordHistory === false) return;
  const filePath = options.historyPath || getHistoryPath(options.homeDir);

  const sanitized = {
    ts: entry.ts || new Date().toISOString(),
    kind: entry.kind || 'fanout',
    mode: entry.mode || 'read-only',
    workers: Array.isArray(entry.workers) ? entry.workers.map((w) => String(w)) : [],
    models: Array.isArray(entry.models) ? entry.models.filter(Boolean).map((m) => String(m)) : [],
    succeeded: Number(entry.succeeded ?? 0),
    failed: Number(entry.failed ?? 0),
    durationMs: Number(entry.durationMs ?? 0),
  };

  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    fs.appendFileSync(filePath, JSON.stringify(sanitized) + '\n', { encoding: 'utf8', mode: 0o600 });
  } catch {
    // History logging is best-effort and must never break orchestration.
  }
}

/**
 * Read newest-first run history entries.
 */
export function readHistory(options = {}) {
  const limit = Number(options.limit || 30);
  const filePath = options.historyPath || getHistoryPath(options.homeDir);
  if (!fs.existsSync(filePath)) return [];

  try {
    const lines = fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    for (const line of lines.slice(-Math.max(limit, 1))) {
      try {
        parsed.push(JSON.parse(line));
      } catch {
        // Skip malformed lines.
      }
    }
    return parsed.reverse();
  } catch {
    return [];
  }
}

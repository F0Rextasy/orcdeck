import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { collectSecretValues, loadEnv, redactSecrets } from './env.mjs';
import { loadConfig } from './config.mjs';
import { resolveBinary, resolveSpawnTarget } from './detect.mjs';
import { appendHistory } from './history.mjs';

export const MAX_ORC_DEPTH = 2;

/**
 * Truncate a UTF-8 string cleanly at maxBytes without splitting multi-byte characters.
 */
export function truncateUtf8(str, maxBytes) {
  const input = String(str ?? '');
  const totalBytes = Buffer.byteLength(input, 'utf8');
  if (!maxBytes || maxBytes <= 0 || totalBytes <= maxBytes) {
    return { text: input, truncated: false, originalBytes: totalBytes };
  }

  const buf = Buffer.from(input, 'utf8');
  let end = maxBytes;
  // Walk back while landing on a UTF-8 continuation byte (0b10xxxxxx).
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end -= 1;
  }

  const sliced = buf.subarray(0, end).toString('utf8');
  const notice = `\n...[truncated to ${end} of ${totalBytes} bytes]`;
  return {
    text: sliced + notice,
    truncated: true,
    originalBytes: totalBytes,
  };
}

export function checkRecursionGuard(env = process.env) {
  const depth = Number.parseInt(env.ORC_DEPTH || '0', 10) || 0;
  if (depth >= MAX_ORC_DEPTH) {
    const err = new Error(
      `Recursion guard triggered: ORC_DEPTH=${depth} reached limit (${MAX_ORC_DEPTH}). Refusing to spawn nested /orc workers.`
    );
    err.exitCode = 2;
    throw err;
  }
  return depth;
}

export function buildCliSpec(worker, prompt, options = {}) {
  const mode = options.mode || 'read-only';
  const model = options.model || null;
  const timeoutSec = options.timeoutSec || 90;
  const worktree = Boolean(options.worktree);
  let tempOutFile = null;

  if (worker === 'claude') {
    const args = ['-p', '--output-format', 'text'];
    if (mode === 'read-only') args.push('--permission-mode', 'plan');
    if (model) args.push('--model', model);
    return { binary: 'claude', args, stdinPrompt: prompt, tempOutFile: null };
  }

  if (worker === 'codex') {
    tempOutFile = path.join(
      os.tmpdir(),
      `orcdeck-codex-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.txt`
    );
    const sandbox = mode === 'write' ? 'workspace-write' : 'read-only';
    const args = [
      'exec',
      '--ephemeral',
      '--skip-git-repo-check',
      '-s',
      sandbox,
      '-o',
      tempOutFile,
    ];
    if (worktree) args.push('--worktree');
    if (model) args.push('-m', model);
    args.push('-');
    return { binary: 'codex', args, stdinPrompt: prompt, tempOutFile };
  }

  if (worker === 'agy') {
    const args = ['--output-format', 'text', '--disable-slash-commands'];
    if (mode === 'read-only') args.push('--mode', 'plan');
    if (model) args.push('--model', model);
    if (timeoutSec > 0) args.push('--print-timeout', `${timeoutSec}s`);
    args.push('-p', prompt);
    return { binary: 'agy', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'gemini') {
    const args = ['-p', prompt];
    if (model) args.push('-m', model);
    return { binary: 'gemini', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'opencode') {
    const args = ['run', prompt];
    if (model) args.push('-m', model);
    return { binary: 'opencode', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'omp') {
    const args = ['--mode=text', '-p'];
    if (model) args.push(`--model=${model}`);
    args.push(prompt);
    return { binary: 'omp', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'omo') {
    const args = ['run', '--no-timestamp'];
    if (model) args.push('-m', model);
    args.push(prompt);
    return { binary: 'omo', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'pi') {
    const args = ['--mode', 'text', '-p'];
    if (model) args.push('--model', model);
    args.push(prompt);
    return { binary: 'pi', args, stdinPrompt: null, tempOutFile: null };
  }

  if (worker === 'hermes') {
    const args = ['chat', '-q', prompt];
    if (model) args.push('--model', model);
    return { binary: 'hermes', args, stdinPrompt: null, tempOutFile: null };
  }

  return null;
}

function runSpawnedProcess({ command, args, cwd, env, stdinPrompt, timeoutSec }) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({
        exitCode: 1,
        stdout: '',
        stderr: err?.message || String(err),
        timedOut: false,
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // Process already exited.
      }
      setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // Process already exited.
        }
      }, 1500).unref();
    }, timeoutSec * 1000);
    timer.unref();

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: stderr || err.message,
        timedOut,
        durationMs: Date.now() - startedAt,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: timedOut ? 124 : (code ?? 1),
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - startedAt,
      });
    });

    if (stdinPrompt !== null && stdinPrompt !== undefined) {
      child.stdin.write(stdinPrompt, 'utf8');
    }
    child.stdin.end();
  });
}

async function runApiWorker(worker, prompt, options) {
  const { config, envValues, secretValues, timeoutSec, maxBytes } = options;
  const startedAt = Date.now();
  const custom = config.customWorkers?.[worker];
  const model = options.model || custom?.model || config.models[worker];

  if (options.mode === 'write') {
    return {
      worker,
      kind: 'api',
      model,
      ok: false,
      exitCode: 2,
      durationMs: 0,
      truncated: false,
      output: '',
      error: `API worker "${worker}" is read-only and cannot run in write mode.`,
    };
  }

  let url;
  let headers = { 'content-type': 'application/json' };
  let body;
  let extract;

  if (
    worker === 'deepseek' ||
    worker === 'openrouter' ||
    worker === '9router' ||
    worker === 'openai' ||
    custom?.type === 'openai-compatible'
  ) {
    const keyMap = {
      deepseek: 'DEEPSEEK_API_KEY',
      openrouter: 'OPENROUTER_API_KEY',
      '9router': 'N9ROUTER_API_KEY',
      openai: 'OPENAI_API_KEY',
    };
    const envKey = custom?.envKey || keyMap[worker];
    const apiKey = envKey ? envValues[envKey] : null;
    if (envKey && !apiKey) {
      return {
        worker,
        kind: 'api',
        model,
        ok: false,
        exitCode: 1,
        durationMs: 0,
        truncated: false,
        output: '',
        error: `Missing ${envKey} in environment or .env`,
      };
    }

    const defaultUrls = {
      deepseek: 'https://api.deepseek.com/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      '9router': envValues.N9ROUTER_BASE_URL || 'http://127.0.0.1:20128/v1/chat/completions',
      openai: 'https://api.openai.com/v1/chat/completions',
    };
    url = custom?.baseUrl || defaultUrls[worker];
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;
    if (worker === 'openrouter') {
      headers['HTTP-Referer'] = 'https://github.com/F0Rextasy/orcdeck';
      headers['X-Title'] = 'orcdeck';
    }
    body = {
      model,
      messages: [
        { role: 'system', content: 'You are a concise, senior software engineer assisting a multi-agent conductor.' },
        { role: 'user', content: prompt },
      ],
    };
    extract = (json) => json?.choices?.[0]?.message?.content ?? '';
  } else if (worker === 'anthropic' || custom?.type === 'anthropic') {
    const envKey = custom?.envKey || 'ANTHROPIC_API_KEY';
    const apiKey = envValues[envKey];
    if (!apiKey) {
      return {
        worker,
        kind: 'api',
        model,
        ok: false,
        exitCode: 1,
        durationMs: 0,
        truncated: false,
        output: '',
        error: `Missing ${envKey} in environment or .env`,
      };
    }
    url = custom?.baseUrl || 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    body = {
      model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    };
    extract = (json) =>
      Array.isArray(json?.content)
        ? json.content.map((c) => c.text || '').join('\n')
        : '';
  } else if (worker === 'gemini-api' || custom?.type === 'gemini-api') {
    const envKey = custom?.envKey || 'GEMINI_API_KEY';
    const apiKey = envValues[envKey];
    if (!apiKey) {
      return {
        worker,
        kind: 'api',
        model,
        ok: false,
        exitCode: 1,
        durationMs: 0,
        truncated: false,
        output: '',
        error: `Missing ${envKey} in environment or .env`,
      };
    }
    url =
      custom?.baseUrl ||
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    body = {
      contents: [{ parts: [{ text: prompt }] }],
    };
    extract = (json) =>
      json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') ?? '';
  } else if (worker === 'ollama' || custom?.type === 'ollama') {
    const host = (custom?.baseUrl || envValues.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    url = host.endsWith('/api/chat') ? host : `${host}/api/chat`;
    body = {
      model,
      stream: false,
      messages: [{ role: 'user', content: prompt }],
    };
    extract = (json) => json?.message?.content ?? '';
  } else {
    return {
      worker,
      kind: 'api',
      model: null,
      ok: false,
      exitCode: 2,
      durationMs: 0,
      truncated: false,
      output: '',
      error: `Unknown worker "${worker}".`,
    };
  }

  if (options.dryRun) {
    return {
      worker,
      kind: 'api',
      model,
      ok: true,
      exitCode: 0,
      dryRun: true,
      durationMs: Date.now() - startedAt,
      truncated: false,
      output: `[dry-run] POST ${redactSecrets(url, secretValues)} (model=${model})`,
    };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });

    const rawText = await res.text();
    if (!res.ok) {
      return {
        worker,
        kind: 'api',
        model,
        ok: false,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        truncated: false,
        output: '',
        error: redactSecrets(`HTTP ${res.status}: ${rawText.slice(0, 500)}`, secretValues),
      };
    }

    const parsed = JSON.parse(rawText);
    const extracted = redactSecrets(String(extract(parsed) || '').trim(), secretValues);
    const { text, truncated } = truncateUtf8(extracted, maxBytes);
    return {
      worker,
      kind: 'api',
      model,
      ok: true,
      exitCode: 0,
      durationMs: Date.now() - startedAt,
      truncated,
      output: text,
    };
  } catch (err) {
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return {
      worker,
      kind: 'api',
      model,
      ok: false,
      exitCode: timedOut ? 124 : 1,
      durationMs: Date.now() - startedAt,
      truncated: false,
      output: '',
      error: redactSecrets(timedOut ? `Timed out after ${timeoutSec}s` : String(err?.message || err), secretValues),
    };
  }
}

/**
 * Execute a single CLI, API, or custom worker with recursion guard, timeout,
 * UTF-8 safe byte truncation, and secret redaction.
 */
export async function runWorker(worker, prompt, options = {}) {
  const cwd = options.cwd || process.cwd();
  const baseEnv = options.baseEnv || process.env;
  const depth = checkRecursionGuard(baseEnv);

  const { values: envValues } = loadEnv(cwd, baseEnv, {
    globalEnvPath: options.globalEnvPath,
  });
  const { config } = options.config
    ? { config: options.config }
    : loadConfig(cwd, envValues, { globalConfigPath: options.globalConfigPath });
  const secretValues = collectSecretValues(envValues);
  const timeoutSec = options.timeoutSec ?? config.timeoutSec ?? 90;
  const maxBytes = options.maxBytes ?? config.maxBytes ?? 16384;
  const mode = options.mode || 'read-only';

  const custom = config.customWorkers?.[worker];
  if (custom && custom.type === 'cli') {
    const effectiveModel = options.model || config.models?.[worker] || custom.model || null;
    const rawArgs = Array.isArray(custom.args) && custom.args.length ? custom.args : ['{prompt}'];
    const args = [];
    for (let i = 0; i < rawArgs.length; i += 1) {
      const token = String(rawArgs[i]);
      if (token.includes('{model}')) {
        if (!effectiveModel) {
          if (args.length > 0 && /^-{1,2}[A-Za-z]/.test(args[args.length - 1])) {
            args.pop();
          }
          continue;
        }
        args.push(token.replaceAll('{model}', effectiveModel).replaceAll('{prompt}', prompt));
      } else {
        args.push(token.replaceAll('{prompt}', prompt));
      }
    }

    const resolvedCmd = options.resolveBinary
      ? options.resolveBinary(custom.command) || custom.command
      : resolveBinary(custom.command) || custom.command;
    const spawnTarget = resolveSpawnTarget(resolvedCmd);
    const finalArgs = [...spawnTarget.prefixArgs, ...args];

    if (options.dryRun) {
      return {
        worker,
        kind: 'cli',
        model: effectiveModel,
        ok: true,
        exitCode: 0,
        dryRun: true,
        durationMs: 0,
        truncated: false,
        output: `[dry-run] ${spawnTarget.command} ${finalArgs.join(' ')}`,
      };
    }

    const res = await runSpawnedProcess({
      command: spawnTarget.command,
      args: finalArgs,
      cwd,
      env: { ...baseEnv, ORC_DEPTH: String(depth + 1) },
      stdinPrompt: custom.stdin ? prompt : null,
      timeoutSec,
    });
    const combined = redactSecrets((res.stdout || res.stderr || '').trim(), secretValues);
    const { text, truncated } = truncateUtf8(combined, maxBytes);
    return {
      worker,
      kind: 'cli',
      model: effectiveModel,
      ok: res.exitCode === 0,
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      truncated,
      output: res.exitCode === 0 ? text : '',
      error: res.exitCode === 0 ? undefined : redactSecrets(res.timedOut ? `Timed out after ${timeoutSec}s` : (res.stderr || res.stdout || `Exited with ${res.exitCode}`), secretValues),
    };
  }

  const effectiveCliModel = options.model || config.models?.[worker] || null;
  const cliSpec = buildCliSpec(worker, prompt, {
    mode,
    model: effectiveCliModel,
    timeoutSec,
    worktree: options.worktree,
  });

  if (cliSpec) {
    const binaryPath = options.resolveBinary
      ? options.resolveBinary(cliSpec.binary)
      : resolveBinary(cliSpec.binary);

    if (!binaryPath) {
      if (cliSpec.tempOutFile && fs.existsSync(cliSpec.tempOutFile)) {
        fs.rmSync(cliSpec.tempOutFile, { force: true });
      }
      return {
        worker,
        kind: 'cli',
        model: effectiveCliModel,
        ok: false,
        exitCode: 1,
        durationMs: 0,
        truncated: false,
        output: '',
        error: `CLI "${cliSpec.binary}" is not installed or not on PATH.`,
      };
    }

    const spawnTarget = resolveSpawnTarget(binaryPath);
    const finalArgs = [...spawnTarget.prefixArgs, ...cliSpec.args];

    if (options.dryRun) {
      if (cliSpec.tempOutFile && fs.existsSync(cliSpec.tempOutFile)) {
        fs.rmSync(cliSpec.tempOutFile, { force: true });
      }
      return {
        worker,
        kind: 'cli',
        model: effectiveCliModel,
        ok: true,
        exitCode: 0,
        dryRun: true,
        durationMs: 0,
        truncated: false,
        output: `[dry-run] ${spawnTarget.command} ${finalArgs.join(' ')}`,
      };
    }

    try {
      const res = await runSpawnedProcess({
        command: spawnTarget.command,
        args: finalArgs,
        cwd,
        env: { ...baseEnv, ORC_DEPTH: String(depth + 1) },
        stdinPrompt: cliSpec.stdinPrompt,
        timeoutSec,
      });

      let rawOutput = res.stdout;
      if (cliSpec.tempOutFile && fs.existsSync(cliSpec.tempOutFile)) {
        const lastMsg = fs.readFileSync(cliSpec.tempOutFile, 'utf8').trim();
        if (lastMsg) rawOutput = lastMsg;
      }

      const cleaned = redactSecrets((rawOutput || '').trim(), secretValues);
      const { text, truncated } = truncateUtf8(cleaned, maxBytes);

      return {
        worker,
        kind: 'cli',
        model: effectiveCliModel,
        ok: res.exitCode === 0,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        truncated,
        output: res.exitCode === 0 ? text : '',
        error:
          res.exitCode === 0
            ? undefined
            : redactSecrets(
                res.timedOut
                  ? `Timed out after ${timeoutSec}s`
                  : (res.stderr || res.stdout || `Exited with code ${res.exitCode}`).trim(),
                secretValues
              ),
      };
    } finally {
      if (cliSpec.tempOutFile && fs.existsSync(cliSpec.tempOutFile)) {
        try {
          fs.rmSync(cliSpec.tempOutFile, { force: true });
        } catch {
          // Best-effort temp cleanup.
        }
      }
    }
  }

  const result = await runApiWorker(worker, prompt, {
    ...options,
    config,
    envValues,
    secretValues,
    timeoutSec,
    maxBytes,
  });

  if (!options.dryRun && options.recordHistory !== false) {
    appendHistory(
      {
        kind: 'ask',
        mode,
        workers: [worker],
        models: result.model ? [result.model] : [],
        succeeded: result.ok ? 1 : 0,
        failed: result.ok ? 0 : 1,
        durationMs: result.durationMs,
      },
      { historyPath: options.historyPath, homeDir: options.homeDir }
    );
  }

  return result;
}

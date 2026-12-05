import { spawnSync } from 'node:child_process';
import { runWorker, truncateUtf8 } from './workers.mjs';
import { appendHistory } from './history.mjs';

export function captureGitDiff(cwd = process.cwd(), maxBytes = 12288) {
  const res = spawnSync('git', ['diff', 'HEAD'], {
    cwd,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 5000,
  });

  if (res.status !== 0) {
    // Fallback for repos without an initial commit.
    const unstaged = spawnSync('git', ['diff'], {
      cwd,
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
      timeout: 5000,
    });
    if (unstaged.status !== 0 || !unstaged.stdout.trim()) return '';
    return truncateUtf8(unstaged.stdout, maxBytes).text;
  }

  if (!res.stdout.trim()) return '';
  return truncateUtf8(res.stdout, maxBytes).text;
}

/**
 * Run multiple workers concurrently while enforcing write-safety:
 * refuses >1 worker in write mode on the same working tree unless worktree=true.
 */
export async function runFanout(options) {
  const workers = options.workers || [];
  if (workers.length === 0) {
    const err = new Error('fanout requires at least one worker (--workers w1,w2).');
    err.exitCode = 2;
    throw err;
  }

  const mode = options.mode || 'read-only';
  const effectiveMode = mode === 'review' || mode === 'debate' || mode === 'plan' ? 'read-only' : mode;
  const worktree = Boolean(options.worktree);

  if (effectiveMode === 'write' && workers.length > 1 && !worktree) {
    const err = new Error(
      `Write-safety guard: refusing to run ${workers.length} write workers (${workers.join(', ')}) on the same working tree. Use --mode read-only or pass --worktree.`
    );
    err.exitCode = 2;
    throw err;
  }

  let prompt = options.prompt || '';
  if (options.diff) {
    const diffText = captureGitDiff(options.cwd || process.cwd(), options.diffMaxBytes || 12288);
    if (diffText) {
      prompt = `${prompt}\n\n<git_diff>\n${diffText}\n</git_diff>`;
    }
  }

  const startedAt = Date.now();
  const settled = await Promise.allSettled(
    workers.map((worker) =>
      runWorker(worker, prompt, {
        cwd: options.cwd,
        mode: effectiveMode,
        worktree,
        model: options.model,
        timeoutSec: options.timeoutSec,
        maxBytes: options.maxBytes,
        dryRun: options.dryRun,
        config: options.config,
        baseEnv: options.baseEnv,
        globalEnvPath: options.globalEnvPath,
        globalConfigPath: options.globalConfigPath,
        resolveBinary: options.resolveBinary,
        recordHistory: false,
      })
    )
  );

  const results = settled.map((item, idx) => {
    if (item.status === 'fulfilled') return item.value;
    return {
      worker: workers[idx],
      kind: 'unknown',
      model: null,
      ok: false,
      exitCode: item.reason?.exitCode ?? 1,
      durationMs: 0,
      truncated: false,
      output: '',
      error: String(item.reason?.message || item.reason),
    };
  });

  const totalDurationMs = Date.now() - startedAt;
  const succeeded = results.filter((r) => r.ok).length;

  if (!options.dryRun && options.recordHistory !== false) {
    appendHistory(
      {
        kind: 'fanout',
        mode,
        workers,
        models: results.map((r) => r.model).filter(Boolean),
        succeeded,
        failed: results.length - succeeded,
        durationMs: totalDurationMs,
      },
      { historyPath: options.historyPath, homeDir: options.homeDir }
    );
  }

  return {
    mode,
    effectiveMode,
    worktree,
    totalDurationMs,
    succeeded,
    failed: results.length - succeeded,
    results,
  };
}

export function formatFanoutMarkdown(report) {
  const lines = [
    `# orcdeck fanout (${report.mode})`,
    '',
    `- Workers: ${report.results.length} (${report.succeeded} ok, ${report.failed} failed)`,
    `- Wall time: ${report.totalDurationMs} ms`,
    '',
  ];

  for (const r of report.results) {
    const badge = r.ok ? 'OK' : `FAILED (exit ${r.exitCode})`;
    lines.push(`## ${r.worker} [${badge} · ${r.durationMs} ms${r.model ? ` · ${r.model}` : ''}]`);
    lines.push('');
    lines.push(r.ok ? (r.output || '_Empty output_') : `Error: ${r.error}`);
    lines.push('');
  }

  return lines.join('\n');
}

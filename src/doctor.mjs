import { spawnSync } from 'node:child_process';
import { loadConfig } from './config.mjs';
import { detectEnvironment, resolveSpawnTarget } from './detect.mjs';
import { loadEnv } from './env.mjs';
import { fetchProviderModels } from './models.mjs';

function probeCliVersion(binaryPath, timeoutMs = 3000) {
  const target = resolveSpawnTarget(binaryPath);
  if (!target) return { ok: false, version: null, error: 'Binary path could not be resolved' };

  try {
    const res = spawnSync(target.command, [...target.prefixArgs, '--version'], {
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
      timeout: timeoutMs,
    });
    const out = (res.stdout || res.stderr || '').trim().split(/\r?\n/)[0] || '';
    if (res.error) {
      return { ok: false, version: null, error: res.error.message };
    }
    return {
      ok: res.status === 0,
      version: out.slice(0, 80) || null,
      error: res.status === 0 ? null : `Exited with code ${res.status}`,
    };
  } catch (err) {
    return { ok: false, version: null, error: err?.message || String(err) };
  }
}

/**
 * Health check across installed CLIs (fast --version probe) and configured API/router endpoints.
 */
export async function runDoctor(options = {}) {
  const cwd = options.cwd || process.cwd();
  const baseEnv = options.baseEnv || process.env;
  const { values: envValues } = loadEnv(cwd, baseEnv, { globalEnvPath: options.globalEnvPath });
  const { config } = options.config
    ? { config: options.config }
    : loadConfig(cwd, envValues, { globalConfigPath: options.globalConfigPath });

  const detected = detectEnvironment({
    cwd,
    baseEnv,
    config,
    globalEnvPath: options.globalEnvPath,
    resolveBinary: options.resolveBinary,
    gitDetector: options.gitDetector,
  });

  const cliChecks = [];
  for (const [name, info] of Object.entries(detected.clis)) {
    if (!info.available || info.disabled) continue;
    const probe = options.cliProbe
      ? options.cliProbe(name, info.path)
      : probeCliVersion(info.path, (options.timeoutSec || 3) * 1000);
    cliChecks.push({
      name,
      path: info.path,
      ...probe,
    });
  }

  const apiChecks = [];
  const probeProviders = ['9router', 'openrouter', 'deepseek', 'openai', 'ollama'];
  for (const name of probeProviders) {
    const info = detected.apis[name];
    if (!info || !info.available || info.disabled) continue;
    const res = await fetchProviderModels({
      provider: name,
      cwd,
      baseEnv,
      globalEnvPath: options.globalEnvPath,
      timeoutSec: options.timeoutSec || 5,
    });
    apiChecks.push({
      name,
      ok: res.ok,
      modelCount: res.count,
      url: res.url,
      error: res.error || null,
    });
  }

  for (const name of ['anthropic', 'gemini-api']) {
    const info = detected.apis[name];
    if (!info || !info.available || info.disabled) continue;
    apiChecks.push({
      name,
      ok: true,
      modelCount: null,
      url: null,
      note: `Key configured (${info.source})`,
      error: null,
    });
  }

  const issues = [
    ...cliChecks.filter((c) => !c.ok).map((c) => `CLI "${c.name}" failed --version: ${c.error}`),
    ...apiChecks.filter((a) => !a.ok).map((a) => `API "${a.name}" unreachable/unauthorized: ${a.error}`),
  ];

  return {
    ok: issues.length === 0,
    cliChecks,
    apiChecks,
    disabledWorkers: detected.summary.disabledWorkers,
    issues,
  };
}

export function formatDoctorHuman(report) {
  const lines = ['orcdeck doctor · local health check', ''];
  lines.push('Installed active CLIs:');
  if (report.cliChecks.length === 0) {
    lines.push('  (none active)');
  } else {
    for (const c of report.cliChecks) {
      lines.push(`  ${c.ok ? '[ok]  ' : '[err] '} ${c.name.padEnd(10)} ${c.ok ? c.version || 'ready' : c.error}`);
    }
  }

  lines.push('', 'Configured APIs & Routers:');
  if (report.apiChecks.length === 0) {
    lines.push('  (none configured)');
  } else {
    for (const a of report.apiChecks) {
      const detail = a.ok
        ? a.modelCount !== null
          ? `${a.modelCount} model(s) live`
          : a.note || 'configured'
        : a.error;
      lines.push(`  ${a.ok ? '[ok]  ' : '[err] '} ${a.name.padEnd(12)} ${detail}`);
    }
  }

  if (report.disabledWorkers.length > 0) {
    lines.push('', `Disabled workers: ${report.disabledWorkers.join(', ')}`);
  }

  lines.push('', report.ok ? 'Status: HEALTHY' : `Status: ${report.issues.length} issue(s) found`);
  return lines.join('\n');
}

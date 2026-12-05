import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadEnv } from './env.mjs';

export const CLI_WORKERS = ['claude', 'codex', 'agy', 'gemini', 'opencode', 'omp', 'omo', 'pi', 'hermes'];
export const DEPLOY_CLIS = ['vercel', 'wrangler', 'railway', 'flyctl', 'netlify', 'gh'];
export const API_PROVIDERS = [
  { name: 'deepseek', envKey: 'DEEPSEEK_API_KEY' },
  { name: 'openrouter', envKey: 'OPENROUTER_API_KEY' },
  { name: '9router', envKey: 'N9ROUTER_API_KEY' },
  { name: 'openai', envKey: 'OPENAI_API_KEY' },
  { name: 'anthropic', envKey: 'ANTHROPIC_API_KEY' },
  { name: 'gemini-api', envKey: 'GEMINI_API_KEY' },
];

/**
 * Resolve an executable path directly from PATH without spawning a subprocess.
 * On Windows, prefers .exe > .cmd > .bat > .com > .ps1 so npm shims are cleanly located.
 */
export function resolveBinary(name, platform = process.platform, env = process.env) {
  const pathVar = env?.PATH || env?.Path || '';
  if (!pathVar) return null;

  const sep = platform === 'win32' ? ';' : ':';
  const dirs = pathVar
    .split(sep)
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean);

  if (platform === 'win32') {
    const exts = ['.exe', '.cmd', '.bat', '.com', '.ps1'];
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, `${name}${ext}`);
        try {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return candidate;
          }
        } catch {
          // Skip unreadable PATH entries.
        }
      }
    }
    return null;
  }

  for (const dir of dirs) {
    const candidate = path.join(dir, name);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Continue scanning PATH.
    }
  }
  return null;
}

/**
 * Parse a Windows .cmd/.bat shim to determine the safest spawn target with `shell: false`.
 * - Plain npm JS shims (e.g. codex.cmd, gemini.cmd) -> `node.exe <script.js>`
 * - Plain npm EXE shims (e.g. opencode.cmd) -> `<binary.exe>`
 * - Custom .cmd wrappers with SET/setup logic (e.g. claude.cmd) -> `cmd.exe /d /s /c <file.cmd>`
 */
export function resolveSpawnTarget(binaryPath, platform = process.platform) {
  if (!binaryPath) return null;

  if (platform === 'win32' && /\.(cmd|bat)$/i.test(binaryPath)) {
    try {
      const content = fs.readFileSync(binaryPath, 'utf8');
      const dp0 = path.dirname(binaryPath);

      const hasCustomSetup = content.split(/\r?\n/).some((rawLine) => {
        const line = rawLine.trim();
        if (!line || /^@?echo\b/i.test(line) || /^rem\b/i.test(line) || line.startsWith('::')) {
          return false;
        }
        if (/^powershell\b/i.test(line)) return true;
        if (/^set\s+/i.test(line)) {
          return !/^set\s+(?:dp0=|"_prog=|pathext=)/i.test(line);
        }
        return false;
      });

      if (!hasCustomSetup) {
        const jsMatch = content.match(/"%(?:~)?dp0%\\([^"]+\.(?:m?js|cjs))"/i);
        if (jsMatch) {
          const scriptPath = path.resolve(dp0, jsMatch[1].replace(/\\/g, '/'));
          if (fs.existsSync(scriptPath)) {
            return {
              command: process.execPath,
              prefixArgs: [scriptPath],
              viaNodeShim: true,
              viaExeShim: false,
              viaCmdWrapper: false,
            };
          }
        }

        const exeMatch = content.match(/"%(?:~)?dp0%\\([^"]+\.exe)"/i);
        if (exeMatch) {
          const exePath = path.resolve(dp0, exeMatch[1].replace(/\\/g, '/'));
          if (fs.existsSync(exePath)) {
            return {
              command: exePath,
              prefixArgs: [],
              viaNodeShim: false,
              viaExeShim: true,
              viaCmdWrapper: false,
            };
          }
        }
      }
    } catch {
      // Fall through to cmd.exe wrapper invocation below.
    }

    return {
      command: process.env.ComSpec || 'cmd.exe',
      prefixArgs: ['/d', '/s', '/c', binaryPath],
      viaNodeShim: false,
      viaExeShim: false,
      viaCmdWrapper: true,
    };
  }

  return {
    command: binaryPath,
    prefixArgs: [],
    viaNodeShim: false,
    viaExeShim: false,
    viaCmdWrapper: false,
  };
}

export function detectGit(cwd = process.cwd()) {
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], {
    cwd,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 3000,
  });

  if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
    return {
      inGitRepo: false,
      branch: null,
      dirtyFilesCount: 0,
      worktreeSupported: false,
    };
  }

  const branchRes = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 3000,
  });
  const statusRes = spawnSync('git', ['status', '--porcelain'], {
    cwd,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 3000,
  });

  const dirtyFilesCount =
    statusRes.status === 0 && statusRes.stdout.trim()
      ? statusRes.stdout.trim().split(/\r?\n/).length
      : 0;

  return {
    inGitRepo: true,
    branch: branchRes.status === 0 ? branchRes.stdout.trim() : null,
    dirtyFilesCount,
    worktreeSupported: true,
  };
}

/**
 * Detect available CLI workers, API providers (masked, never exposing values),
 * custom workers, deploy CLIs, and Git repository state.
 */
export function detectEnvironment(options = {}) {
  const cwd = options.cwd || process.cwd();
  const platform = options.platform || process.platform;
  const resolver = options.resolveBinary || ((name) => resolveBinary(name, platform));
  const { values: envValues, sources: envSources } = loadEnv(
    cwd,
    options.baseEnv || process.env,
    { globalEnvPath: options.globalEnvPath }
  );

  const disabledSet = new Set(options.config?.disabledWorkers || []);

  const clis = {};
  for (const name of CLI_WORKERS) {
    const resolved = resolver(name);
    clis[name] = {
      available: Boolean(resolved),
      disabled: disabledSet.has(name),
      path: resolved,
      capabilities: ['read-only', 'write'],
    };
  }

  const apis = {};
  for (const { name, envKey } of API_PROVIDERS) {
    const configured = Boolean(envValues[envKey]);
    apis[name] = {
      available: configured,
      disabled: disabledSet.has(name),
      envKey,
      source: configured ? envSources[envKey] : null,
      capabilities: ['read-only'],
    };
  }

  const ollamaConfigured = Boolean(envValues.OLLAMA_HOST || options.config?.models?.ollamaHost);
  apis.ollama = {
    available: ollamaConfigured,
    disabled: disabledSet.has('ollama'),
    envKey: 'OLLAMA_HOST',
    source: ollamaConfigured ? envSources.OLLAMA_HOST || 'config' : null,
    capabilities: ['read-only'],
  };

  const custom = {};
  for (const [alias, spec] of Object.entries(options.config?.customWorkers || {})) {
    if (!spec || typeof spec !== 'object') continue;
    const isCli = spec.type === 'cli';
    const configured = isCli
      ? Boolean(spec.command)
      : spec.envKey
        ? Boolean(envValues[spec.envKey])
        : true;
    custom[alias] = {
      available: configured,
      disabled: disabledSet.has(alias),
      type: spec.type,
      provider: isCli ? 'cli' : spec.provider || spec.type,
      command: isCli ? spec.command : null,
      args: isCli ? spec.args || [] : null,
      stdin: isCli ? Boolean(spec.stdin) : false,
      model: spec.model || null,
      envKey: spec.envKey || null,
      source: !isCli && spec.envKey && configured ? envSources[spec.envKey] : null,
      capabilities: isCli ? ['read-only', 'write'] : ['read-only'],
    };
  }

  const deploy = {};
  for (const name of DEPLOY_CLIS) {
    const resolved = resolver(name);
    deploy[name] = {
      available: Boolean(resolved),
      path: resolved,
    };
  }

  const git = options.gitDetector ? options.gitDetector(cwd) : detectGit(cwd);

  const availableWorkers = [
    ...new Set([
      ...Object.entries(clis)
        .filter(([, v]) => v.available && !v.disabled)
        .map(([k]) => k),
      ...Object.entries(apis)
        .filter(([, v]) => v.available && !v.disabled)
        .map(([k]) => k),
      ...Object.entries(custom)
        .filter(([, v]) => v.available && !v.disabled)
        .map(([k]) => k),
    ]),
  ];

  const availableDeploy = Object.entries(deploy)
    .filter(([, v]) => v.available)
    .map(([k]) => k);

  return {
    cwd,
    platform,
    nodeVersion: process.version,
    clis,
    apis,
    custom,
    deploy,
    git,
    summary: {
      cliCount: Object.values(clis).filter((v) => v.available && !v.disabled).length,
      apiCount: Object.values(apis).filter((v) => v.available && !v.disabled).length,
      customCount: Object.values(custom).filter((v) => v.available && !v.disabled).length,
      deployCount: availableDeploy.length,
      disabledWorkers: [...disabledSet],
      availableWorkers,
      availableDeploy,
    },
  };
}

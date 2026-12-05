#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/env.mjs';
import { loadConfig } from '../src/config.mjs';
import { detectEnvironment } from '../src/detect.mjs';
import { routeTask } from '../src/router.mjs';
import { runWorker } from '../src/workers.mjs';
import { formatFanoutMarkdown, runFanout } from '../src/fanout.mjs';
import { installSkill } from '../src/install.mjs';
import { formatBenchMarkdown, runBench } from '../src/bench.mjs';
import {
  addWorker,
  removeWorker,
  setDisabled,
  setKey,
  setModel,
  setRoute,
  showConfig,
} from '../src/config-cmd.mjs';
import { fetchProviderModels } from '../src/models.mjs';
import { formatDoctorHuman, runDoctor } from '../src/doctor.mjs';
import { readHistory } from '../src/history.mjs';
import { startPanelServer } from '../src/panel.mjs';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else if (token === '-h') {
      flags.help = true;
    } else if (token === '-v') {
      flags.version = true;
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function readStdinText() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data.trim()));
  });
}

function resolveScopeFlag(flags) {
  if (flags.global && flags.project) {
    const err = new Error('Pass either --global or --project, not both.');
    err.exitCode = 2;
    throw err;
  }
  if (flags.global) return 'global';
  if (flags.project) return 'project';
  return null;
}

function printHelp() {
  console.log(`orcdeck v${pkg.version} - Harness-agnostic /orc multi-agent orchestration CLI

Usage:
  orcdeck detect [--json] [--cwd <dir>]
  orcdeck doctor [--json] [--cwd <dir>]
  orcdeck models [9router|openrouter|deepseek|openai|ollama] [--base-url <url>] [--json]
  orcdeck panel [--port <n>] [--no-open] [--cwd <dir>]
  orcdeck history [--limit <n>] [--json]
  orcdeck route "<task>" [--mode auto|review|debate|plan|implement|fix|deploy] [--conductor <name>] [--worktree] [--json]
  orcdeck ask <worker> "<prompt>" [--mode read-only|write] [--model <id>] [--timeout <sec>] [--max-bytes <n>] [--worktree] [--dry-run] [--json]
  orcdeck fanout --workers <w1,w2,...> --prompt "<prompt>" [--mode read-only|review|debate|plan|fix|write] [--diff] [--timeout <sec>] [--max-bytes <n>] [--worktree] [--dry-run] [--json]
  orcdeck config show [--json] [--cwd <dir>]
  orcdeck config set-key <provider|ENV_KEY> (--global|--project) [--value <key> | --from-file <path> | --from-stdin] [--source-key <KEY>]
  orcdeck config set-model <worker> <model> (--global|--project)
  orcdeck config set-route <review|debate|plan|implement|fix> <w1,w2,...> (--global|--project)
  orcdeck config add-worker <alias> --provider <9router|openrouter|deepseek|openai|anthropic|gemini-api|ollama> --model <id> [--base-url <url>] [--env-key <KEY>] (--global|--project)
  orcdeck config remove-worker <alias> (--global|--project)
  orcdeck config disable <w1,w2,...> (--global|--project)
  orcdeck config enable <w1,w2,...> (--global|--project)
  orcdeck init [--target claude|agy|codex|opencode|all] [--project|--global] [--cwd <dir>]
  orcdeck bench [--format markdown|json]

Options:
  -h, --help      Show help
  -v, --version   Show version`);
}

function formatDetectHuman(d) {
  const lines = [
    `orcdeck v${pkg.version} · environment scan (${d.platform}, Node ${d.nodeVersion})`,
    `cwd: ${d.cwd}`,
    '',
    'CLI Workers:',
  ];
  for (const [name, info] of Object.entries(d.clis)) {
    const tag = info.disabled ? '[off] ' : info.available ? '[ok]  ' : '[--]  ';
    const detail = info.disabled
      ? `disabled${info.available ? ` (${info.path})` : ''}`
      : info.available
        ? info.path
        : 'not found';
    lines.push(`  ${tag} ${name.padEnd(12)} ${detail}`);
  }
  lines.push('', 'API Workers (global/project .env & process.env, keys masked):');
  for (const [name, info] of Object.entries(d.apis)) {
    const tag = info.disabled ? '[off] ' : info.available ? '[ok]  ' : '[--]  ';
    const detail = info.disabled
      ? 'disabled'
      : info.available
        ? `configured (${info.source})`
        : `missing ${info.envKey}`;
    lines.push(`  ${tag} ${name.padEnd(12)} ${detail}`);
  }

  const customEntries = Object.entries(d.custom || {});
  if (customEntries.length > 0) {
    lines.push('', 'Custom Workers:');
    for (const [alias, info] of customEntries) {
      const tag = info.disabled ? '[off] ' : info.available ? '[ok]  ' : '[--]  ';
      const detail = info.disabled
        ? 'disabled'
        : info.available
          ? `${info.type}${info.model ? ` · ${info.model}` : ''}${info.source ? ` (${info.source})` : ''}`
          : `missing ${info.envKey}`;
      lines.push(`  ${tag} ${alias.padEnd(12)} ${detail}`);
    }
  }

  lines.push('', 'Deploy CLIs (confirmation-gated):');
  const deployAvail = Object.entries(d.deploy).filter(([, v]) => v.available);
  if (deployAvail.length === 0) {
    lines.push('  [--]   none detected');
  } else {
    for (const [name, info] of deployAvail) {
      lines.push(`  [ok]   ${name.padEnd(12)} ${info.path}`);
    }
  }
  lines.push(
    '',
    `Git: ${d.git.inGitRepo ? `branch=${d.git.branch}, dirty=${d.git.dirtyFilesCount}, worktree=supported` : 'not a git repository'}`
  );
  lines.push(
    `Summary: ${d.summary.cliCount} CLI(s), ${d.summary.apiCount} API(s), ${d.summary.customCount} custom, ${d.summary.deployCount} deploy CLI(s)`
  );
  return lines.join('\n');
}

function formatConfigShowHuman(info) {
  const lines = [
    `orcdeck v${pkg.version} · active configuration`,
    `Global config:  ${info.paths.globalConfigPath}`,
    `Global .env:    ${info.paths.globalEnvPath}`,
    `Project config: ${info.paths.projectConfigPath}`,
    `Project .env:   ${info.paths.projectEnvPath}`,
    `Loaded files:   ${info.loadedFrom.length > 0 ? info.loadedFrom.join(', ') : '(defaults only)'}`,
    '',
    `Disabled workers: ${info.config.disabledWorkers.length > 0 ? info.config.disabledWorkers.join(', ') : '(none)'}`,
    '',
    'API Keys (masked):',
  ];
  for (const [k, v] of Object.entries(info.keys)) {
    lines.push(`  ${v.configured ? '[ok]  ' : '[--]  '} ${k.padEnd(20)} ${v.configured ? v.source : 'not set'}`);
  }
  lines.push('', 'Routes:');
  for (const [mode, list] of Object.entries(info.config.routes)) {
    lines.push(`  ${mode.padEnd(10)} ${list.join(', ')}`);
  }
  const customEntries = Object.entries(info.config.customWorkers || {});
  if (customEntries.length > 0) {
    lines.push('', 'Custom Workers:');
    for (const [alias, spec] of customEntries) {
      lines.push(`  ${alias.padEnd(14)} ${spec.type} · ${spec.model || '-'} (${spec.envKey || 'no key'})`);
    }
  }
  return lines.join('\n');
}

async function handleConfigCommand(positionals, flags, cwd) {
  const action = positionals[1] || 'show';
  if (action === 'help' || flags.help) {
    printHelp();
    return;
  }

  if (action === 'show') {
    const info = showConfig({ cwd });
    if (flags.json) console.log(JSON.stringify(info, null, 2));
    else console.log(formatConfigShowHuman(info));
    return;
  }

  const scope = resolveScopeFlag(flags);

  if (action === 'set-key') {
    const target = positionals[2];
    const value = flags['from-stdin']
      ? await readStdinText()
      : typeof flags.value === 'string'
        ? flags.value
        : positionals[3];
    const res = setKey({
      target,
      value,
      fromFile: typeof flags['from-file'] === 'string' ? path.resolve(flags['from-file']) : undefined,
      sourceKey: typeof flags['source-key'] === 'string' ? flags['source-key'] : undefined,
      scope,
      cwd,
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Saved ${res.key} (${res.scope} -> ${res.filePath})`);
      if (res.gitignoreWarning) {
        console.log('Warning: .env is not listed in .gitignore. Add ".env" to .gitignore before committing.');
      }
    }
    return;
  }

  if (action === 'set-model') {
    const res = setModel({
      worker: positionals[2],
      model: positionals[3] ?? '',
      scope,
      cwd,
    });
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else if (res.cleared) console.log(`Reset model for ${res.worker} to default (${res.scope} -> ${res.configPath})`);
    else console.log(`Set model for ${res.worker} -> ${res.model} (${res.scope} -> ${res.configPath})`);
    return;
  }

  if (action === 'set-route') {
    const mode = positionals[2];
    const workersRaw = positionals[3] || (typeof flags.workers === 'string' ? flags.workers : '');
    const res = setRoute({
      mode,
      workers: workersRaw.split(',').map((s) => s.trim()).filter(Boolean),
      scope,
      cwd,
    });
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else console.log(`Set route "${res.mode}" -> ${res.workers.join(', ')} (${res.scope} -> ${res.configPath})`);
    return;
  }

  if (action === 'add-worker') {
    const res = addWorker({
      alias: positionals[2],
      provider: typeof flags.provider === 'string' ? flags.provider : '',
      command: typeof flags.command === 'string' ? flags.command : undefined,
      args: typeof flags.args === 'string' ? flags.args : undefined,
      stdin: Boolean(flags.stdin),
      model: typeof flags.model === 'string' ? flags.model : undefined,
      baseUrl: typeof flags['base-url'] === 'string' ? flags['base-url'] : undefined,
      envKey: typeof flags['env-key'] === 'string' ? flags['env-key'] : undefined,
      scope,
      cwd,
    });
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else if (res.worker.type === 'cli') {
      console.log(`Added CLI worker "${res.alias}" (${res.worker.command}${res.worker.model ? ` · ${res.worker.model}` : ''}) -> ${res.configPath}`);
    } else {
      console.log(`Added worker "${res.alias}" (${res.worker.type} · ${res.worker.model}) -> ${res.configPath}`);
    }
    return;
  }

  if (action === 'remove-worker') {
    const res = removeWorker({
      alias: positionals[2],
      scope,
      cwd,
    });
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else console.log(res.removed ? `Removed worker "${res.alias}" from ${res.configPath}` : `Worker "${res.alias}" not found in ${res.configPath}`);
    return;
  }

  if (action === 'disable' || action === 'enable') {
    const raw = positionals[2] || (typeof flags.workers === 'string' ? flags.workers : '');
    const res = setDisabled({
      workers: raw.split(',').map((s) => s.trim()).filter(Boolean),
      disable: action === 'disable',
      scope,
      cwd,
    });
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(
        `Updated disabledWorkers (${res.scope} -> ${res.configPath}): ${res.disabledWorkers.length > 0 ? res.disabledWorkers.join(', ') : '(none)'}`
      );
    }
    return;
  }

  console.error(`Unknown config subcommand "${action}". Run "orcdeck --help" for usage.`);
  process.exitCode = 2;
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (flags.version) {
    console.log(pkg.version);
    return;
  }

  if (!command || flags.help) {
    printHelp();
    return;
  }

  const cwd = typeof flags.cwd === 'string' ? path.resolve(flags.cwd) : process.cwd();

  if (command === 'config') {
    await handleConfigCommand(positionals, flags, cwd);
    return;
  }

  if (command === 'models') {
    const provider = positionals[1] || '9router';
    const res = await fetchProviderModels({
      provider,
      baseUrl: typeof flags['base-url'] === 'string' ? flags['base-url'] : undefined,
      cwd,
      timeoutSec: flags.timeout ? Number(flags.timeout) : 10,
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else if (!res.ok) {
      console.error(`[${res.provider}] ${res.error}`);
      process.exitCode = 1;
    } else {
      console.log(`Models from ${res.provider} (${res.url}) · ${res.count} found:`);
      for (const m of res.models.slice(0, 40)) {
        console.log(`  - ${m.id}${m.ownedBy ? ` (${m.ownedBy})` : ''}`);
      }
      if (res.count > 40) console.log(`  ... and ${res.count - 40} more (use --json to view all)`);
      console.log('');
      console.log('Suggested roles:');
      console.log(`  architect: ${res.recommended.architect || '-'}`);
      console.log(`  review:    ${res.recommended.review.join(', ') || '-'}`);
      console.log(`  fast:      ${res.recommended.fast || '-'}`);
    }
    return;
  }

  if (command === 'doctor') {
    const rep = await runDoctor({
      cwd,
      timeoutSec: flags.timeout ? Number(flags.timeout) : 5,
    });
    if (flags.json) console.log(JSON.stringify(rep, null, 2));
    else console.log(formatDoctorHuman(rep));
    if (!rep.ok) process.exitCode = 1;
    return;
  }

  if (command === 'history') {
    const entries = readHistory({ limit: flags.limit ? Number(flags.limit) : 20 });
    if (flags.json) {
      console.log(JSON.stringify(entries, null, 2));
    } else if (entries.length === 0) {
      console.log('No runs recorded in ~/.config/orcdeck/history.jsonl yet.');
    } else {
      for (const e of entries) {
        console.log(
          `${e.ts} | ${e.mode.padEnd(9)} | ${e.workers.join(',')} | ${e.succeeded} ok / ${e.failed} fail | ${e.durationMs} ms`
        );
      }
    }
    return;
  }

  if (command === 'panel') {
    const port = flags.port ? Number(flags.port) : 0;
    const panel = await startPanelServer({ port, cwd });
    console.log(`orcdeck panel listening on 127.0.0.1:${panel.port}`);
    console.log(`Open: ${panel.url}`);
    console.log('Press Ctrl+C to stop.');

    if (!flags['no-open']) {
      try {
        if (process.platform === 'win32') {
          spawn('cmd.exe', ['/d', '/s', '/c', 'start', '', panel.url], {
            shell: false,
            windowsHide: true,
            stdio: 'ignore',
            detached: true,
          }).unref();
        } else if (process.platform === 'darwin') {
          spawn('open', [panel.url], { stdio: 'ignore', detached: true }).unref();
        } else {
          spawn('xdg-open', [panel.url], { stdio: 'ignore', detached: true }).unref();
        }
      } catch {
        // Browser auto-open is best-effort.
      }
    }

    await new Promise((resolve) => {
      process.once('SIGINT', () => panel.close().then(resolve));
      process.once('SIGTERM', () => panel.close().then(resolve));
    });
    return;
  }

  if (command === 'detect') {
    const { values: envValues } = loadEnv(cwd);
    const { config } = loadConfig(cwd, envValues);
    const detected = detectEnvironment({ cwd, config });
    if (flags.json) {
      console.log(JSON.stringify(detected, null, 2));
    } else {
      console.log(formatDetectHuman(detected));
    }
    return;
  }

  if (command === 'route') {
    const task = positionals.slice(1).join(' ').trim();
    if (!task) {
      console.error('Error: route requires a task string.');
      process.exitCode = 2;
      return;
    }
    const { values: envValues } = loadEnv(cwd);
    const { config } = loadConfig(cwd, envValues);
    const detected = detectEnvironment({ cwd, config });
    const plan = routeTask(task, detected, config, {
      mode: typeof flags.mode === 'string' ? flags.mode : 'auto',
      conductor: typeof flags.conductor === 'string' ? flags.conductor : null,
      worktree: Boolean(flags.worktree),
    });
    if (flags.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log(`Mode: ${plan.mode} · Safety: ${plan.writeSafety}`);
      console.log(`Rationale: ${plan.rationale}`);
      if (plan.workers.length > 0) {
        console.log('Workers:');
        for (const w of plan.workers) {
          console.log(`  - ${w.name} (${w.mode}${w.worktree ? ', worktree' : ''}${w.role ? `, ${w.role}` : ''})`);
        }
      }
      if (plan.requiresConfirmation) {
        console.log('Confirmation required: YES (never run deploy without explicit user approval)');
      }
    }
    return;
  }

  if (command === 'ask') {
    const worker = positionals[1];
    const prompt = positionals.slice(2).join(' ').trim() || (typeof flags.prompt === 'string' ? flags.prompt : '');
    if (!worker || !prompt) {
      console.error('Error: ask requires <worker> and "<prompt>".');
      process.exitCode = 2;
      return;
    }
    const result = await runWorker(worker, prompt, {
      cwd,
      mode: typeof flags.mode === 'string' ? flags.mode : 'read-only',
      model: typeof flags.model === 'string' ? flags.model : undefined,
      timeoutSec: flags.timeout ? Number(flags.timeout) : undefined,
      maxBytes: flags['max-bytes'] ? Number(flags['max-bytes']) : undefined,
      worktree: Boolean(flags.worktree),
      dryRun: Boolean(flags['dry-run']),
    });
    if (flags.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.ok) {
      console.log(result.output);
    } else {
      console.error(`[${result.worker}] ${result.error}`);
    }
    if (!result.ok) process.exitCode = result.exitCode || 1;
    return;
  }

  if (command === 'fanout') {
    const workersRaw = typeof flags.workers === 'string' ? flags.workers : '';
    const workers = workersRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const prompt = typeof flags.prompt === 'string' ? flags.prompt : positionals.slice(1).join(' ').trim();
    if (workers.length === 0 || !prompt) {
      console.error('Error: fanout requires --workers <w1,w2> and --prompt "<text>".');
      process.exitCode = 2;
      return;
    }
    const report = await runFanout({
      workers,
      prompt,
      cwd,
      mode: typeof flags.mode === 'string' ? flags.mode : 'read-only',
      diff: Boolean(flags.diff),
      model: typeof flags.model === 'string' ? flags.model : undefined,
      timeoutSec: flags.timeout ? Number(flags.timeout) : undefined,
      maxBytes: flags['max-bytes'] ? Number(flags['max-bytes']) : undefined,
      worktree: Boolean(flags.worktree),
      dryRun: Boolean(flags['dry-run']),
    });
    if (flags.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatFanoutMarkdown(report));
    }
    if (report.succeeded === 0) process.exitCode = 1;
    return;
  }

  if (command === 'init') {
    const res = installSkill({
      target: typeof flags.target === 'string' ? flags.target : 'all',
      global: Boolean(flags.global),
      cwd,
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`Installed /orc skill (${res.scope} scope -> ${res.baseDir}):`);
      for (const file of res.installed) {
        console.log(`  + ${file}`);
      }
    }
    return;
  }

  if (command === 'bench') {
    const results = await runBench();
    const format = typeof flags.format === 'string' ? flags.format : 'markdown';
    if (format === 'json') {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(formatBenchMarkdown(results));
    }
    return;
  }

  console.error(`Unknown command "${command}". Run "orcdeck --help" for usage.`);
  process.exitCode = 2;
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exitCode = err?.exitCode || 1;
});

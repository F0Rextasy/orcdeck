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

function printHelp() {
  console.log(`orcdeck v${pkg.version} - Harness-agnostic /orc multi-agent orchestration CLI

Usage:
  orcdeck detect [--json] [--cwd <dir>]
  orcdeck route "<task>" [--mode auto|review|debate|plan|implement|deploy] [--conductor <name>] [--worktree] [--json]
  orcdeck ask <worker> "<prompt>" [--mode read-only|write] [--model <id>] [--timeout <sec>] [--max-bytes <n>] [--worktree] [--dry-run] [--json]
  orcdeck fanout --workers <w1,w2,...> --prompt "<prompt>" [--mode read-only|review|debate|plan|write] [--diff] [--timeout <sec>] [--max-bytes <n>] [--worktree] [--dry-run] [--json]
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
    lines.push(`  ${info.available ? '[ok]  ' : '[--]  '} ${name.padEnd(10)} ${info.available ? info.path : 'not found'}`);
  }
  lines.push('', 'API Workers (.env / process.env, keys masked):');
  for (const [name, info] of Object.entries(d.apis)) {
    lines.push(
      `  ${info.available ? '[ok]  ' : '[--]  '} ${name.padEnd(10)} ${info.available ? `configured (${info.source})` : `missing ${info.envKey}`}`
    );
  }
  lines.push('', 'Deploy CLIs (confirmation-gated):');
  const deployAvail = Object.entries(d.deploy).filter(([, v]) => v.available);
  if (deployAvail.length === 0) {
    lines.push('  [--]   none detected');
  } else {
    for (const [name, info] of deployAvail) {
      lines.push(`  [ok]   ${name.padEnd(10)} ${info.path}`);
    }
  }
  lines.push(
    '',
    `Git: ${d.git.inGitRepo ? `branch=${d.git.branch}, dirty=${d.git.dirtyFilesCount}, worktree=supported` : 'not a git repository'}`
  );
  lines.push(
    `Summary: ${d.summary.cliCount} CLI(s), ${d.summary.apiCount} API(s), ${d.summary.deployCount} deploy CLI(s)`
  );
  return lines.join('\n');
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

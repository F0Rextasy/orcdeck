import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectEnvironment } from './detect.mjs';
import { runFanout } from './fanout.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PACKAGE_ROOT = path.resolve(__dirname, '..');

/**
 * Conservative BPE-like token estimator (~3.7 chars/token on mixed Markdown/JSON).
 * Clearly reported as an estimate alongside exact UTF-8 byte counts.
 */
function estimateTokens(text) {
  const bytes = Buffer.byteLength(text, 'utf8');
  return Math.ceil(bytes / 3.7);
}

/**
 * Representative JSON-RPC MCP tool definitions for an equivalent 5-provider
 * orchestration MCP server (ask_claude, ask_codex, ask_agy, ask_deepseek,
 * ask_openrouter, fanout_review, detect_env, route_task) loaded on every turn.
 */
const EQUIVALENT_MCP_SCHEMAS = JSON.stringify(
  {
    tools: [
      {
        name: 'orchestrate_detect',
        description: 'Detect locally installed coding agent CLIs, configured API provider keys from environment files, deployment CLIs, and Git repository worktree readiness.',
        inputSchema: {
          type: 'object',
          properties: {
            cwd: { type: 'string', description: 'Working directory to inspect for .env and git status.' },
            includeDeploy: { type: 'boolean', description: 'Include deployment CLIs such as vercel, wrangler, railway, flyctl, netlify, and gh.' },
          },
        },
      },
      {
        name: 'orchestrate_route',
        description: 'Determine optimal worker assignments and write-safety policies for a task across coding CLIs and API providers.',
        inputSchema: {
          type: 'object',
          required: ['task'],
          properties: {
            task: { type: 'string', description: 'User task description to classify and route.' },
            mode: { type: 'string', enum: ['auto', 'review', 'debate', 'plan', 'implement', 'deploy'] },
            conductor: { type: 'string', description: 'Currently active conductor harness to exclude from worker selection.' },
            worktree: { type: 'boolean', description: 'Whether isolated git worktrees may be used for parallel writers.' },
          },
        },
      },
      ...['claude', 'codex', 'agy', 'deepseek', 'openrouter'].map((p) => ({
        name: `ask_${p}`,
        description: `Invoke the ${p} worker with a prompt, strict timeout, output byte limit, and read-only or write execution policy.`,
        inputSchema: {
          type: 'object',
          required: ['prompt'],
          properties: {
            prompt: { type: 'string', description: 'Prompt text sent to the worker.' },
            mode: { type: 'string', enum: ['read-only', 'write'], default: 'read-only' },
            model: { type: 'string', description: 'Optional model identifier override for this call.' },
            timeoutSec: { type: 'number', description: 'Hard timeout in seconds before process termination.' },
            maxBytes: { type: 'number', description: 'UTF-8 safe maximum output byte budget.' },
            cwd: { type: 'string', description: 'Working directory for execution.' },
            worktree: { type: 'boolean', description: 'Run inside a dedicated git worktree when supported.' },
          },
        },
      })),
      {
        name: 'orchestrate_fanout',
        description: 'Execute multiple workers concurrently with optional git diff attachment, write-conflict guardrails, timeout enforcement, and aggregated Markdown or JSON synthesis output.',
        inputSchema: {
          type: 'object',
          required: ['workers', 'prompt'],
          properties: {
            workers: { type: 'array', items: { type: 'string' }, description: 'List of worker identifiers to invoke concurrently.' },
            prompt: { type: 'string', description: 'Shared prompt sent to every selected worker.' },
            mode: { type: 'string', enum: ['read-only', 'review', 'debate', 'plan', 'write'] },
            diff: { type: 'boolean', description: 'Attach truncated git diff HEAD to the prompt.' },
            timeoutSec: { type: 'number', description: 'Per-worker timeout in seconds.' },
            maxBytes: { type: 'number', description: 'Per-worker UTF-8 byte truncation limit.' },
            worktree: { type: 'boolean', description: 'Allow isolated parallel writers.' },
          },
        },
      },
    ],
  },
  null,
  2
);

function sumDirectoryBytes(dir) {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += sumDirectoryBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

/**
 * Run reproducible, zero-network local benchmarks for orcdeck.
 */
export async function runBench() {
  const skillPath = path.join(PACKAGE_ROOT, 'SKILL.md');
  const skillText = fs.existsSync(skillPath) ? fs.readFileSync(skillPath, 'utf8') : '';
  const skillBytes = Buffer.byteLength(skillText, 'utf8');
  const skillFrontmatterMatch = skillText.match(/^---\r?\n[\s\S]*?\r?\n---/);
  const idleMetadataBytes = skillFrontmatterMatch
    ? Buffer.byteLength(skillFrontmatterMatch[0], 'utf8')
    : 0;
  const mcpSchemaBytes = Buffer.byteLength(EQUIVALENT_MCP_SCHEMAS, 'utf8');

  const footprintBytes =
    sumDirectoryBytes(path.join(PACKAGE_ROOT, 'bin')) +
    sumDirectoryBytes(path.join(PACKAGE_ROOT, 'src')) +
    skillBytes;

  // Measure real detectEnvironment latency.
  const detectStart = performance.now();
  detectEnvironment({ cwd: PACKAGE_ROOT });
  const detectMs = Math.round((performance.now() - detectStart) * 10) / 10;

  // Measure real parallel fanout vs sequential execution using 3 local mock Node workers (120ms each).
  const tmpScript = path.join(os.tmpdir(), `orcdeck-bench-worker-${process.pid}-${Date.now()}.mjs`);
  fs.writeFileSync(
    tmpScript,
    'setTimeout(() => { process.stdout.write("bench-ok:" + process.argv[2]); }, 120);\n',
    'utf8'
  );

  const mockConfig = {
    timeoutSec: 10,
    maxBytes: 4096,
    models: {},
    routes: {},
    customWorkers: {
      w1: { type: 'cli', command: process.execPath, args: [tmpScript, 'w1'] },
      w2: { type: 'cli', command: process.execPath, args: [tmpScript, 'w2'] },
      w3: { type: 'cli', command: process.execPath, args: [tmpScript, 'w3'] },
    },
  };

  let parallelMs = 0;
  let sequentialMs = 0;
  try {
    const parStart = performance.now();
    await runFanout({
      workers: ['w1', 'w2', 'w3'],
      prompt: 'bench',
      mode: 'read-only',
      config: mockConfig,
    });
    parallelMs = Math.round(performance.now() - parStart);

    const seqStart = performance.now();
    for (const w of ['w1', 'w2', 'w3']) {
      await runFanout({
        workers: [w],
        prompt: 'bench',
        mode: 'read-only',
        config: mockConfig,
      });
    }
    sequentialMs = Math.round(performance.now() - seqStart);
  } finally {
    fs.rmSync(tmpScript, { force: true });
  }

  const speedup = parallelMs > 0 ? Math.round((sequentialMs / parallelMs) * 100) / 100 : 1;
  const idleSavingsPct =
    mcpSchemaBytes > 0
      ? Math.round(((mcpSchemaBytes - idleMetadataBytes) / mcpSchemaBytes) * 1000) / 10
      : 0;

  return {
    nodeVersion: process.version,
    platform: process.platform,
    runtimeDependencies: 0,
    footprintBytes,
    footprintKiB: Math.round((footprintBytes / 1024) * 10) / 10,
    idleMetadataBytes,
    idleMetadataEstTokens: estimateTokens(skillFrontmatterMatch ? skillFrontmatterMatch[0] : ''),
    fullSkillBytes: skillBytes,
    fullSkillEstTokens: estimateTokens(skillText),
    equivalentMcpBytes: mcpSchemaBytes,
    equivalentMcpEstTokens: estimateTokens(EQUIVALENT_MCP_SCHEMAS),
    idleContextSavingsPct: idleSavingsPct,
    detectMs,
    fanout3WorkersParallelMs: parallelMs,
    fanout3WorkersSequentialMs: sequentialMs,
    fanoutSpeedup: speedup,
  };
}

export function formatBenchMarkdown(b) {
  return [
    '| Metric | Equivalent 8-Tool MCP | `orcdeck` (`/orc` Skill) | Delta |',
    '|---|---:|---:|---:|',
    `| Idle context before \`/orc\` is called | ${b.equivalentMcpBytes.toLocaleString('en-US')} B (~${b.equivalentMcpEstTokens} tok) | ${b.idleMetadataBytes.toLocaleString('en-US')} B (~${b.idleMetadataEstTokens} tok) | **-${b.idleContextSavingsPct}%** |`,
    `| Full skill body loaded on demand | Always loaded | ${b.fullSkillBytes.toLocaleString('en-US')} B (~${b.fullSkillEstTokens} tok) | Progressive |`,
    `| Runtime npm dependencies | Varies | **${b.runtimeDependencies}** | Zero deps |`,
    `| Core footprint (\`bin/\` + \`src/\` + \`SKILL.md\`) | N/A | **${b.footprintKiB} KiB** (${b.footprintBytes.toLocaleString('en-US')} B) | Lightweight |`,
    `| Live \`detect\` scan latency (${b.platform}) | N/A | **${b.detectMs} ms** | Instant |`,
    `| 3-worker fanout (120 ms mock each) | ${b.fanout3WorkersSequentialMs} ms (sequential) | **${b.fanout3WorkersParallelMs} ms** (parallel) | **${b.fanoutSpeedup}x faster** |`,
  ].join('\n');
}

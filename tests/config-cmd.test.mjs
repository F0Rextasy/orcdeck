import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../src/env.mjs';
import { loadConfig } from '../src/config.mjs';
import { detectEnvironment } from '../src/detect.mjs';
import { routeTask } from '../src/router.mjs';
import { runFanout } from '../src/fanout.mjs';
import { runWorker } from '../src/workers.mjs';
import {
  addWorker,
  removeWorker,
  setDisabled,
  setKey,
  setModel,
  setRoute,
  showConfig,
} from '../src/config-cmd.mjs';

test('loadEnv merges 4 layers in exact precedence: global .env < project .env < .env.local < process.env', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-4layer-'));
  const homeDir = path.join(tmp, 'home');
  const projDir = path.join(tmp, 'proj');
  const globalEnvPath = path.join(homeDir, '.config', 'orcdeck', '.env');
  fs.mkdirSync(path.dirname(globalEnvPath), { recursive: true });
  fs.mkdirSync(projDir, { recursive: true });

  try {
    fs.writeFileSync(
      globalEnvPath,
      'OPENROUTER_API_KEY=sk-global-1111\nDEEPSEEK_API_KEY=sk-global-2222\nOPENAI_API_KEY=sk-global-3333\n'
    );
    fs.writeFileSync(
      path.join(projDir, '.env'),
      'DEEPSEEK_API_KEY=sk-proj-2222\nOPENAI_API_KEY=sk-proj-3333\n'
    );
    fs.writeFileSync(path.join(projDir, '.env.local'), 'OPENAI_API_KEY=sk-local-3333\n');

    const { values, sources } = loadEnv(
      projDir,
      { ANTHROPIC_API_KEY: 'sk-proc-4444' },
      { globalEnvPath }
    );

    assert.equal(values.OPENROUTER_API_KEY, 'sk-global-1111');
    assert.equal(sources.OPENROUTER_API_KEY, 'global (.config/orcdeck/.env)');
    assert.equal(values.DEEPSEEK_API_KEY, 'sk-proj-2222');
    assert.equal(sources.DEEPSEEK_API_KEY, '.env');
    assert.equal(values.OPENAI_API_KEY, 'sk-local-3333');
    assert.equal(sources.OPENAI_API_KEY, '.env.local');
    assert.equal(values.ANTHROPIC_API_KEY, 'sk-proc-4444');
    assert.equal(sources.ANTHROPIC_API_KEY, 'process.env');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('config mutations require explicit --global or --project scope', () => {
  assert.throws(
    () => setDisabled({ workers: ['codex'], disable: true }),
    (err) => err.exitCode === 2 && /--global.*--project/.test(err.message)
  );
  assert.throws(
    () => setKey({ target: 'openrouter', value: 'sk-12345678' }),
    (err) => err.exitCode === 2 && /--global.*--project/.test(err.message)
  );
});

test('orcdeck config set-key, add-worker, disable, set-route, and show work across global & project scopes without leaking secrets', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-cfgcmd-'));
  const homeDir = path.join(tmp, 'home');
  const projDir = path.join(tmp, 'proj');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(path.join(projDir, '.git'), { recursive: true });

  const secretSrc = path.join(tmp, 'secret.txt');
  fs.writeFileSync(secretSrc, 'OTHER=foo\nOPENROUTER_API_KEY=sk-or-secret-from-file-9999\n');

  try {
    // 1. Global key imported from file (never returned in result)
    const keyRes = setKey({
      target: 'openrouter',
      fromFile: secretSrc,
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    assert.equal(keyRes.scope, 'global');
    assert.equal(keyRes.key, 'OPENROUTER_API_KEY');
    assert.equal(JSON.stringify(keyRes).includes('sk-or-secret-from-file-9999'), false);

    // 2. Project key warns when .env is not in .gitignore
    const projKeyRes = setKey({
      target: 'deepseek',
      value: 'sk-ds-proj-secret-8888',
      scope: 'project',
      cwd: projDir,
      homeDir,
    });
    assert.equal(projKeyRes.gitignoreWarning, true);

    // 3. Disable codex & claude globally, then re-enable claude
    const disRes = setDisabled({
      workers: ['codex', 'claude'],
      disable: true,
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    assert.deepEqual(disRes.disabledWorkers, ['codex', 'claude']);

    const enRes = setDisabled({
      workers: ['claude'],
      disable: false,
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    assert.deepEqual(enRes.disabledWorkers, ['codex']);

    // Disable claude again for routing verification
    setDisabled({ workers: ['claude'], disable: true, scope: 'global', cwd: projDir, homeDir });

    // 4. Add two multi-model OpenRouter aliases + update model + set review route
    const w1 = addWorker({
      alias: 'or-claude',
      provider: 'openrouter',
      model: 'anthropic/claude-sonnet-5-5',
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    assert.equal(w1.worker.envKey, 'OPENROUTER_API_KEY');

    addWorker({
      alias: 'or-deepseek',
      provider: 'openrouter',
      model: 'deepseek/deepseek-v4-pro',
      scope: 'global',
      cwd: projDir,
      homeDir,
    });

    setModel({ worker: 'or-deepseek', model: 'deepseek/deepseek-flash', scope: 'global', cwd: projDir, homeDir });
    setRoute({
      mode: 'review',
      workers: ['or-claude', 'or-deepseek', 'deepseek'],
      scope: 'global',
      cwd: projDir,
      homeDir,
    });

    // 5. showConfig masks all secrets and reflects merged global + project state
    const shown = showConfig({ cwd: projDir, homeDir, baseEnv: {} });
    assert.equal(shown.keys.OPENROUTER_API_KEY.configured, true);
    assert.equal(shown.keys.OPENROUTER_API_KEY.source, 'global (.config/orcdeck/.env)');
    assert.equal(shown.keys.DEEPSEEK_API_KEY.configured, true);
    assert.equal(shown.keys.DEEPSEEK_API_KEY.source, '.env');
    assert.equal(shown.config.customWorkers['or-deepseek'].model, 'deepseek/deepseek-flash');
    assert.equal(JSON.stringify(shown).includes('sk-or-secret-from-file-9999'), false);
    assert.equal(JSON.stringify(shown).includes('sk-ds-proj-secret-8888'), false);

    // 6. detectEnvironment & routeTask exclude disabled CLIs and select custom aliases
    const detected = detectEnvironment({
      cwd: projDir,
      baseEnv: {},
      globalEnvPath: shown.paths.globalEnvPath,
      config: shown.config,
      resolveBinary: (name) => (name === 'codex' || name === 'claude' || name === 'agy' ? `/fake/${name}` : null),
      gitDetector: () => ({ inGitRepo: true, branch: 'main', dirtyFilesCount: 0, worktreeSupported: true }),
    });

    assert.equal(detected.clis.codex.disabled, true);
    assert.equal(detected.clis.claude.disabled, true);
    assert.equal(detected.custom['or-claude'].available, true);
    assert.equal(detected.custom['or-deepseek'].available, true);
    assert.equal(detected.summary.availableWorkers.includes('codex'), false);
    assert.equal(detected.summary.availableWorkers.includes('claude'), false);
    assert.equal(detected.summary.availableWorkers.includes('or-claude'), true);

    const plan = routeTask('review auth middleware', detected, shown.config, { conductor: 'agy' });
    assert.deepEqual(
      plan.workers.map((w) => w.name),
      ['or-claude', 'or-deepseek', 'deepseek']
    );

    // 7. removeWorker removes custom alias cleanly
    const rem = removeWorker({ alias: 'or-deepseek', scope: 'global', cwd: projDir, homeDir });
    assert.equal(rem.removed, true);
    const { config: reloaded } = loadConfig(projDir, {}, { homeDir });
    assert.equal(Boolean(reloaded.customWorkers['or-deepseek']), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('custom multi-model aliases configured via addWorker run concurrently in runFanout', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-alias-fanout-'));
  const homeDir = path.join(tmp, 'home');
  const projDir = path.join(tmp, 'proj');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(projDir, { recursive: true });

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => {
      body += c.toString('utf8');
    });
    req.on('end', () => {
      const parsed = JSON.parse(body || '{}');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: `reply-from:${parsed.model}` } }],
        })
      );
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const mockUrl = `http://127.0.0.1:${port}/chat/completions`;

  try {
    setKey({ target: 'openrouter', value: 'sk-or-test-key-123456', scope: 'global', cwd: projDir, homeDir });
    addWorker({
      alias: 'or-claude',
      provider: 'openrouter',
      model: 'anthropic/claude-sonnet-5-5',
      baseUrl: mockUrl,
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    addWorker({
      alias: 'or-deepseek',
      provider: 'openrouter',
      model: 'deepseek/deepseek-v4-pro',
      baseUrl: mockUrl,
      scope: 'global',
      cwd: projDir,
      homeDir,
    });

    const shown = showConfig({ cwd: projDir, homeDir, baseEnv: {} });
    const report = await runFanout({
      workers: ['or-claude', 'or-deepseek'],
      prompt: 'compare options',
      mode: 'debate',
      cwd: projDir,
      config: shown.config,
      baseEnv: {},
      globalEnvPath: shown.paths.globalEnvPath,
      recordHistory: false,
    });

    assert.equal(report.succeeded, 2);
    assert.equal(report.results.find((r) => r.worker === 'or-claude').output, 'reply-from:anthropic/claude-sonnet-5-5');
    assert.equal(report.results.find((r) => r.worker === 'or-deepseek').output, 'reply-from:deepseek/deepseek-v4-pro');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('per-CLI config.models and custom CLI workers (provider: cli) substitute {model} and reset cleanly', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-cli-model-'));
  const homeDir = path.join(tmp, 'home');
  const projDir = path.join(tmp, 'proj');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(projDir, { recursive: true });

  try {
    // 1. Set and apply model on built-in CLI worker (omp)
    const setRes = setModel({ worker: 'omp', model: 'claude-opus-5-5', scope: 'global', cwd: projDir, homeDir });
    assert.equal(setRes.model, 'claude-opus-5-5');
    assert.equal(setRes.cleared, false);

    let shown = showConfig({ cwd: projDir, homeDir, baseEnv: {} });
    const dryOmp = await runWorker('omp', 'hello', {
      dryRun: true,
      cwd: projDir,
      config: shown.config,
      baseEnv: {},
      resolveBinary: (name) => (name === 'omp' ? '/fake/omp' : null),
      recordHistory: false,
    });
    assert.equal(dryOmp.ok, true);
    assert.equal(dryOmp.model, 'claude-opus-5-5');
    assert.match(dryOmp.output, /--model=claude-opus-5-5/);

    // 2. Clear model back to CLI default
    const clearRes = setModel({ worker: 'omp', model: '', scope: 'global', cwd: projDir, homeDir });
    assert.equal(clearRes.cleared, true);
    assert.equal(clearRes.model, null);
    shown = showConfig({ cwd: projDir, homeDir, baseEnv: {} });
    assert.equal(shown.config.models.omp, undefined);

    // 3. Add custom CLI worker and verify {model} + {prompt} substitution in dry-run
    const added = addWorker({
      alias: 'aider-local',
      provider: 'cli',
      command: 'aider',
      args: '--model {model} --message {prompt}',
      model: 'gpt-6.2-sol',
      scope: 'global',
      cwd: projDir,
      homeDir,
    });
    assert.equal(added.worker.type, 'cli');
    assert.equal(added.worker.command, 'aider');
    assert.deepEqual(added.worker.args, ['--model', '{model}', '--message', '{prompt}']);

    shown = showConfig({ cwd: projDir, homeDir, baseEnv: {} });
    const dryCustom = await runWorker('aider-local', 'fix auth', {
      dryRun: true,
      cwd: projDir,
      config: shown.config,
      baseEnv: {},
      resolveBinary: (name) => (name === 'aider' ? '/fake/aider' : null),
      recordHistory: false,
    });
    assert.equal(dryCustom.ok, true);
    assert.equal(dryCustom.model, 'gpt-6.2-sol');
    assert.match(dryCustom.output, /\/fake\/aider --model gpt-6\.2-sol --message fix auth/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

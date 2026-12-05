import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { buildCliSpec } from '../src/workers.mjs';
import { fetchProviderModels, recommendModels } from '../src/models.mjs';
import { runDoctor } from '../src/doctor.mjs';
import { appendHistory, readHistory } from '../src/history.mjs';
import { startPanelServer } from '../src/panel.mjs';

test('buildCliSpec supports all 9 coding agent CLIs including omp, omo, pi, and hermes', () => {
  const omp = buildCliSpec('omp', 'fix bug', { model: 'claude-sonnet-5-5' });
  assert.equal(omp.binary, 'omp');
  assert.deepEqual(omp.args, ['--mode=text', '-p', '--model=claude-sonnet-5-5', 'fix bug']);

  const omo = buildCliSpec('omo', 'review code', { model: 'openai/gpt-6.2-sol' });
  assert.equal(omo.binary, 'omo');
  assert.deepEqual(omo.args, ['run', '--no-timestamp', '-m', 'openai/gpt-6.2-sol', 'review code']);

  const pi = buildCliSpec('pi', 'plan api', { model: 'deepseek-v4-pro' });
  assert.equal(pi.binary, 'pi');
  assert.deepEqual(pi.args, ['--mode', 'text', '-p', '--model', 'deepseek-v4-pro', 'plan api']);

  const hermes = buildCliSpec('hermes', 'audit auth', { model: 'claude-opus-5-5' });
  assert.equal(hermes.binary, 'hermes');
  assert.deepEqual(hermes.args, ['chat', '-q', 'audit auth', '--model', 'claude-opus-5-5']);
});

test('fetchProviderModels discovers OpenAI /v1/models and Ollama /api/tags and recommends diverse families', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [
            { id: 'claude-opus-5-5', owned_by: 'anthropic' },
            { id: 'gpt-6.2-sol', owned_by: 'openai' },
            { id: 'deepseek-v4-pro', owned_by: 'deepseek' },
            { id: 'gemini-4-hydrogen', owned_by: 'google' },
          ],
        })
      );
      return;
    }
    if (req.url === '/api/tags') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          models: [
            { name: 'qwen3:32b', details: { family: 'qwen' } },
            { name: 'deepseek-v4-flash', details: { family: 'deepseek' } },
          ],
        })
      );
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const res = await fetchProviderModels({
      provider: '9router',
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'sk-test-router-key-1234',
      globalEnvPath: null,
    });
    assert.equal(res.ok, true);
    assert.equal(res.count, 4);
    assert.equal(res.recommended.architect, 'claude-opus-5-5');
    assert.equal(res.recommended.fast, 'gemini-4-hydrogen');
    assert.equal(res.recommended.review.length, 3);

    const ollamaRes = await fetchProviderModels({
      provider: 'ollama',
      baseEnv: { OLLAMA_HOST: `http://127.0.0.1:${port}` },
      globalEnvPath: null,
    });
    assert.equal(ollamaRes.ok, true);
    assert.equal(ollamaRes.count, 2);

    const rec = recommendModels(['gpt-6.2-astra', 'claude-sonnet-5-5', 'deepseek-flash']);
    assert.equal(rec.architect, 'gpt-6.2-astra');
    assert.equal(rec.fast, 'deepseek-flash');
  } finally {
    server.close();
  }
});

test('appendHistory and readHistory record sanitized metadata without prompts or secrets', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-hist-'));
  const historyPath = path.join(tmp, 'history.jsonl');
  try {
    appendHistory(
      {
        kind: 'fanout',
        mode: 'review',
        workers: ['r-claude', 'r-gpt'],
        models: ['claude-sonnet-5-5', 'gpt-6.2-sol'],
        succeeded: 2,
        failed: 0,
        durationMs: 215,
        prompt: 'SHOULD_NEVER_BE_STORED',
      },
      { historyPath }
    );
    const raw = fs.readFileSync(historyPath, 'utf8');
    assert.equal(raw.includes('SHOULD_NEVER_BE_STORED'), false);

    const entries = readHistory({ historyPath, limit: 10 });
    assert.equal(entries.length, 1);
    assert.equal(entries[0].mode, 'review');
    assert.deepEqual(entries[0].models, ['claude-sonnet-5-5', 'gpt-6.2-sol']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runDoctor and startPanelServer work end-to-end with token auth, accessible HTML, and API routes', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-panel-'));
  const homeDir = path.join(tmp, 'home');
  const projDir = path.join(tmp, 'proj');
  const historyPath = path.join(tmp, 'history.jsonl');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(projDir, { recursive: true });

  // Local mock 9router server supporting both /v1/models and /v1/chat/completions
  const routerServer = http.createServer((req, res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [
            { id: 'claude-sonnet-5-5', owned_by: 'anthropic' },
            { id: 'gpt-6.2-sol', owned_by: 'openai' },
          ],
        })
      );
      return;
    }
    let body = '';
    req.on('data', (c) => {
      body += c.toString('utf8');
    });
    req.on('end', () => {
      const parsed = JSON.parse(body || '{}');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: `panel-ok:${parsed.model}` } }],
        })
      );
    });
  });

  await new Promise((resolve) => routerServer.listen(0, '127.0.0.1', resolve));
  const { port: routerPort } = routerServer.address();

  const panel = await startPanelServer({
    port: 0,
    cwd: projDir,
    homeDir,
    historyPath,
    baseEnv: {
      N9ROUTER_API_KEY: 'sk-panel-secret-test-9999',
      N9ROUTER_BASE_URL: `http://127.0.0.1:${routerPort}/v1/chat/completions`,
    },
    resolveBinary: (name) => (name === 'omp' ? '/fake/omp' : null),
    gitDetector: () => ({ inGitRepo: true, branch: 'main', dirtyFilesCount: 0, worktreeSupported: true }),
    cliProbe: () => ({ ok: true, version: 'omp v19.4.4', error: null }),
  });

  try {
    // 1. Unauthorized requests are rejected with 401
    const unauthHtml = await fetch(`http://127.0.0.1:${panel.port}/`);
    assert.equal(unauthHtml.status, 401);
    const unauthApi = await fetch(`http://127.0.0.1:${panel.port}/api/state`);
    assert.equal(unauthApi.status, 401);

    // 2. Authorized HTML contains Modern Web Guidance dark-mode + a11y + form landmarks
    const htmlRes = await fetch(panel.url);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /<meta name="color-scheme" content="dark light"/);
    assert.match(html, /<main id="content"/);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /<label for="keyValue">/);

    const headers = {
      'content-type': 'application/json',
      'x-orcdeck-token': panel.token,
    };

    // 3. State never leaks secret values
    const stateRes = await fetch(`http://127.0.0.1:${panel.port}/api/state`, { headers });
    assert.equal(stateRes.status, 200);
    const stateText = await stateRes.text();
    assert.equal(stateText.includes('sk-panel-secret-test-9999'), false);

    // 4. Fetch live models via panel API
    const modelsRes = await fetch(`http://127.0.0.1:${panel.port}/api/models`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider: '9router' }),
    });
    const modelsJson = await modelsRes.json();
    assert.equal(modelsJson.ok, true);
    assert.equal(modelsJson.count, 2);

    // 5. Add a custom worker via panel API and run fanout
    const addRes = await fetch(`http://127.0.0.1:${panel.port}/api/config/worker`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'add',
        alias: 'r-gpt',
        provider: '9router',
        model: 'gpt-6.2-sol',
        baseUrl: `http://127.0.0.1:${routerPort}/v1/chat/completions`,
        scope: 'global',
      }),
    });
    assert.equal(addRes.status, 200);

    const fanRes = await fetch(`http://127.0.0.1:${panel.port}/api/fanout`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        workers: ['r-gpt'],
        mode: 'review',
        prompt: 'check this',
      }),
    });
    const fanJson = await fanRes.json();
    assert.equal(fanJson.succeeded, 1);
    assert.equal(fanJson.results[0].output, 'panel-ok:gpt-6.2-sol');

    // 5b. Set per-CLI model and register a custom CLI via panel API
    const modelRes = await fetch(`http://127.0.0.1:${panel.port}/api/config/model`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ worker: 'omp', model: 'claude-opus-5-5', scope: 'global' }),
    });
    assert.equal(modelRes.status, 200);
    const modelJson = await modelRes.json();
    assert.equal(modelJson.model, 'claude-opus-5-5');

    const cliAddRes = await fetch(`http://127.0.0.1:${panel.port}/api/config/worker`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'add',
        alias: 'my-aider',
        provider: 'cli',
        command: 'aider',
        args: '--model {model} --message {prompt}',
        model: 'gpt-6.2-sol',
        scope: 'global',
      }),
    });
    assert.equal(cliAddRes.status, 200);
    const cliAddJson = await cliAddRes.json();
    assert.equal(cliAddJson.worker.type, 'cli');
    assert.equal(cliAddJson.worker.command, 'aider');

    // 6. Doctor report works via API and directly
    const docRes = await fetch(`http://127.0.0.1:${panel.port}/api/doctor`, { headers });
    const docJson = await docRes.json();
    assert.equal(docJson.ok, true);

    const directDoc = await runDoctor({
      cwd: projDir,
      baseEnv: {
        N9ROUTER_API_KEY: 'sk-panel-secret-test-9999',
        N9ROUTER_BASE_URL: `http://127.0.0.1:${routerPort}/v1/chat/completions`,
      },
      globalConfigPath: null,
      globalEnvPath: null,
      resolveBinary: (name) => (name === 'omp' ? '/fake/omp' : null),
      cliProbe: () => ({ ok: true, version: 'omp v19.4.4', error: null }),
    });
    assert.equal(directDoc.ok, true);
  } finally {
    await panel.close();
    routerServer.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

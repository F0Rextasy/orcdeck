import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { runWorker, truncateUtf8 } from '../src/workers.mjs';
import { formatFanoutMarkdown, runFanout } from '../src/fanout.mjs';

test('truncateUtf8 safely cuts multi-byte Turkish, CJK, and emoji strings without corruption', () => {
  const sample = 'Türkçe karakterler: ğüşöçıİĞÜŞÖÇ · 中文测试 · 🚀🎯';
  const res = truncateUtf8(sample, 24);
  assert.equal(res.truncated, true);
  assert.equal(res.text.includes('\uFFFD'), false);
  assert.match(res.text, /\.\.\.\[truncated to \d+ of \d+ bytes\]$/);
});

test('runWorker enforces ORC_DEPTH recursion guard', async () => {
  await assert.rejects(
    () =>
      runWorker('deepseek', 'hello', {
        baseEnv: { ORC_DEPTH: '2' },
        dryRun: true,
      }),
    (err) => err.exitCode === 2 && /Recursion guard/.test(err.message)
  );
});

test('runFanout refuses concurrent write workers without --worktree', async () => {
  await assert.rejects(
    () =>
      runFanout({
        workers: ['codex', 'agy'],
        prompt: 'edit files',
        mode: 'write',
        worktree: false,
        dryRun: true,
      }),
    (err) => err.exitCode === 2 && /Write-safety guard/.test(err.message)
  );
});

test('runFanout executes mock CLI + local HTTP API workers concurrently, handles timeouts, and redacts secrets', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-fanout-'));
  const fastScript = path.join(tmpDir, 'fast-worker.mjs');
  const slowScript = path.join(tmpDir, 'slow-worker.mjs');

  fs.writeFileSync(
    fastScript,
    'setTimeout(() => { process.stdout.write("cli-reply: ğüşöçı " + process.env.ORC_DEPTH); }, 80);\n'
  );
  fs.writeFileSync(
    slowScript,
    'setTimeout(() => { process.stdout.write("too-late"); }, 5000);\n'
  );

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (req.url === '/openai') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: 'api-reply echoing secret sk-mock-super-secret-key-98765',
                },
              },
            ],
          })
        );
        return;
      }
      if (req.url === '/anthropic') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            content: [{ type: 'text', text: 'anthropic-reply-ok' }],
          })
        );
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const config = {
      timeoutSec: 5,
      maxBytes: 4096,
      models: {},
      routes: {},
      customWorkers: {
        mockcli: { type: 'cli', command: process.execPath, args: [fastScript] },
        slowcli: { type: 'cli', command: process.execPath, args: [slowScript] },
        mockopenai: {
          type: 'openai-compatible',
          baseUrl: `http://127.0.0.1:${port}/openai`,
          envKey: 'MOCK_API_KEY',
          model: 'mock-model',
        },
        mockanthropic: {
          type: 'anthropic',
          baseUrl: `http://127.0.0.1:${port}/anthropic`,
          envKey: 'MOCK_API_KEY',
          model: 'mock-claude',
        },
      },
    };

    const report = await runFanout({
      workers: ['mockcli', 'mockopenai', 'mockanthropic'],
      prompt: 'review diff',
      mode: 'review',
      config,
      baseEnv: { MOCK_API_KEY: 'sk-mock-super-secret-key-98765' },
      recordHistory: false,
    });

    assert.equal(report.succeeded, 3);
    assert.equal(report.failed, 0);

    const cliRes = report.results.find((r) => r.worker === 'mockcli');
    assert.match(cliRes.output, /cli-reply: ğüşöçı 1/);

    const openaiRes = report.results.find((r) => r.worker === 'mockopenai');
    assert.equal(openaiRes.output.includes('sk-mock-super-secret-key-98765'), false);
    assert.equal(openaiRes.output.includes('[REDACTED]'), true);

    const anthRes = report.results.find((r) => r.worker === 'mockanthropic');
    assert.equal(anthRes.output, 'anthropic-reply-ok');

    const md = formatFanoutMarkdown(report);
    assert.match(md, /# orcdeck fanout \(review\)/);

    // Timeout verification
    const timedOutRes = await runWorker('slowcli', 'wait', {
      config,
      timeoutSec: 0.3,
      baseEnv: {},
    });
    assert.equal(timedOutRes.ok, false);
    assert.equal(timedOutRes.exitCode, 124);
    assert.match(timedOutRes.error, /Timed out/);

    // Non-existent command returns structured error instead of throwing
    const missingRes = await runWorker('missingcli', 'hi', {
      config: {
        ...config,
        customWorkers: {
          missingcli: { type: 'cli', command: path.join(tmpDir, 'does-not-exist-bin'), args: [] },
        },
      },
      baseEnv: {},
    });
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.exitCode, 1);

    // On Windows, verify a real custom .cmd wrapper executes cleanly without EINVAL
    if (process.platform === 'win32') {
      const cmdFile = path.join(tmpDir, 'custom-wrapper.cmd');
      fs.writeFileSync(
        cmdFile,
        `@ECHO off\r\nSET ORC_WRAPPER_TEST=yes\r\n"${process.execPath}" -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write('wrapped:'+process.env.ORC_WRAPPER_TEST+':'+d.trim()))"\r\n`
      );
      const cmdRes = await runWorker('claude', 'hello-stdin', {
        resolveBinary: () => cmdFile,
        timeoutSec: 5,
        baseEnv: process.env,
      });
      assert.equal(cmdRes.ok, true, cmdRes.error);
      assert.equal(cmdRes.output, 'wrapped:yes:hello-stdin');
    }
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

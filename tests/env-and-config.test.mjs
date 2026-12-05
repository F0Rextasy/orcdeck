import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectSecretValues, loadEnv, parseDotEnv, redactSecrets } from '../src/env.mjs';
import { loadConfig } from '../src/config.mjs';

test('parseDotEnv handles quotes, export prefix, comments, and CRLF', () => {
  const raw = [
    '# comment line',
    'DEEPSEEK_API_KEY="sk-deepseek-secret-123456"',
    "export OPENROUTER_API_KEY='sk-or-secret-999999'",
    'PLAIN_VAL=hello # trailing comment',
    'EMPTY_VAL=',
  ].join('\r\n');

  const parsed = parseDotEnv(raw);
  assert.equal(parsed.DEEPSEEK_API_KEY, 'sk-deepseek-secret-123456');
  assert.equal(parsed.OPENROUTER_API_KEY, 'sk-or-secret-999999');
  assert.equal(parsed.PLAIN_VAL, 'hello');
  assert.equal(parsed.EMPTY_VAL, '');
});

test('loadEnv merges .env < .env.local < process.env and redactSecrets masks keys', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-env-'));
  try {
    fs.writeFileSync(path.join(dir, '.env'), 'DEEPSEEK_API_KEY=sk-from-dotenv-1111\nOPENAI_API_KEY=sk-from-dotenv-2222\n');
    fs.writeFileSync(path.join(dir, '.env.local'), 'DEEPSEEK_API_KEY=sk-from-local-3333\n');

    const { values, sources } = loadEnv(
      dir,
      {
        OPENAI_API_KEY: 'sk-from-process-4444',
      },
      { globalEnvPath: null }
    );

    assert.equal(values.DEEPSEEK_API_KEY, 'sk-from-local-3333');
    assert.equal(sources.DEEPSEEK_API_KEY, '.env.local');
    assert.equal(values.OPENAI_API_KEY, 'sk-from-process-4444');
    assert.equal(sources.OPENAI_API_KEY, 'process.env');

    const secrets = collectSecretValues(values);
    const leaked = `Failed with sk-from-local-3333 and sk-from-process-4444`;
    const clean = redactSecrets(leaked, secrets);
    assert.equal(clean, 'Failed with [REDACTED] and [REDACTED]');
    assert.equal(clean.includes('sk-from-local-3333'), false);
    assert.equal(clean.includes('sk-from-process-4444'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('loadConfig applies project orc.config.json and env model overrides', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-cfg-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'orc.config.json'),
      JSON.stringify({
        timeoutSec: 45,
        models: { deepseek: 'deepseek-reasoner' },
        routes: { review: ['deepseek', 'codex'] },
      })
    );

    const { config, loadedFrom } = loadConfig(
      dir,
      {
        ORC_OPENROUTER_MODEL: 'google/gemini-4-neon',
      },
      { globalConfigPath: null }
    );

    assert.equal(config.timeoutSec, 45);
    assert.equal(config.models.deepseek, 'deepseek-reasoner');
    assert.equal(config.models.openrouter, 'google/gemini-4-neon');
    assert.deepEqual(config.routes.review, ['deepseek', 'codex']);
    assert.ok(loadedFrom.some((p) => p.endsWith('orc.config.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

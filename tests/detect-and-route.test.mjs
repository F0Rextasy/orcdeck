import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectEnvironment, resolveSpawnTarget } from '../src/detect.mjs';
import { DEFAULT_CONFIG } from '../src/config.mjs';
import { inferMode, routeTask } from '../src/router.mjs';

test('detectEnvironment discovers mocked CLIs and masks API secrets completely', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-det-'));
  try {
    fs.writeFileSync(path.join(dir, '.env'), 'DEEPSEEK_API_KEY=sk-top-secret-never-print\n');

    const detected = detectEnvironment({
      cwd: dir,
      baseEnv: {},
      globalEnvPath: null,
      resolveBinary: (name) => (name === 'codex' || name === 'gh' ? `/fake/bin/${name}` : null),
      gitDetector: () => ({ inGitRepo: true, branch: 'main', dirtyFilesCount: 2, worktreeSupported: true }),
    });

    assert.equal(detected.clis.codex.available, true);
    assert.equal(detected.clis.claude.available, false);
    assert.equal(detected.apis.deepseek.available, true);
    assert.equal(detected.apis.deepseek.source, '.env');
    assert.equal(detected.deploy.gh.available, true);
    assert.deepEqual(detected.summary.availableWorkers, ['codex', 'deepseek']);

    // Ensure raw secret value never appears anywhere in serialized output.
    const serialized = JSON.stringify(detected);
    assert.equal(serialized.includes('sk-top-secret-never-print'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveSpawnTarget handles Windows npm .js shims, .exe shims, and custom .cmd wrappers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-shim-'));
  try {
    // 1. Plain npm JS shim (codex / gemini style)
    const entryJs = path.join(dir, 'node_modules', 'fake-cli', 'bin.mjs');
    fs.mkdirSync(path.dirname(entryJs), { recursive: true });
    fs.writeFileSync(entryJs, 'console.log("ok");\n');

    const jsShim = path.join(dir, 'fake-cli.cmd');
    fs.writeFileSync(
      jsShim,
      `@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\fake-cli\\bin.mjs" %*\r\n`
    );

    const jsTarget = resolveSpawnTarget(jsShim, 'win32');
    assert.equal(jsTarget.viaNodeShim, true);
    assert.equal(jsTarget.command, process.execPath);
    assert.deepEqual(jsTarget.prefixArgs, [entryJs]);

    // 2. Plain npm EXE shim (opencode style)
    const entryExe = path.join(dir, 'node_modules', 'opencode-ai', 'bin', 'opencode.exe');
    fs.mkdirSync(path.dirname(entryExe), { recursive: true });
    fs.writeFileSync(entryExe, 'MZ');

    const exeShim = path.join(dir, 'opencode.cmd');
    fs.writeFileSync(
      exeShim,
      `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%dp0%\\node_modules\\opencode-ai\\bin\\opencode.exe" %*\r\n`
    );

    const exeTarget = resolveSpawnTarget(exeShim, 'win32');
    assert.equal(exeTarget.viaExeShim, true);
    assert.equal(exeTarget.command, entryExe);
    assert.deepEqual(exeTarget.prefixArgs, []);

    // 3. Custom .cmd wrapper with SET env vars (claude.cmd style)
    const customCmd = path.join(dir, 'claude.cmd');
    fs.writeFileSync(
      customCmd,
      `@ECHO off\r\nSET CUSTOM_BRIDGE=1\r\n"%~dp0\\node_modules\\opencode-ai\\bin\\opencode.exe" %*\r\n`
    );

    const cmdTarget = resolveSpawnTarget(customCmd, 'win32');
    assert.equal(cmdTarget.viaCmdWrapper, true);
    assert.deepEqual(cmdTarget.prefixArgs, ['/d', '/s', '/c', customCmd]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('routeTask classifies modes, enforces single-writer safety, and gates deploy', () => {
  assert.equal(inferMode('review auth middleware diff'), 'review');
  assert.equal(inferMode('debate postgres vs sqlite tradeoffs'), 'debate');
  assert.equal(inferMode('deploy api to production'), 'deploy');
  assert.equal(inferMode('plan migration steps'), 'plan');
  assert.equal(inferMode('add dark mode toggle'), 'implement');

  const detected = {
    summary: {
      availableWorkers: ['claude', 'codex', 'agy', 'deepseek'],
      availableDeploy: ['wrangler', 'gh'],
    },
  };

  const reviewPlan = routeTask('review auth PR', detected, DEFAULT_CONFIG, { conductor: 'claude' });
  assert.equal(reviewPlan.mode, 'review');
  assert.equal(reviewPlan.writeSafety, 'read-only-parallel');
  assert.equal(reviewPlan.parallel, true);
  assert.ok(reviewPlan.workers.every((w) => w.mode === 'read-only' && w.name !== 'claude'));

  const implPlan = routeTask('build billing endpoint', detected, DEFAULT_CONFIG, { conductor: 'claude' });
  assert.equal(implPlan.mode, 'implement');
  assert.equal(implPlan.writeSafety, 'single-writer');
  const writers = implPlan.workers.filter((w) => w.mode === 'write');
  assert.equal(writers.length, 1);

  const deployPlan = routeTask('deploy worker', detected, DEFAULT_CONFIG, { conductor: 'claude' });
  assert.equal(deployPlan.mode, 'deploy');
  assert.equal(deployPlan.requiresConfirmation, true);
  assert.deepEqual(deployPlan.deployTargets, ['wrangler', 'gh']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installSkill } from '../src/install.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const EXPECTED_READMES = [
  'README.md',
  'docs/i18n/README.tr.md',
  'docs/i18n/README.zh-CN.md',
  'docs/i18n/README.es.md',
  'docs/i18n/README.de.md',
  'docs/i18n/README.fr.md',
  'docs/i18n/README.ja.md',
  'docs/i18n/README.ko.md',
  'docs/i18n/README.pt-BR.md',
  'docs/i18n/README.ru.md',
];

test('installSkill installs SKILL.md and Claude command idempotently into a temp project', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orcdeck-init-'));
  try {
    const res1 = installSkill({ target: 'all', global: false, cwd: dir });
    assert.equal(res1.installed.length, 5);
    assert.ok(fs.existsSync(path.join(dir, '.claude', 'skills', 'orc', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(dir, '.claude', 'commands', 'orc.md')));
    assert.ok(fs.existsSync(path.join(dir, '.agents', 'skills', 'orc', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(dir, '.codex', 'skills', 'orc', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(dir, '.opencode', 'skills', 'orc', 'SKILL.md')));

    // Idempotent second run
    const res2 = installSkill({ target: 'all', global: false, cwd: dir });
    assert.equal(res2.installed.length, 5);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SKILL.md has valid frontmatter, parity with skills/orc/SKILL.md, and zero em dashes', () => {
  const rootSkill = fs.readFileSync(path.join(REPO_ROOT, 'SKILL.md'), 'utf8');
  const nestedSkill = fs.readFileSync(path.join(REPO_ROOT, 'skills', 'orc', 'SKILL.md'), 'utf8');

  assert.equal(rootSkill, nestedSkill);
  assert.match(rootSkill, /^---\r?\n[\s\S]*?name:\s*orc\r?\n[\s\S]*?license:\s*MIT\r?\n---/);
  assert.equal(rootSkill.includes('\u2014'), false, 'SKILL.md must not contain em dashes');
});

test('All 10 language READMEs exist, have valid relative links, contain zero em dashes, and use current 2026 model names', () => {
  const staleModels = ['claude-sonnet-4-20250514', 'gpt-4.1-mini', 'gemini-2.5-flash'];
  for (const relPath of [...EXPECTED_READMES, 'SKILL.md', 'orc.config.example.json']) {
    const fullPath = path.join(REPO_ROOT, relPath);
    assert.ok(fs.existsSync(fullPath), `Missing file: ${relPath}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(content.includes('\u2014'), false, `${relPath} must not contain em dashes`);
    for (const stale of staleModels) {
      assert.equal(content.includes(stale), false, `${relPath} must not reference stale model "${stale}"`);
    }

    if (relPath.endsWith('.md')) {
      const linkRe = /\]\((?!https?:\/\/|#|mailto:)([^)]+)\)/g;
      let match;
      while ((match = linkRe.exec(content)) !== null) {
        const target = match[1].split('#')[0];
        if (!target) continue;
        const resolved = path.resolve(path.dirname(fullPath), target);
        assert.ok(fs.existsSync(resolved), `Broken relative link "${target}" in ${relPath}`);
      }
    }
  }
});

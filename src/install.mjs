import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PACKAGE_ROOT = path.resolve(__dirname, '..');

function copyFileEnsuringDir(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

/**
 * Install the /orc skill (and Claude Code slash command) into target agent folders.
 */
export function installSkill(options = {}) {
  const target = options.target || 'all';
  const scope = options.global ? 'global' : 'project';
  const baseDir = scope === 'global' ? os.homedir() : (options.cwd || process.cwd());

  const skillSrc = path.join(PACKAGE_ROOT, 'SKILL.md');
  const claudeCmdSrc = path.join(PACKAGE_ROOT, 'templates', 'claude-command-orc.md');

  if (!fs.existsSync(skillSrc)) {
    throw new Error(`Missing source SKILL.md at ${skillSrc}`);
  }

  const targets =
    target === 'all'
      ? ['claude', 'agy', 'codex', 'opencode']
      : [target];

  const installed = [];

  for (const t of targets) {
    if (t === 'claude') {
      const skillDest = path.join(baseDir, '.claude', 'skills', 'orc', 'SKILL.md');
      copyFileEnsuringDir(skillSrc, skillDest);
      installed.push(skillDest);

      if (fs.existsSync(claudeCmdSrc)) {
        const cmdDest = path.join(baseDir, '.claude', 'commands', 'orc.md');
        copyFileEnsuringDir(claudeCmdSrc, cmdDest);
        installed.push(cmdDest);
      }
    } else if (t === 'agy') {
      const skillDest =
        scope === 'global'
          ? path.join(baseDir, '.gemini', 'config', 'skills', 'orc', 'SKILL.md')
          : path.join(baseDir, '.agents', 'skills', 'orc', 'SKILL.md');
      copyFileEnsuringDir(skillSrc, skillDest);
      installed.push(skillDest);
    } else if (t === 'codex') {
      const skillDest = path.join(baseDir, '.codex', 'skills', 'orc', 'SKILL.md');
      copyFileEnsuringDir(skillSrc, skillDest);
      installed.push(skillDest);
    } else if (t === 'opencode') {
      const skillDest = path.join(baseDir, '.opencode', 'skills', 'orc', 'SKILL.md');
      copyFileEnsuringDir(skillSrc, skillDest);
      installed.push(skillDest);
    } else {
      const err = new Error(`Unsupported init target "${t}". Use claude, agy, codex, opencode, or all.`);
      err.exitCode = 2;
      throw err;
    }
  }

  return {
    scope,
    baseDir,
    targets,
    installed,
  };
}

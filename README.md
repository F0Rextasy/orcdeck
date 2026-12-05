<p align="center">
  <img src="assets/logo.svg" alt="orcdeck concert-hall conducting score logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orchestrate every coding agent CLI and LLM API on your machine with one <code>/orc</code> command, zero MCP servers, and zero runtime dependencies.</strong>
</p>

<p align="center">
  <a href="https://github.com/F0Rextasy/orcdeck/actions/workflows/ci.yml"><img src="https://github.com/F0Rextasy/orcdeck/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white" alt="Node.js 20+" />
  <a href="https://t.me/BigBull_App"><img src="https://img.shields.io/badge/Telegram-Community-26A5E4?logo=telegram&logoColor=white" alt="Telegram Community" /></a>
  <a href="https://kreosus.com/f0rextasy"><img src="https://img.shields.io/badge/Kreosus-Support-E91E63" alt="Support on Kreosus" /></a>
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="docs/i18n/README.tr.md">Türkçe</a> ·
  <a href="docs/i18n/README.zh-CN.md">简体中文</a> ·
  <a href="docs/i18n/README.es.md">Español</a> ·
  <a href="docs/i18n/README.de.md">Deutsch</a> ·
  <a href="docs/i18n/README.fr.md">Français</a> ·
  <a href="docs/i18n/README.ja.md">日本語</a> ·
  <a href="docs/i18n/README.ko.md">한국어</a> ·
  <a href="docs/i18n/README.pt-BR.md">Português</a> ·
  <a href="docs/i18n/README.ru.md">Русский</a>
</p>

---

## Why `orcdeck`?

Most multi-agent setups hardcode one conductor, require maintaining background MCP servers, or let two CLI agents overwrite the same working tree simultaneously.

`orcdeck` replaces that with a **harness-agnostic `/orc` Skill (`SKILL.md`)** and a **61 KiB zero-dependency Node.js CLI**:

- **Any harness can conduct:** Invoke `/orc` from Claude Code, Antigravity (`agy`), Codex CLI, or OpenCode. The active harness conducts; every other installed CLI or `.env` API key becomes a worker automatically.
- **Auto-discovery (`detect`):** Scans `PATH` for local CLIs (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) and checks `.env` / `process.env` without ever printing a secret.
- **Write-safety by default:** Parallel workers run strictly `read-only` unless `--worktree` isolation is requested. `orcdeck fanout` refuses concurrent write workers on the same working tree with exit code `2`.
- **Safe Windows + POSIX execution:** Resolves Windows npm `.cmd` shims to their underlying Node entrypoints and spawns with `shell: false`, avoiding cmd.exe quoting bugs and command injection.
- **Guardrails built in:** Hard timeouts, UTF-8 safe `--max-bytes` truncation, `ORC_DEPTH` recursion blocking, automatic `[REDACTED]` secret scrubbing, and confirmation-gated deploys.

## Architecture

![orcdeck orchestration pipeline](assets/architecture.svg)

## Real Measured Footprint & Benchmark

Reproducible offline anywhere via `node bin/orcdeck.mjs bench --format markdown` (measured on Windows 11, Node.js `v24.14.0`):

| Metric | Equivalent 8-Tool MCP | `orcdeck` (`/orc` Skill) | Delta |
|---|---:|---:|---:|
| Idle context before `/orc` is called | 9,882 B (~2,671 tok) | 435 B (~118 tok) | **-95.6%** |
| Full skill body loaded on demand | Always loaded | 3,620 B (~979 tok) | Progressive |
| Runtime npm dependencies | Varies | **0** | Zero deps |
| Core footprint (`bin/` + `src/` + `SKILL.md`) | N/A | **60.6 KiB** (62,031 B) | Lightweight |
| Live `detect` scan latency (`win32`) | N/A | **138.5 ms** | Fast local scan |
| 3-worker fanout (120 ms mock each) | 577 ms (sequential) | **225 ms** (parallel) | **2.56x faster** |

## Live `orcdeck detect` Output

```text
orcdeck v0.1.0 · environment scan (win32, Node v24.14.0)
cwd: C:\Users\Extasy\Desktop\projeler\orcdeck

CLI Workers:
  [ok]   claude     C:\Users\Extasy\AppData\Roaming\npm\claude.cmd
  [ok]   codex      C:\Users\Extasy\AppData\Roaming\npm\codex.cmd
  [ok]   agy        C:\Users\Extasy\AppData\Local\agy\bin\agy.exe
  [ok]   gemini     C:\Users\Extasy\AppData\Roaming\npm\gemini.cmd
  [ok]   opencode   C:\Users\Extasy\AppData\Roaming\npm\opencode.cmd

API Workers (.env / process.env, keys masked):
  [--]   deepseek   missing DEEPSEEK_API_KEY
  [--]   openrouter missing OPENROUTER_API_KEY
  [--]   openai     missing OPENAI_API_KEY
  [--]   anthropic  missing ANTHROPIC_API_KEY
  [ok]   gemini-api configured (process.env)
  [--]   ollama     missing OLLAMA_HOST

Deploy CLIs (confirmation-gated):
  [ok]   gh         C:\Program Files\GitHub CLI\gh.exe

Summary: 5 CLI(s), 1 API(s), 1 deploy CLI(s)
```

## Quick Start (30 Seconds)

```bash
# 1. Install the /orc skill across Claude Code, Antigravity, Codex, and OpenCode
npx skills add F0Rextasy/orcdeck

# Or install directly via orcdeck's built-in installer (project or --global)
npx orcdeck init --target all --project

# 2. Check which CLIs and API keys orcdeck sees on your machine
npx orcdeck detect

# 3. Run a parallel read-only diff review across your installed workers
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Find bugs, edge cases, and security issues."
```

## `/orc` Slash Command Modes

| Command | Mode | What Happens |
|---|---|---|
| `/orc <task>` | `auto` | Detects available workers, classifies intent, assigns a single writer or parallel read-only reviewers, and synthesizes |
| `/orc review [focus]` | `review` | Runs 2-3 workers in parallel (`read-only`) against `git diff HEAD` |
| `/orc debate <topic>` | `debate` | Collects independent architecture opinions in parallel and synthesizes trade-offs |
| `/orc plan <task>` | `plan` | Builds a multi-perspective plan before modifying any files |
| `/orc deploy [target]` | `deploy` | Lists detected deploy CLIs and waits for explicit user confirmation |

## CLI Reference

| Command | Purpose |
|---|---|
| `orcdeck detect [--json]` | Scans installed CLIs, masked `.env` API keys, deploy tools, and Git worktree support |
| `orcdeck route "<task>" [--mode ...] [--conductor <name>] [--json]` | Deterministic zero-token worker plan enforcing single-writer / read-only safety |
| `orcdeck ask <worker> "<prompt>" [--mode read-only\|write] [--model <id>] [--timeout <sec>] [--max-bytes <n>] [--dry-run]` | Runs one CLI or API worker with timeout, UTF-8 byte cap, and secret redaction |
| `orcdeck fanout --workers w1,w2 --prompt "<text>" [--mode review\|debate\|plan\|write] [--diff] [--worktree] [--dry-run]` | Executes multiple workers concurrently and outputs Markdown or JSON |
| `orcdeck init [--target claude\|agy\|codex\|opencode\|all] [--project\|--global]` | Installs `SKILL.md` and `.claude/commands/orc.md` idempotently |
| `orcdeck bench [--format markdown\|json]` | Runs the offline reproducible context, footprint, and concurrency benchmark |

## Supported Workers

| Category | Workers | Auth / Config | Write Mode |
|---|---|---|---|
| **Coding CLIs** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Uses your existing local CLI login | Single writer or `--worktree` |
| **Direct APIs** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local`, or `process.env` | Read-only (analysis, review, debate) |
| **Deploy CLIs** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Local CLI login | Confirmation-gated only |

## Optional Configuration (`orc.config.json`)

`orcdeck` works with zero configuration. Add an optional [`orc.config.example.json`](orc.config.example.json) as `orc.config.json` in your project root (or `~/.config/orcdeck/config.json`) to override default models, timeouts, or routing order:

```json
{
  "timeoutSec": 90,
  "maxBytes": 16384,
  "confirmDeploy": true,
  "models": {
    "deepseek": "deepseek-chat",
    "openrouter": "anthropic/claude-sonnet-4"
  },
  "routes": {
    "review": ["codex", "deepseek", "agy", "openrouter"],
    "debate": ["claude", "codex", "agy", "openrouter"],
    "implement": ["codex", "claude", "agy", "opencode"]
  }
}
```

## Who Is This NOT For?

- **GUI-only clients without shell access** (such as plain web chat interfaces): `orcdeck` relies on a terminal-capable conductor harness.
- **Enterprise multi-tenant workflow engines:** If you need durable state machines, audit databases, or RBAC queues across cloud workers, use Temporal or a dedicated orchestration server instead.
- **Single-model minimalists:** If you only ever use one coding agent and never want cross-model review or delegation, you do not need an orchestration layer.

## Community & Support

- **Telegram Community:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Support on Kreosus:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## License

[MIT](LICENSE)

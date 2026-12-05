<p align="center">
  <img src="assets/logo.svg" alt="orcdeck concert-hall conducting score logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orchestrate 9 coding agent CLIs and any LLM router/API from one <code>/orc</code> command or a zero-dependency local web panel, with zero MCP servers.</strong>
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

Most multi-agent setups hardcode one conductor, require maintaining background MCP servers, force manual JSON editing, or let two CLI agents overwrite the same working tree simultaneously.

`orcdeck` replaces that with a **harness-agnostic `/orc` Skill (`SKILL.md`)**, a **194.5 KiB zero-dependency Node.js CLI**, and a **built-in loopback web control panel (`orcdeck panel`)**:

- **Any harness can conduct:** Invoke `/orc` from Claude Code, Antigravity (`agy`), Codex, OpenCode, OMP, OMO, Pi, or Hermes. The active harness conducts; every other enabled CLI or API/router becomes a worker automatically.
- **Conversational setup (`/orc setup`) + Local Control Panel (`orcdeck panel`):** Tell the agent which models, routers, and keys to use (choosing **Global** `~/.config/orcdeck/` or **Project** `./orc.config.json` + `./.env`), or inspect live orchestration routes, assign per-CLI/API models, toggle workers, and add custom CLIs/routers from the authenticated `127.0.0.1` web panel.
- **Live router model discovery (`orcdeck models`):** Queries `/v1/models` on `9router`, `OpenRouter`, `DeepSeek`, `OpenAI`, `Ollama`, or any custom `--base-url` so you pick real available models instead of guessing model IDs.
- **Write-safety & health guardrails:** Parallel workers run strictly `read-only` unless `--worktree` is passed, `orcdeck doctor` verifies real CLI/API readiness, Windows npm `.cmd`/`.exe` shims resolve safely with `shell: false`, and secrets are always masked to `[REDACTED]`.

## Architecture

![orcdeck orchestration pipeline](assets/architecture.svg)

## Local Control Panel (`orcdeck panel`)

Launch a zero-dependency, token-authenticated `127.0.0.1` admin panel to visualize live `/orc` pipelines, monitor auto-refreshing local telemetry, assign models per CLI/API, toggle workers, and add API keys, router aliases, or custom CLIs:

![orcdeck Control Panel Overview Dark](assets/panel-dark.png)

<details>
<summary>View Light Theme &amp; Workers / Routers Configuration</summary>

![orcdeck Control Panel Overview Light](assets/panel-light.png)

![orcdeck Control Panel Workers and Routers](assets/panel-workers-dark.png)

</details>

## Real Measured Footprint & Benchmark

Reproducible offline anywhere via `node bin/orcdeck.mjs bench --format markdown` (measured on Windows 11, Node.js `v24.14.0`):

| Metric | Equivalent 8-Tool MCP | `orcdeck` (`/orc` Skill + Panel) | Delta |
|---|---:|---:|---:|
| Idle context before `/orc` is called | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Full skill body loaded on demand | Always loaded | 5,756 B (~1,556 tok) | Progressive |
| Runtime npm dependencies | Varies | **0** | Zero deps |
| Core footprint (`bin/` + `src/` + `SKILL.md`) | N/A | **194.5 KiB** (199,162 B) | Lightweight |
| Live `detect` scan latency (`win32`) | N/A | **255.9 ms** | Fast local scan |
| 3-worker fanout (120 ms mock each) | 608 ms (sequential) | **238 ms** (parallel) | **2.55x faster** |

## Quick Start (30 Seconds)

```bash
# 1. Install the /orc skill across Claude Code, Antigravity, Codex, and OpenCode
npx skills add F0Rextasy/orcdeck

# Or install directly via orcdeck's built-in installer (project or --global)
npx orcdeck init --target all --global

# 2. Launch the zero-dependency local web control panel (127.0.0.1)
orcdeck panel

# 3. Or configure via CLI / chat (/orc setup) using Global or Project scope
orcdeck config disable codex,claude --global
orcdeck config set-key 9router --from-file ./keys.env --global
orcdeck models 9router
orcdeck config add-worker r-claude --provider 9router --model claude-sonnet-5-5 --global
orcdeck config add-worker r-gpt --provider 9router --model gpt-6.2-sol --global
orcdeck config add-worker r-deepseek --provider 9router --model deepseek-v4-pro --global

# 4. Run a parallel read-only diff review across diverse model families
orcdeck fanout --workers r-claude,r-gpt,r-deepseek --mode review --diff --prompt "Find bugs, edge cases, and security issues."
```

## `/orc` Slash Command Modes

| Command | Mode | What Happens |
|---|---|---|
| `/orc setup [instructions]` | `setup` | Configures sub-agents, disabled CLIs, routes, and API keys (`--global` or `--project`) |
| `/orc panel` | `panel` | Opens the authenticated local `127.0.0.1` web control panel |
| `/orc <task>` | `auto` | Detects available workers, classifies intent, assigns a single writer or parallel reviewers, and synthesizes |
| `/orc review [focus]` | `review` | Runs 2-3 diverse workers in parallel (`read-only`) against `git diff HEAD` |
| `/orc debate <topic>` | `debate` | Collects independent architecture opinions in parallel and synthesizes trade-offs |
| `/orc plan <task>` | `plan` | Builds a multi-perspective plan before modifying any files |
| `/orc fix <error>` | `fix` | Diagnoses bugs across workers and applies a verified single-writer fix |
| `/orc deploy [target]` | `deploy` | Lists detected deploy CLIs and waits for explicit user confirmation |

## CLI Reference

| Command | Purpose |
|---|---|
| `orcdeck detect [--json]` | Scans 9 coding CLIs, masked global/project `.env` APIs, custom aliases, deploy CLIs, and Git worktree readiness |
| `orcdeck doctor [--json]` | Probes active CLIs (`--version`) and checks live API/router endpoint health |
| `orcdeck models [provider] [--base-url <url>] [--json]` | Fetches live `/v1/models` (or Ollama `/api/tags`) and recommends diverse role assignments |
| `orcdeck panel [--port <n>] [--no-open]` | Starts the zero-dependency authenticated `127.0.0.1` web control panel |
| `orcdeck config <show\|set-key\|set-model\|set-route\|add-worker\|remove-worker\|disable\|enable>` | Manages `--global` (`~/.config/orcdeck/`) or `--project` (`./orc.config.json` + `./.env`) settings deterministically |
| `orcdeck route "<task>" [--mode ...] [--conductor <name>] [--json]` | Deterministic zero-token worker plan enforcing single-writer / read-only safety |
| `orcdeck ask <worker> "<prompt>" [--mode read-only\|write] [--model <id>] [--timeout <sec>]` | Runs one CLI or API worker with timeout, UTF-8 byte cap, and secret redaction |
| `orcdeck fanout --workers w1,w2 --prompt "<text>" [--mode ...] [--diff] [--worktree]` | Executes multiple workers concurrently and outputs Markdown or JSON |
| `orcdeck history [--limit <n>] [--json]` | Shows sanitized run timings from `~/.config/orcdeck/history.jsonl` (zero prompts/secrets) |
| `orcdeck bench [--format markdown\|json]` | Runs the offline reproducible context, footprint, and concurrency benchmark |

## Supported Workers

| Category | Workers | Auth / Config | Write Mode |
|---|---|---|---|
| **9 Coding CLIs** | `claude`, `codex`, `agy`, `gemini`, `opencode`, `omp`, `omo`, `pi`, `hermes` | Uses your existing local CLI login | Single writer or `--worktree` |
| **Routers & Direct APIs** | `9router`, `openrouter`, `deepseek`, `openai`, `anthropic`, `gemini-api`, `ollama` | Global `~/.config/orcdeck/.env`, `./.env`, or `process.env` | Read-only (analysis, review, debate, plan) |
| **Deploy CLIs** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Local CLI login | Confirmation-gated only |

## Optional Configuration (`orc.config.json`)

`orcdeck` works with zero configuration, or via `/orc setup` / `orcdeck panel`. Example [`orc.config.example.json`](orc.config.example.json) using current 2026 model IDs:

```json
{
  "timeoutSec": 90,
  "maxBytes": 16384,
  "confirmDeploy": true,
  "disabledWorkers": [],
  "models": {
    "deepseek": "deepseek-v4-pro",
    "openrouter": "anthropic/claude-sonnet-5-5",
    "9router": "claude-sonnet-5-5",
    "openai": "gpt-6.2-sol",
    "anthropic": "claude-sonnet-5-5",
    "gemini-api": "gemini-3.5-flash-lite"
  },
  "routes": {
    "review": ["omp", "codex", "deepseek", "agy", "openrouter", "9router"],
    "debate": ["claude", "codex", "agy", "omp", "openrouter", "9router"],
    "implement": ["omp", "opencode", "omo", "codex", "claude", "agy", "pi", "hermes"],
    "fix": ["omp", "codex", "claude", "agy", "opencode", "deepseek"]
  }
}
```

## Who Is This NOT For?

- **GUI-only clients without shell access** (such as plain web chat interfaces): `orcdeck` relies on a terminal-capable conductor harness or local terminal.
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

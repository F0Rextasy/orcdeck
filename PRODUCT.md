# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Solo developers and AI-native software engineers who run `/orc` inside their coding agent (Antigravity, Claude Code, Codex, OpenCode, OMP, OMO, Pi, Hermes) and want a clean, familiar local admin panel (`orcdeck panel`) to configure workers, connect routers, visualize active routing pipelines, and monitor live run telemetry.

## Product Purpose

`orcdeck panel` is a **Visual Orchestration Flow, Live Activity Monitor, and Settings Control Panel** (NOT a duplicate prompt/chat UI). Developers issue `/orc <task>` inside their IDE/terminal and use the panel to:
1. See the exact live routing flow for every `/orc` command (`review`, `debate`, `plan`, `implement`, `fix`, `deploy`) and edit routes inline.
2. Watch live run telemetry auto-refresh from `~/.config/orcdeck/history.jsonl` (workers, status, exact millisecond latency).
3. Manage all 9 coding CLIs with modern toggle switches, save Global or Project API keys, fetch live `/v1/models` from `9router` / `OpenRouter` / `Ollama`, add multi-model aliases, and test connections via `Doctor` or 1-click `Test` ping.

## Positioning

Zero-MCP, zero-runtime-dependency multi-agent orchestration (`0` npm runtime deps, `-94.6%` idle context vs an equivalent 8-tool MCP server, `2.56x` parallel 3-worker fanout speedup) with built-in write-safety, safe Windows shim spawning (`shell: false`), live `/v1/models` router discovery, and automatic `[REDACTED]` secret scrubbing.

## Operating Context

- Kept open beside a dark IDE/terminal (**dark-first**, with full crisp light mode support and manual toggle).
- Served locally on `127.0.0.1` with a 256-bit `timingSafeEqual` session token.
- Shares Global (`~/.config/orcdeck/`) and Project (`./orc.config.json` + `./.env`) storage with the `/orc` skill.

## Capabilities and Constraints

- Single-file zero-dependency HTML/CSS/JS served by `src/panel.mjs` on Node.js 20+ (no external frontend bundler or npm runtime dependencies).
- Real backend endpoints: `/api/state` (with computed `routesPlan`), `/api/doctor`, `/api/ping`, `/api/models`, `/api/config/disable`, `/api/config/key`, `/api/config/worker`, `/api/config/route`, `/api/fanout`, `/api/history`.

## Brand Commitments

- Product name: `orcdeck` · primary slash command: `/orc`.
- Standing visual preference (pinned by user): *"popüler admin paneller gibi"* — clean, polished modern developer admin dashboard standard (Vercel / Supabase / shadcn craft level).

## Evidence on Hand

- Automated test suite: `npm test` (21/21 pass).
- Reproducible offline benchmark: `node bin/orcdeck.mjs bench --format markdown`.
- Real live `gemini-api` (`gemini-3.5-flash-lite`) responses and local CLI detection (`7` CLIs on author machine).
- Absences not to fabricate: no fake user counts, no customer logos, no fabricated statistics.

## Product Principles

1. **Zero overlap with IDE chat:** Prompting happens in `/orc` inside the IDE; the panel owns visual flow, live monitoring, and effortless configuration.
2. **Familiar modern admin clarity:** KPI stat strip, visual pipeline map, auto-refreshing activity table, and toggle-switch settings.
3. **Zero-dependency longevity:** Single self-contained Node.js file with zero external packages.
4. **Safety by construction:** Single-writer / `--worktree` guardrails, confirmation-gated deploy, and masked secret storage.

## Accessibility & Inclusion

- WCAG AA contrast (`>= 4.5:1` body text) in both dark and light themes.
- Full keyboard navigation, visible `:focus-visible`, semantic landmarks, `role="switch"` toggles, explicit `<label for>`, and `aria-live="polite"` status updates.

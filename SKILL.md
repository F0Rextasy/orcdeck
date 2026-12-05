---
name: orc
description: >-
  Orchestrate multiple coding agent CLIs (claude, codex, agy, gemini, opencode, omp, omo, pi,
  hermes) and API/router providers (9router, OpenRouter, DeepSeek, OpenAI, Anthropic, Gemini API,
  Ollama) from any conductor harness without MCP server overhead. Use when the user invokes /orc,
  /orc setup, /orc panel, /orc review, /orc debate, /orc plan, /orc fix, /orc deploy, or asks to
  configure sub-agents, discover router models, delegate, fan out, or cross-check a coding task.
license: MIT
---

# /orc · Multi-Agent Orchestration Playbook

You are the **conductor** for this session (whether running in Claude Code, Antigravity, Codex, OpenCode, OMP, OMO, Pi, or Hermes). Use `orcdeck` to configure workers conversationally or via the local web control panel, discover live router models, route tasks safely, and synthesize worker outputs into one verified result.

## Quick Modes

| Invocation | Mode | Behavior |
|---|---|---|
| `/orc setup [instructions]` | `setup` | Configure sub-agents, models, disabled CLIs, routes, and API keys (`--global` or `--project`) |
| `/orc panel` | `panel` | Launch the zero-dependency local web control panel (`orcdeck panel`, loopback `127.0.0.1`) |
| `/orc <task>` | `auto` | Auto-detect workers, classify task, delegate cleanly, and verify |
| `/orc review [focus]` | `review` | Parallel read-only code review across 2-3 diverse workers with `--diff` |
| `/orc debate <topic>` | `debate` | Parallel independent architecture opinions synthesized by conductor |
| `/orc plan <task>` | `plan` | Multi-perspective implementation plan before touching files |
| `/orc fix <error>` | `fix` | Diagnose bugs across workers and apply a verified single-writer fix |
| `/orc deploy [target]` | `deploy` | Inspect detected deploy CLIs and wait for explicit user approval |

## Conversational Setup (`/orc setup`)

When the user invokes `/orc setup` or asks in natural language to configure sub-agents, models, routes, or API keys:

1. **Choose scope first (2 options):** If the user did not specify scope, ask one short question:
   - **Global (`--global`)**: saves to `~/.config/orcdeck/config.json` and `~/.config/orcdeck/.env` (works across all projects).
   - **Project (`--project`)**: saves to `./orc.config.json` and `./.env` (overrides global for this project only).
2. **Discover live router models before choosing model IDs (never guess model names):**
   ```bash
   orcdeck models 9router --json
   orcdeck models openrouter --json
   ```
3. **Apply changes via deterministic `orcdeck config` commands:**
   ```bash
   # Disable CLIs the user does not have accounts for
   orcdeck config disable codex,claude --global

   # Store an API key securely (from a local file without pasting into chat, or from value/stdin)
   orcdeck config set-key 9router --from-file <path> --global

   # Add named multi-model workers behind one router key (current 2026 model IDs)
   orcdeck config add-worker r-claude --provider 9router --model claude-sonnet-5-5 --global
   orcdeck config add-worker r-gpt --provider 9router --model gpt-6.2-sol --global
   orcdeck config add-worker r-deepseek --provider 9router --model deepseek-v4-pro --global

   # Set route order and verify health
   orcdeck config set-route review r-claude,r-gpt,r-deepseek --global
   orcdeck doctor
   ```
4. **Verify and summarize:** Run `orcdeck detect` and `orcdeck config show` so the user sees the active worker pool (with all keys masked). Never echo any API key back in chat.

## Task Execution Procedure

1. **Discover available workers once per session:**
   ```bash
   orcdeck detect --json
   ```
2. **Route the task deterministically (0 extra tokens):**
   ```bash
   orcdeck route "<task>" --conductor <your-harness> --json
   ```
3. **Execute workers safely:**
   - **Parallel read-only review (with current git diff):**
     ```bash
     orcdeck fanout --workers r-claude,r-gpt,r-deepseek --mode review --diff --prompt "Review this diff for bugs, security flaws, and regressions."
     ```
   - **Parallel architecture debate:**
     ```bash
     orcdeck fanout --workers r-claude,r-gpt,gemini-api --mode debate --prompt "<topic>"
     ```
   - **Single implementation worker (any of the 9 CLIs: `omp`, `opencode`, `omo`, `codex`, `claude`, `agy`, `pi`, `hermes`, `gemini`):**
     ```bash
     orcdeck ask omp "<focused implementation spec>" --mode write
     ```
   - **Parallel isolated writers (only when tasks touch independent modules in a Git repo):**
     ```bash
     orcdeck fanout --workers omp,codex --mode write --worktree --prompt "<spec>"
     ```
4. **Synthesize and verify as conductor:**
   - Compare agreements and disagreements across workers. Do not blindly paste raw dumps.
   - Verify any code changes by running the project's real test or build commands before reporting completion.

## Non-Negotiable Safety Rules

1. **No concurrent write collisions:** Never run more than one write-mode worker on the same working tree unless `--worktree` isolation is enabled. `orcdeck fanout` enforces this with exit code `2`.
2. **No secret leakage:** Never read, echo, or paste `.env` API keys into prompts or replies. `orcdeck` loads `.env` in memory and redacts secrets automatically.
3. **No unapproved deploys:** Never execute `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, or `gh release` commands without explicit user confirmation first.
4. **No recursive `/orc` loops:** Never instruct a spawned worker to invoke `/orc` again (`ORC_DEPTH` guards against runaway recursion).
5. **Graceful degradation:** If no external CLIs or API keys are configured, tell the user what `orcdeck detect` found, offer `/orc setup` or `orcdeck panel`, and handle the task directly without failing.

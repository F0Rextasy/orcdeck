---
name: orc
description: >-
  Orchestrate multiple coding agent CLIs (claude, codex, agy, gemini, opencode) and API
  providers (DeepSeek, OpenRouter, OpenAI, Anthropic, Gemini API, Ollama) from any conductor
  harness without MCP server overhead. Use when the user invokes /orc, /orc review,
  /orc debate, /orc plan, /orc deploy, or asks to delegate, fan out, or cross-check a coding
  task across multiple models.
license: MIT
---

# /orc · Multi-Agent Orchestration Playbook

You are the **conductor** for this session (whether running in Claude Code, Antigravity, Codex, or OpenCode). Use `orcdeck` to discover local workers, route tasks safely, and synthesize worker outputs into one verified result.

## Quick Modes

| Invocation | Mode | Behavior |
|---|---|---|
| `/orc <task>` | `auto` | Auto-detect workers, classify task, delegate cleanly, and verify |
| `/orc review [focus]` | `review` | Parallel read-only code review across 2-3 workers with `--diff` |
| `/orc debate <topic>` | `debate` | Parallel independent architecture opinions synthesized by conductor |
| `/orc plan <task>` | `plan` | Multi-perspective implementation plan before touching files |
| `/orc deploy [target]` | `deploy` | Inspect detected deploy CLIs and wait for explicit user approval |

## Step-by-Step Procedure

1. **Discover available workers once per session:**
   ```bash
   npx orcdeck detect --json
   ```
   (If running from a local clone or installed package, `orcdeck detect --json` or `node <repo>/bin/orcdeck.mjs detect --json` works identically.)

2. **Route the task deterministically (0 extra tokens):**
   ```bash
   orcdeck route "<task>" --conductor <your-harness> --json
   ```
   Pass `--mode review|debate|plan|implement|deploy` when the user specified a mode explicitly.

3. **Execute workers safely:**
   - **Parallel read-only review (with current git diff):**
     ```bash
     orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Review this diff for bugs, security flaws, and regressions."
     ```
   - **Parallel architecture debate:**
     ```bash
     orcdeck fanout --workers claude,codex,openrouter --mode debate --prompt "<topic>"
     ```
   - **Single implementation worker:**
     ```bash
     orcdeck ask codex "<focused implementation spec>" --mode write
     ```
   - **Parallel isolated writers (only when tasks touch independent modules in a Git repo):**
     ```bash
     orcdeck fanout --workers codex,agy --mode write --worktree --prompt "<spec>"
     ```

4. **Synthesize and verify as conductor:**
   - Compare agreements and disagreements across workers. Do not blindly paste raw dumps.
   - Verify any code changes by running the project's real test or build commands before reporting completion.

## Non-Negotiable Safety Rules

1. **No concurrent write collisions:** Never run more than one write-mode worker on the same working tree unless `--worktree` isolation is enabled. `orcdeck fanout` enforces this with exit code `2`.
2. **No secret leakage:** Never read, echo, or paste `.env` API keys into prompts or replies. `orcdeck` loads `.env` in memory and redacts secrets automatically.
3. **No unapproved deploys:** Never execute `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, or `gh release` commands without explicit user confirmation first.
4. **No recursive `/orc` loops:** Never instruct a spawned worker to invoke `/orc` again (`ORC_DEPTH` guards against runaway recursion).
5. **Graceful degradation:** If no external CLIs or API keys are configured, tell the user what `orcdeck detect` found and handle the task directly without failing.

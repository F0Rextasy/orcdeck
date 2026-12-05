---
description: Orchestrate or configure local agent CLIs and router/API models via orcdeck (/orc [setup|panel|review|debate|plan|fix|deploy] <task>)
---

Activate the `orc` skill (`SKILL.md`) for this request: $ARGUMENTS

- If the user asks to open the visual control panel (`/orc panel`): run `orcdeck panel` and share the local `127.0.0.1` URL.
- If the user asks to configure sub-agents, models, disabled CLIs, routes, or API keys (`/orc setup ...`): ask whether to save **Global (`--global`)** or **Project (`--project`)** if unspecified, inspect live router models via `orcdeck models <provider>`, run `orcdeck config ...` without echoing keys, and verify with `orcdeck doctor`.
- Otherwise:
  1. Run `orcdeck detect --json` to discover active (non-disabled) CLI, API, and custom workers.
  2. Run `orcdeck route "$ARGUMENTS" --conductor claude --json` to select the safest worker plan.
  3. Execute read-only parallel workers with `orcdeck fanout` or a single writer with `orcdeck ask`.
  4. Never run parallel write workers on the same working tree without `--worktree`, never expose `.env` secrets, and never run deploy commands without explicit user confirmation.
  5. Synthesize all worker outputs and verify results before answering.

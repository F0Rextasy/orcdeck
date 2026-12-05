---
description: Orchestrate local agent CLIs and API models via orcdeck (/orc [review|debate|plan|deploy] <task>)
---

Activate the `orc` skill (`SKILL.md`) for this task: $ARGUMENTS

1. Run `orcdeck detect --json` (or `npx orcdeck detect --json`) to discover available CLI and API workers.
2. Run `orcdeck route "$ARGUMENTS" --conductor claude --json` to select the safest worker plan.
3. Execute read-only parallel workers with `orcdeck fanout` or a single writer with `orcdeck ask`.
4. Never run parallel write workers on the same working tree without `--worktree`, never expose `.env` secrets, and never run deploy commands without explicit user confirmation.
5. Synthesize all worker outputs and verify results before answering.

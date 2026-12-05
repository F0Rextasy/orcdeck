# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in `orcdeck` (for example secret leakage, shell injection, or unintended command execution), please open a private security advisory on GitHub at https://github.com/F0Rextasy/orcdeck/security/advisories/new rather than posting exploit details publicly.

## Security Guarantees

- `.env` and `.env.local` secrets are loaded in memory only for outbound API calls and are never printed by `detect`, `route`, `ask`, `fanout`, or `bench`.
- All detected secret values (length >= 8) are redacted to `[REDACTED]` before any output or error message is emitted.
- Child CLI processes are spawned with `shell: false` (resolving Windows npm `.cmd` shims to their underlying Node entrypoints or piping prompts via `stdin`) to prevent shell interpolation.
- `ORC_DEPTH` guards against recursive `/orc` invocation loops.
- `orcdeck` refuses to run more than one write-capable CLI worker against the same working tree unless `--worktree` isolation is explicitly requested.
- Deploy targets are detected only and never executed without explicit user confirmation.

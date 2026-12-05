# Contributing to orcdeck

Contributions are welcome. `orcdeck` stays intentionally small, zero-dependency, and cross-platform (Node.js 20+ on Windows, macOS, and Linux).

## Local Development

```bash
git clone https://github.com/F0Rextasy/orcdeck.git
cd orcdeck
npm test
node bin/orcdeck.mjs detect
node bin/orcdeck.mjs bench --format markdown
```

## Guidelines

- Keep runtime dependencies at **0** (`package.json` should not add external runtime packages).
- Every new worker adapter or routing rule must include deterministic unit/integration tests under `tests/`.
- Never log or print raw `.env` secret values.
- Keep `README.md` and `docs/i18n/README.*.md` links passing `npm test`.

# Changelog

## 0.2.0 - 2026-12-06

- Expanded coding CLI support to 9 harnesses (`claude`, `codex`, `agy`, `gemini`, `opencode`, `omp`, `omo`, `pi`, `hermes`) plus custom external CLI workers (`--provider cli`).
- Added `orcdeck panel`: zero-dependency, token-authenticated `127.0.0.1` Modern Developer Admin Studio with Visual Orchestration Flow Map, Live Activity Monitor, per-CLI/API model selectors, toggle switches, Doctor diagnostics, and 3-tab `Add & Connect` (`API Key` | `Add Model` | `Add CLI`).
- Added `orcdeck config` (`show`, `set-key`, `set-model`, `set-route`, `add-worker`, `remove-worker`, `disable`, `enable`) with explicit `--global` (`~/.config/orcdeck/`) and `--project` scopes and 4-layer `.env` precedence.
- Added `9router` support, live `/v1/models` & Ollama `/api/tags` discovery (`orcdeck models`), `orcdeck doctor` health probes, sanitized run history (`orcdeck history`), and current late-2026 default model IDs.
- Fixed Windows `.cmd`/`.exe` shim resolution (`resolveSpawnTarget`) and added per-CLI `config.models[worker]` override support in `runWorker`.

## 0.1.0 - 2026-12-05

- Initial release of `orcdeck` and the `/orc` harness-agnostic orchestration skill.
- Zero-dependency Node.js 20+ CLI (`detect`, `route`, `ask`, `fanout`, `init`, `bench`).
- Cross-platform support for CLI workers (`claude`, `codex`, `agy`, `gemini`, `opencode`) and API workers (`deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama`).
- Write-safety guard, `ORC_DEPTH` recursion protection, UTF-8 safe `--max-bytes` truncation, and automatic secret redaction.
- 10-language README documentation (`en`, `tr`, `zh-CN`, `es`, `de`, `fr`, `ja`, `ko`, `pt-BR`, `ru`).

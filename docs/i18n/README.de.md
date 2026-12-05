<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orchestriere alle Coding-Agent-CLIs und LLM-APIs auf deinem Rechner mit einem <code>/orc</code>-Befehl, ohne MCP-Server und mit null Laufzeit-Abhängigkeiten.</strong>
</p>

<p align="center">
  <a href="https://github.com/F0Rextasy/orcdeck/actions/workflows/ci.yml"><img src="https://github.com/F0Rextasy/orcdeck/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white" alt="Node.js 20+" />
  <a href="https://t.me/BigBull_App"><img src="https://img.shields.io/badge/Telegram-Community-26A5E4?logo=telegram&logoColor=white" alt="Telegram Community" /></a>
  <a href="https://kreosus.com/f0rextasy"><img src="https://img.shields.io/badge/Kreosus-Support-E91E63" alt="Support on Kreosus" /></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="./README.tr.md">Türkçe</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <strong>Deutsch</strong> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## Warum `orcdeck`?

Die meisten Multi-Agent-Setups sind fest an einen einzelnen Dirigenten gebunden, verlangen laufende MCP-Server im Hintergrund oder lassen zwei CLI-Agenten gleichzeitig dieselben Dateien überschreiben.

`orcdeck` ersetzt das durch einen **Harness-unabhängigen `/orc`-Skill (`SKILL.md`)** und eine **134 KiB Node.js-CLI ohne Abhängigkeiten**:

- **Jeder Agent kann dirigieren:** Starte `/orc` aus Claude Code, Antigravity (`agy`), Codex CLI oder OpenCode. Der aktive Agent dirigiert; alle übrigen installierten CLIs und `.env`-API-Schlüssel werden automatisch als Worker eingebunden.
- **Automatische Erkennung (`detect`):** Durchsucht `PATH` nach lokalen CLIs (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) sowie `.env` / `process.env`, ohne jemals einen Schlüssel auszugeben.
- **Schreibschutz standardmäßig:** Parallele Worker laufen strikt `read-only`, sofern kein `--worktree` aktiviert ist. `orcdeck fanout` blockiert parallele Schreib-Worker im selben Verzeichnis mit Exit-Code `2`.
- **Sichere Ausführung auf Windows & POSIX:** Löst Windows-npm-`.cmd`-Shims direkt auf ihren Node-Einstiegspunkt auf und startet Prozesse mit `shell: false`.
- **Eingebaute Schutzmechanismen:** Feste Timeouts, UTF-8-sicheres `--max-bytes`-Kürzen, `ORC_DEPTH`-Rekursionsschutz, `[REDACTED]`-Maskierung und bestätigungspflichtige Deployments.

## Architektur

![orcdeck Orchestrierungsarchitektur](../../assets/architecture.svg)

## Gemessene Benchmarks & Footprint

Offline reproduzierbar über `node bin/orcdeck.mjs bench --format markdown` (Windows 11, Node.js `v24.14.0`):

| Metrik | Äquivalenter 8-Tool-MCP | `orcdeck` (`/orc`-Skill) | Unterschied |
|---|---:|---:|---:|
| Idle-Kontext vor dem `/orc`-Aufruf | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Vollständiger Skill bei Bedarf | Immer geladen | 5,756 B (~1,556 tok) | Progressiv |
| Laufzeit-npm-Abhängigkeiten | Variabel | **0** | Null Deps |
| Kern-Größe (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Leichtgewichtig |
| Live-`detect`-Latenz (`win32`) | N/A | **247.4 ms** | Schneller Scan |
| 3-Worker-Fanout (je 120 ms Mock) | 563 ms (sequentiell) | **220 ms** (parallel) | **2.56x schneller** |

## Schnellstart (30 Sekunden)

```bash
# 1. /orc-Skill für Claude Code, Antigravity, Codex und OpenCode installieren
npx skills add F0Rextasy/orcdeck

# Oder direkt über den eingebauten Installer (Projekt oder --global)
npx orcdeck init --target all --project

# 2. Verfügbare CLIs und API-Schlüssel prüfen
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. Paralleles Read-only-Review über git diff ausführen
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Finde Bugs, Grenzfälle und Sicherheitsprobleme."
```

## `/orc`-Modi

| Befehl | Modus | Verhalten |
|---|---|---|
| `/orc <Aufgabe>` | `auto` | Erkennt Worker, klassifiziert die Aufgabe, delegiert sicher und fasst zusammen |
| `/orc review [Fokus]` | `review` | Führt 2-3 Worker parallel (`read-only`) auf `git diff HEAD` aus |
| `/orc debate <Thema>` | `debate` | Holt parallele Architektureinschätzungen ein und vergleicht Trade-offs |
| `/orc plan <Aufgabe>` | `plan` | Erstellt vor Dateiänderungen einen mehrstufigen Plan aus mehreren Blickwinkeln |
| `/orc deploy [Ziel]` | `deploy` | Listet erkannte Deploy-CLIs auf und wartet auf ausdrückliche Bestätigung |

## Unterstützte Worker

| Kategorie | Worker | Authentifizierung | Schreibmodus |
|---|---|---|---|
| **Coding-CLIs** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Bestehender lokaler CLI-Login | Einzelschreiber oder `--worktree` |
| **Direkte APIs** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` oder `process.env` | Nur lesend (Analyse, Review, Debatte) |
| **Deploy-CLIs** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Lokaler CLI-Login | Nur nach Bestätigung |

## Optionale Konfiguration (`orc.config.json`)

Funktioniert ohne Konfiguration. Kopiere optional [`orc.config.example.json`](../../orc.config.example.json) als `orc.config.json` ins Projektverzeichnis.

## Für wen ist das NICHT gedacht?

- **Reine Web-Chat-Clients ohne Terminalzugriff:** `orcdeck` benötigt einen Agenten mit Shell-Ausführung.
- **Enterprise-Workflow-Engines:** Für persistente State-Machines oder verteilte Cloud-Queues nutze Temporal.
- **Ein-Modell-Puristen:** Wer nie Cross-Model-Reviews oder Delegation nutzt, braucht keine Orchestrierungsschicht.

## Community & Support

- **Telegram-Community:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Unterstützung auf Kreosus:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Lizenz

[MIT](../../LICENSE)

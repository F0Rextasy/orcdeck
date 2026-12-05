<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Оркестрируйте все локальные CLI-агенты и LLM API одной командой <code>/orc</code>, без MCP-серверов и с нулём runtime-зависимостей.</strong>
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
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <strong>Русский</strong>
</p>

---

## Зачем нужен `orcdeck`?

Большинство мультиагентных связок жёстко привязаны к одному дирижёру, требуют фоновых MCP-серверов или допускают одновременную запись двух CLI-агентов в одну рабочую директорию.

`orcdeck` заменяет это **независимым от платформы Skill `/orc` (`SKILL.md`)** и **Node.js CLI объёмом 134 KiB без зависимостей**:

- **Дирижировать может любой агент:** Вызывайте `/orc` из Claude Code, Antigravity (`agy`), Codex CLI или OpenCode. Текущий агент становится дирижёром, а остальные установленные CLI и ключи `.env` автоматически подключаются как воркеры.
- **Автообнаружение (`detect`):** Сканирует `PATH` на наличие локальных CLI (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) и ключей в `.env` / `process.env`, никогда не выводя сами секреты.
- **Безопасность записи по умолчанию:** Параллельные воркеры запускаются строго в режиме `read-only`, если не указан `--worktree`. Одновременная запись в одно дерево отклоняется с кодом возврата `2`.
- **Безопасный запуск на Windows и POSIX:** Разрешает npm-обёртки `.cmd` в Windows до исходного Node-скрипта и запускает процессы с `shell: false`.
- **Встроенные ограничения:** Жёсткие таймауты, безопасное для UTF-8 усечение `--max-bytes`, защита от рекурсии `ORC_DEPTH`, маскирование `[REDACTED]` и подтверждение перед деплоем.

## Архитектура

![Архитектура оркестрации orcdeck](../../assets/architecture.svg)

## Измеренные показатели и бенчмарк

Воспроизводится офлайн командой `node bin/orcdeck.mjs bench --format markdown` (Windows 11, Node.js `v24.14.0`):

| Метрика | Эквивалентный MCP (8 инструментов) | `orcdeck` (Skill `/orc`) | Разница |
|---|---:|---:|---:|
| Фоновый контекст до вызова `/orc` | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Полный текст Skill по запросу | Загружен всегда | 5,756 B (~1,556 tok) | По требованию |
| Runtime-зависимости npm | Зависит от сервера | **0** | Ноль зависимостей |
| Размер ядра (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Лёгкий |
| Реальное время `detect` (`win32`) | N/A | **247.4 ms** | Быстрое сканирование |
| Fanout из 3 воркеров (по 120 ms mock) | 563 ms (последовательно) | **220 ms** (параллельно) | **в 2.56x быстрее** |

## Быстрый старт (30 секунд)

```bash
# 1. Установите Skill /orc для Claude Code, Antigravity, Codex и OpenCode
npx skills add F0Rextasy/orcdeck

# Или используйте встроенный установщик (проект или --global)
npx orcdeck init --target all --project

# 2. Проверьте обнаруженные CLI и API-ключи
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. Запустите параллельное read-only ревью по git diff
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Найди баги, крайние случаи и проблемы безопасности."
```

## Режимы `/orc`

| Команда | Режим | Поведение |
|---|---|---|
| `/orc <задача>` | `auto` | Обнаруживает воркеры, определяет тип задачи, безопасно делегирует и синтезирует ответ |
| `/orc review [фокус]` | `review` | Запускает 2-3 воркера параллельно (`read-only`) на `git diff HEAD` |
| `/orc debate <тема>` | `debate` | Собирает независимые архитектурные мнения и сводит компромиссы |
| `/orc plan <задача>` | `plan` | Готовит план реализации с нескольких точек зрения до правок кода |
| `/orc deploy [цель]` | `deploy` | Показывает доступные CLI деплоя и ждёт явного подтверждения пользователя |

## Поддерживаемые воркеры

| Категория | Воркеры | Авторизация | Режим записи |
|---|---|---|---|
| **CLI для кода** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Текущая локальная сессия CLI | Один писатель или `--worktree` |
| **Прямые API** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` или `process.env` | Только чтение (анализ, ревью, дебаты) |
| **CLI деплоя** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Локальная сессия CLI | Только после подтверждения |

## Необязательная конфигурация (`orc.config.json`)

Работает без настройки. При необходимости скопируйте [`orc.config.example.json`](../../orc.config.example.json) как `orc.config.json` в корень проекта.

## Кому это НЕ подходит?

- **Веб-чатам без доступа к терминалу:** `orcdeck` требует дирижёра с возможностью запуска команд shell.
- **Корпоративным multi-tenant движкам:** Для долговременных state-машин и облачных RBAC-очередей используйте Temporal.
- **Сторонникам одной модели:** Если вы не используете кросс-модельное ревью или делегирование, этот слой не нужен.

## Сообщество и поддержка

- **Сообщество Telegram:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Поддержка на Kreosus:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Лицензия

[MIT](../../LICENSE)

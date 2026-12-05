<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>MCP 서버 없이, 런타임 의존성 0개로 로컬 코딩 에이전트 CLI와 LLM API를 단일 <code>/orc</code> 명령으로 오케스트레이션하세요.</strong>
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
  <strong>한국어</strong> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## 왜 `orcdeck`인가?

대부분의 멀티 에이전트 구성은 하나의 지휘자에 고정되거나, 백그라운드 MCP 서버를 유지해야 하거나, 두 CLI 에이전트가 같은 작업 트리를 동시에 덮어쓰는 문제가 있습니다.

`orcdeck`은 **하네스 독립적인 `/orc` Skill (`SKILL.md`)** 과 **134 KiB 무의존성 Node.js CLI**로 이를 해결합니다:

- **어떤 에이전트든 지휘자가 됩니다:** Claude Code, Antigravity (`agy`), Codex CLI, OpenCode 어디서든 `/orc`를 실행하면 현재 에이전트가 지휘하고 나머지 설치된 CLI와 `.env` API 키가 자동으로 워커가 됩니다.
- **자동 탐지 (`detect`):** `PATH`의 로컬 CLI(`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`)와 `.env` / `process.env` 키를 시크릿 노출 없이 스캔합니다.
- **기본 쓰기 안전 보장:** 병렬 워커는 `--worktree` 격리를 명시하지 않는 한 엄격한 `read-only` 모드로 실행되며, 동일 작업 트리의 동시 쓰기는 종료 코드 `2`로 차단됩니다.
- **안전한 Windows + POSIX 실행:** Windows npm `.cmd` 심(shim)을 실제 Node 진입점으로 해석하고 `shell: false`로 실행해 인용 부호 오류와 명령 주입을 방지합니다.
- **내장 가드레일:** 하드 타임아웃, UTF-8 안전 `--max-bytes` 절단, `ORC_DEPTH` 재귀 차단, `[REDACTED]` 시크릿 마스킹, 배포 확인 게이트를 제공합니다.

## 아키텍처

![orcdeck 오케스트레이션 아키텍처](../../assets/architecture.svg)

## 실측 벤치마크 및 크기

`node bin/orcdeck.mjs bench --format markdown`으로 오프라인에서 재현 가능합니다 (Windows 11, Node.js `v24.14.0` 측정):

| 지표 | 동등 8-도구 MCP | `orcdeck` (`/orc` Skill) | 차이 |
|---|---:|---:|---:|
| `/orc` 호출 전 유휴 컨텍스트 | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| 호출 시 로드되는 전체 Skill 본문 | 항상 로드 | 5,756 B (~1,556 tok) | 점진적 로드 |
| 런타임 npm 의존성 수 | 구현별 상이 | **0** | 의존성 0 |
| 핵심 크기 (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | 경량 |
| 실측 `detect` 스캔 지연 (`win32`) | N/A | **247.4 ms** | 빠른 로컬 스캔 |
| 3-워커 fanout (각 120 ms 모의 작업) | 563 ms (순차) | **220 ms** (병렬) | **2.56배 빠름** |

## 빠른 시작 (30초)

```bash
# 1. Claude Code, Antigravity, Codex, OpenCode에 /orc Skill 설치
npx skills add F0Rextasy/orcdeck

# 또는 내장 설치기 사용 (프로젝트 또는 --global)
npx orcdeck init --target all --project

# 2. 머신에서 사용 가능한 CLI와 API 키 확인
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. git diff 대상 병렬 read-only 코드 리뷰 실행
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "버그, 엣지 케이스, 보안 문제를 찾아주세요."
```

## `/orc` 모드

| 명령 | 모드 | 동작 |
|---|---|---|
| `/orc <작업>` | `auto` | 워커 탐지, 의도 분류, 안전한 위임 및 결과 종합 |
| `/orc review [초점]` | `review` | `git diff HEAD`에 대해 2-3개 워커 병렬 `read-only` 리뷰 |
| `/orc debate <주제>` | `debate` | 아키텍처 결정을 위한 독립 의견을 병렬 수집하고 트레이드오프 정리 |
| `/orc plan <작업>` | `plan` | 파일 수정 전 다각도 구현 계획 수립 |
| `/orc deploy [대상]` | `deploy` | 감지된 배포 CLI를 표시하고 명시적 승인 없이는 절대 실행하지 않음 |

## 지원 워커

| 분류 | 워커 | 인증 / 설정 | 쓰기 모드 |
|---|---|---|---|
| **코딩 CLI** | `claude`, `codex`, `agy`, `gemini`, `opencode` | 기존 로컬 CLI 로그인 사용 | 단일 쓰기 또는 `--worktree` |
| **직접 API** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local`, `process.env` | 읽기 전용 (분석, 리뷰, 토론) |
| **배포 CLI** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | 로컬 CLI 로그인 | 사용자 승인 필수 |

## 선택 설정 (`orc.config.json`)

별도 설정 없이 바로 동작합니다. 모델이나 라우팅 순서를 바꾸려면 [`orc.config.example.json`](../../orc.config.example.json)을 프로젝트 루트에 `orc.config.json`으로 복사하세요.

## 이 도구가 적합하지 않은 경우

- **터미널 접근이 없는 순수 웹 채팅 클라이언트:** `orcdeck`은 셸 명령을 실행할 수 있는 지휘 에이전트가 필요합니다.
- **엔터프라이즈 멀티 테넌트 워크플로 엔진:** 영구 상태 머신이나 클라우드 RBAC 큐가 필요하면 Temporal을 사용하세요.
- **단일 모델 미니멀리스트:** 교차 모델 리뷰나 위임을 쓰지 않는다면 오케스트레이션 계층이 필요 없습니다.

## 커뮤니티 및 후원

- **Telegram 커뮤니티:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Kreosus 후원:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## 라이선스

[MIT](../../LICENSE)

<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>MCP サーバー不要・依存パッケージゼロ。1 つの <code>/orc</code> コマンドでローカルのコーディングエージェント CLI と LLM API を統合オーケストレーション。</strong>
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
  <strong>日本語</strong> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## なぜ `orcdeck` なのか？

従来のマルチエージェント構成は特定の指揮役に固定されていたり、常駐 MCP サーバーの保守が必要だったり、複数の CLI エージェントが同じ作業ツリーを同時上書きする危険がありました。

`orcdeck` は **ハーネス非依存の `/orc` Skill (`SKILL.md`)** と **134 KiB・依存ゼロの Node.js CLI** でこれを置き換えます：

- **どのエージェントでも指揮役になれる：** Claude Code、Antigravity (`agy`)、Codex CLI、OpenCode のいずれからでも `/orc` を呼び出せます。起動元のエージェントが指揮役となり、他の CLI や `.env` の API キーが自動的にワーカーになります。
- **自動検出 (`detect`)：** `PATH` 上の CLI（`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`）と `.env` / `process.env` をスキャンし、シークレット値は一切出力しません。
- **デフォルトの書き込み保護：** 並列ワーカーは `--worktree` 指定がない限り厳格な `read-only` で動作します。同一作業ツリーへの並列書き込みは終了コード `2` で拒否されます。
- **Windows / POSIX 安全実行：** Windows の npm `.cmd` シムを Node エントリポイントへ直接解決し、`shell: false` で安全に起動します。
- **組み込みガードレール：** ハードタイムアウト、UTF-8 安全な `--max-bytes` 切り詰め、`ORC_DEPTH` 再帰防止、`[REDACTED]` シークレットマスキング、デプロイ確認ゲートを備えています。

## アーキテクチャ

![orcdeck オーケストレーション構成](../../assets/architecture.svg)

## 実測ベンチマークとフットプリント

`node bin/orcdeck.mjs bench --format markdown` でオフライン再現可能（Windows 11 / Node.js `v24.14.0` での実測値）：

| 指標 | 同等 8 ツール MCP | `orcdeck` (`/orc` Skill) | 差分 |
|---|---:|---:|---:|
| `/orc` 呼び出し前の待機コンテキスト | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| 必要時に読み込まれる Skill 本体 | 常時読み込み | 5,756 B (~1,556 tok) | 段階読み込み |
| ランタイム npm 依存数 | 実装依存 | **0** | 依存ゼロ |
| コアサイズ (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | 軽量 |
| 実測 `detect` スキャン時間 (`win32`) | N/A | **247.4 ms** | 高速スキャン |
| 3 ワーカー並列 fanout (各 120 ms モック) | 563 ms (直列) | **220 ms** (並列) | **2.56 倍高速** |

## クイックスタート (30 秒)

```bash
# 1. Claude Code / Antigravity / Codex / OpenCode に /orc Skill を導入
npx skills add F0Rextasy/orcdeck

# または内蔵インストーラーでプロジェクト / --global 導入
npx orcdeck init --target all --project

# 2. 検出可能な CLI と API キーを確認
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. git diff を対象に並列 read-only レビューを実行
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "バグ・エッジケース・セキュリティ上の問題を洗い出してください。"
```

## `/orc` コマンドモード

| コマンド | モード | 動作 |
|---|---|---|
| `/orc <タスク>` | `auto` | ワーカー検出・意図分類・安全な委任と統合を実行 |
| `/orc review [観点]` | `review` | `git diff HEAD` に対し 2〜3 ワーカーで並列 `read-only` レビュー |
| `/orc debate <議題>` | `debate` | 独立した設計意見を並列収集しトレードオフを整理 |
| `/orc plan <タスク>` | `plan` | ファイル変更前に複数視点の実装計画を作成 |
| `/orc deploy [対象]` | `deploy` | 検出したデプロイ CLI を一覧表示し、明示的な承認なしでは実行しない |

## 対応ワーカー

| カテゴリ | ワーカー | 認証 / 設定 | 書き込み |
|---|---|---|---|
| **コーディング CLI** | `claude`, `codex`, `agy`, `gemini`, `opencode` | 既存のローカル CLI ログイン | 単一書き込みまたは `--worktree` |
| **直接 API** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env` / `.env.local` / `process.env` | 読み取り専用 (分析・レビュー・議論) |
| **デプロイ CLI** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | ローカル CLI ログイン | 承認ゲート必須 |

## 任意設定 (`orc.config.json`)

設定なしで動作します。モデルやタイムアウトを変更したい場合は [`orc.config.example.json`](../../orc.config.example.json) を `orc.config.json` として配置してください。

## このツールが向いていないケース

- **シェル実行権限のない Web チャット専用クライアント：** `orcdeck` はターミナル操作可能な指揮エージェントを前提とします。
- **エンタープライズ向け常駐ワークフロー基盤：** 永続ステートマシンやクラウド RBAC キューが必要な場合は Temporal を推奨します。
- **単一モデル派の開発者：** クロスモデルレビューや委任を使わない場合は不要です。

## コミュニティとサポート

- **Telegram コミュニティ：** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Kreosus サポート：** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## ライセンス

[MIT](../../LICENSE)

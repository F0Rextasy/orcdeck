<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>用一条 <code>/orc</code> 命令编排本机所有编程代理 CLI 与 LLM API，无需 MCP 服务器，零运行时依赖。</strong>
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
  <strong>简体中文</strong> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## 为什么选择 `orcdeck`？

大多数多代理方案将指挥者写死在单一工具中，需要维护后台 MCP 服务，或允许多个 CLI 同时写入同一工作区导致文件冲突。

`orcdeck` 用**宿主无关的 `/orc` Skill (`SKILL.md`)** 和 **134 KiB 零依赖 Node.js CLI** 解决这些问题：

- **任意宿主皆可担任指挥：** 在 Claude Code、Antigravity (`agy`)、Codex CLI 或 OpenCode 中调用 `/orc`，当前代理担任指挥，其余已安装的 CLI 与 `.env` API 自动成为工作节点。
- **自动能力探测 (`detect`)：** 扫描 `PATH` 中的本地 CLI（`claude`、`codex`、`agy`、`gemini`、`opencode`、`vercel`、`wrangler`、`railway`、`flyctl`、`netlify`、`gh`）及 `.env` / `process.env` 密钥，全程不输出明文密钥。
- **默认写入安全：** 并行工作节点默认严格以 `read-only` 模式运行，除非显式传入 `--worktree` 隔离；同一工作区并发写入将以退出码 `2` 被拒绝。
- **跨平台安全执行：** 在 Windows 上将 npm `.cmd` 垫片解析为底层 Node 入口并以 `shell: false` 启动，避免 `cmd.exe` 引号转义问题与命令注入。
- **内置防护机制：** 硬超时中断、UTF-8 安全的 `--max-bytes` 截断、`ORC_DEPTH` 递归防护、`[REDACTED]` 密钥脱敏及部署确认门禁。

## 架构

![orcdeck 编排架构](../../assets/architecture.svg)

## 实测体积与基准

在任意环境运行 `node bin/orcdeck.mjs bench --format markdown` 即可离线复现（Windows 11，Node.js `v24.14.0`）：

| 指标 | 等效 8 工具 MCP | `orcdeck` (`/orc` Skill) | 对比 |
|---|---:|---:|---:|
| 调用 `/orc` 前的空闲上下文 | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| 按需加载的完整 Skill 正文 | 始终常驻 | 5,756 B (~1,556 tok) | 按需加载 |
| 运行时 npm 依赖数 | 视实现而定 | **0** | 零依赖 |
| 核心体积 (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | 轻量 |
| 实测 `detect` 扫描耗时 (`win32`) | N/A | **247.4 ms** | 快速本地扫描 |
| 3 节点并发 fanout (每节点 120 ms 模拟) | 563 ms (串行) | **220 ms** (并行) | **快 2.56 倍** |

## 30 秒快速开始

```bash
# 1. 为 Claude Code、Antigravity、Codex 和 OpenCode 安装 /orc Skill
npx skills add F0Rextasy/orcdeck

# 或使用内置安装器安装到当前项目或全局 (--global)
npx orcdeck init --target all --project

# 2. 检测本机可用的 CLI 和 API 密钥
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. 并行执行只读 git diff 代码审查
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "检查 bug、边界条件与安全隐患。"
```

## `/orc` 命令模式

| 命令 | 模式 | 说明 |
|---|---|---|
| `/orc <任务>` | `auto` | 自动探测节点、分类任务、单写入或并行只读审查并综合结果 |
| `/orc review [重点]` | `review` | 针对 `git diff HEAD` 并行运行 2-3 个只读审查节点 |
| `/orc debate <议题>` | `debate` | 并行收集独立架构观点并由指挥者综合权衡 |
| `/orc plan <任务>` | `plan` | 修改文件前生成多视角实施方案 |
| `/orc deploy [目标]` | `deploy` | 列出检测到的部署 CLI，未经明确确认绝不执行 |

## 支持的工作节点

| 类别 | 节点 | 鉴权方式 | 写入能力 |
|---|---|---|---|
| **编程 CLI** | `claude`, `codex`, `agy`, `gemini`, `opencode` | 复用本地 CLI 登录态 | 单写入或 `--worktree` |
| **直连 API** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`、`.env.local` 或 `process.env` | 仅只读（分析、审查、辩论） |
| **部署 CLI** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | 本地 CLI 登录态 | 仅在用户确认后执行 |

## 可选配置 (`orc.config.json`)

默认零配置即可使用。如需自定义默认模型、超时或路由优先级，可将 [`orc.config.example.json`](../../orc.config.example.json) 复制为项目根目录的 `orc.config.json`。

## 不适合哪些场景？

- **无终端权限的纯网页聊天客户端：** `orcdeck` 需要具备 shell 执行能力的指挥宿主。
- **企业级多租户工作流引擎：** 若需要持久化状态机、审计数据库或云端 RBAC 队列，请使用 Temporal 等专用引擎。
- **单模型极简用户：** 若只使用单一编程代理且不需要跨模型评审或委派，则无需引入编排层。

## 社区与支持

- **Telegram 社区：** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Kreosus 支持：** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## 许可证

[MIT](../../LICENSE)

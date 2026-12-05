<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orquestre todas as CLIs de agentes de código e APIs de LLM da sua máquina com um único comando <code>/orc</code>, sem servidores MCP e com zero dependências.</strong>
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
  <strong>Português</strong> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## Por que `orcdeck`?

A maioria dos setups multiagente trava em um único maestro, exige servidores MCP em segundo plano ou permite que dois agentes CLI sobrescrevam os mesmos arquivos ao mesmo tempo.

`orcdeck` substitui isso por uma **Skill `/orc` agnóstica (`SKILL.md`)** e uma **CLI Node.js de 134 KiB sem dependências**:

- **Qualquer agente pode reger:** Execute `/orc` a partir do Claude Code, Antigravity (`agy`), Codex CLI ou OpenCode. O agente ativo conduz e as demais CLIs instaladas ou chaves `.env` viram workers automaticamente.
- **Descoberta automática (`detect`):** Varre o `PATH` em busca de CLIs locais (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) e chaves em `.env` / `process.env` sem jamais expor segredos.
- **Segurança de escrita por padrão:** Workers paralelos rodam estritamente em `read-only` a menos que `--worktree` seja especificado. Escritas concorrentes na mesma árvore retornam código de saída `2`.
- **Execução segura em Windows e POSIX:** Resolve shims `.cmd` do npm no Windows para o script Node real e executa com `shell: false`.
- **Proteções integradas:** Timeouts rígidos, truncamento `--max-bytes` seguro para UTF-8, bloqueio de recursão `ORC_DEPTH`, redação automática `[REDACTED]` e deploys condicionados a confirmação.

## Arquitetura

![Arquitetura de orquestração orcdeck](../../assets/architecture.svg)

## Métricas reais medidas

Reproduzível offline via `node bin/orcdeck.mjs bench --format markdown` (Windows 11, Node.js `v24.14.0`):

| Métrica | MCP equivalente (8 ferramentas) | `orcdeck` (Skill `/orc`) | Diferença |
|---|---:|---:|---:|
| Contexto ocioso antes de chamar `/orc` | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Corpo completo da skill sob demanda | Sempre carregado | 5,756 B (~1,556 tok) | Progressivo |
| Dependências npm em runtime | Variável | **0** | Zero deps |
| Tamanho do núcleo (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Leve |
| Latência real do `detect` (`win32`) | N/A | **247.4 ms** | Varredura rápida |
| Fanout de 3 workers (120 ms mock cada) | 563 ms (sequencial) | **220 ms** (paralelo) | **2.56x mais rápido** |

## Início rápido (30 segundos)

```bash
# 1. Instale a skill /orc para Claude Code, Antigravity, Codex e OpenCode
npx skills add F0Rextasy/orcdeck

# Ou use o instalador integrado (projeto ou --global)
npx orcdeck init --target all --project

# 2. Veja quais CLIs e chaves API o orcdeck detectou
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. Execute uma revisão paralela read-only do git diff
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Encontre bugs, casos extremos e falhas de segurança."
```

## Modos `/orc`

| Comando | Modo | Comportamento |
|---|---|---|
| `/orc <tarefa>` | `auto` | Detecta workers, classifica a tarefa, delega com segurança e sintetiza |
| `/orc review [foco]` | `review` | Executa 2-3 workers em paralelo (`read-only`) sobre `git diff HEAD` |
| `/orc debate <tema>` | `debate` | Coleta opiniões independentes de arquitetura em paralelo e resume trade-offs |
| `/orc plan <tarefa>` | `plan` | Monta um plano multiperspectiva antes de alterar arquivos |
| `/orc deploy [alvo]` | `deploy` | Lista CLIs de deploy detectadas e aguarda confirmação explícita do usuário |

## Workers suportados

| Categoria | Workers | Autenticação | Modo escrita |
|---|---|---|---|
| **CLIs de código** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Login local existente da CLI | Escritor único ou `--worktree` |
| **APIs diretas** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` ou `process.env` | Somente leitura (análise, review, debate) |
| **CLIs de deploy** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Login local da CLI | Apenas com confirmação |

## Configuração opcional (`orc.config.json`)

Funciona sem configuração. Copie [`orc.config.example.json`](../../orc.config.example.json) como `orc.config.json` na raiz do projeto para ajustar modelos, timeouts ou ordem de roteamento.

## Para quem isto NÃO é?

- **Clientes apenas web sem acesso a terminal:** `orcdeck` exige um agente maestro com acesso ao shell.
- **Motores corporativos multi-tenant:** Para máquinas de estado persistentes ou filas RBAC na nuvem, use Temporal.
- **Usuários de um único modelo:** Se você não faz revisões cruzadas nem delegação entre modelos, não precisa desta camada.

## Comunidade e apoio

- **Comunidade no Telegram:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Apoio no Kreosus:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Licença

[MIT](../../LICENSE)

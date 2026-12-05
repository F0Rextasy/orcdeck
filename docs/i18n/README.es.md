<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orquesta todas las CLI de agentes de código y APIs de LLM de tu máquina con un solo comando <code>/orc</code>, sin servidores MCP y con cero dependencias.</strong>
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
  <strong>Español</strong> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## ¿Por qué `orcdeck`?

La mayoría de los flujos multiagente fijan un único director, exigen mantener servidores MCP en segundo plano o dejan que dos agentes sobrescriban el mismo repositorio a la vez.

`orcdeck` sustituye eso por una **Skill `/orc` agnóstica (`SKILL.md`)** y una **CLI en Node.js de 134 KiB sin dependencias**:

- **Cualquier agente puede dirigir:** Ejecuta `/orc` desde Claude Code, Antigravity (`agy`), Codex CLI u OpenCode. El agente activo dirige y los demás CLI instalados o claves `.env` actúan como workers.
- **Detección automática (`detect`):** Escanea `PATH` en busca de CLIs locales (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) y claves en `.env` / `process.env` sin imprimir secretos.
- **Seguridad de escritura por defecto:** Los workers paralelos se ejecutan en modo `read-only` salvo que se active `--worktree`. `orcdeck fanout` rechaza múltiples escritores simultáneos en el mismo directorio con código de salida `2`.
- **Ejecución segura en Windows y POSIX:** Resuelve los shims `.cmd` de npm en Windows hacia su script de Node y lanza procesos con `shell: false`.
- **Protecciones integradas:** Timeouts estrictos, truncado `--max-bytes` seguro para UTF-8, bloqueo de recursión `ORC_DEPTH`, enmascarado `[REDACTED]` y despliegues con confirmación obligatoria.

## Arquitectura

![Arquitectura de orquestación de orcdeck](../../assets/architecture.svg)

## Métricas reales medidas

Reproducible sin conexión con `node bin/orcdeck.mjs bench --format markdown` (Windows 11, Node.js `v24.14.0`):

| Métrica | MCP equivalente (8 herramientas) | `orcdeck` (Skill `/orc`) | Diferencia |
|---|---:|---:|---:|
| Contexto inactivo antes de llamar `/orc` | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Cuerpo completo de la skill bajo demanda | Siempre cargado | 5,756 B (~1,556 tok) | Progresivo |
| Dependencias npm en ejecución | Variable | **0** | Cero deps |
| Tamaño del núcleo (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Ligero |
| Latencia de `detect` (`win32`) | N/A | **247.4 ms** | Escaneo local rápido |
| Fanout de 3 workers (120 ms simulado c/u) | 563 ms (secuencial) | **220 ms** (paralelo) | **2.56x más rápido** |

## Inicio rápido (30 segundos)

```bash
# 1. Instala la skill /orc en Claude Code, Antigravity, Codex y OpenCode
npx skills add F0Rextasy/orcdeck

# O usa el instalador integrado (proyecto o --global)
npx orcdeck init --target all --project

# 2. Comprueba qué CLIs y claves API detecta orcdeck
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. Ejecuta una revisión paralela read-only sobre git diff
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Busca errores, casos límite y fallos de seguridad."
```

## Modos de `/orc`

| Comando | Modo | Comportamiento |
|---|---|---|
| `/orc <tarea>` | `auto` | Detecta workers, clasifica la intención, delega de forma segura y sintetiza |
| `/orc review [foco]` | `review` | Ejecuta 2-3 workers en paralelo (`read-only`) sobre `git diff HEAD` |
| `/orc debate <tema>` | `debate` | Recoge opiniones independientes de arquitectura en paralelo y resume compromisos |
| `/orc plan <tarea>` | `plan` | Diseña un plan multiperspectiva antes de modificar archivos |
| `/orc deploy [objetivo]` | `deploy` | Lista CLIs de despliegue detectadas y espera confirmación explícita del usuario |

## Workers compatibles

| Categoría | Workers | Autenticación | Modo escritura |
|---|---|---|---|
| **CLIs de código** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Sesión local existente | Escritor único o `--worktree` |
| **APIs directas** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` o `process.env` | Solo lectura (análisis, review, debate) |
| **CLIs de despliegue** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Sesión local de CLI | Solo con confirmación |

## Configuración opcional (`orc.config.json`)

Funciona sin configuración. Puedes copiar [`orc.config.example.json`](../../orc.config.example.json) como `orc.config.json` en la raíz del proyecto para personalizar modelos, timeouts o rutas.

## ¿Para quién NO es esto?

- **Clientes solo web sin acceso a terminal:** `orcdeck` requiere un agente director capaz de ejecutar comandos de shell.
- **Motores empresariales multi-tenant:** Si necesitas máquinas de estado persistentes o colas RBAC en la nube, usa Temporal o un servidor dedicado.
- **Usuarios de un solo modelo:** Si solo usas un agente y no buscas revisiones cruzadas, no necesitas esta capa.

## Comunidad y soporte

- **Comunidad en Telegram:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Apoyo en Kreosus:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Licencia

[MIT](../../LICENSE)

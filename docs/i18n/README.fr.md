<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Orchestrez toutes les CLI d'agents de code et APIs LLM de votre machine avec une seule commande <code>/orc</code>, sans serveur MCP et sans aucune dépendance.</strong>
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
  <strong>Français</strong> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## Pourquoi `orcdeck` ?

La plupart des configurations multi-agents imposent un seul chef d'orchestre, nécessitent des serveurs MCP permanents ou laissent deux agents CLI écraser les mêmes fichiers en parallèle.

`orcdeck` remplace cela par une **Skill `/orc` agnostique (`SKILL.md`)** et une **CLI Node.js de 134 KiB sans dépendance** :

- **N'importe quel agent peut diriger :** Lancez `/orc` depuis Claude Code, Antigravity (`agy`), Codex CLI ou OpenCode. L'agent actif dirige et les autres CLI installées ou clés `.env` deviennent des workers.
- **Détection automatique (`detect`) :** Analyse `PATH` pour trouver vos CLI locales (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) et vos clés `.env` / `process.env` sans jamais afficher un secret.
- **Sécurité d'écriture par défaut :** Les workers parallèles fonctionnent en mode `read-only` sauf si `--worktree` est demandé. `orcdeck fanout` bloque les écritures concurrentes sur le même dépôt avec le code de sortie `2`.
- **Exécution fiable Windows et POSIX :** Résout les shims `.cmd` npm de Windows vers leur point d'entrée Node et exécute avec `shell: false`.
- **Garde-fous intégrés :** Timeouts stricts, troncature `--max-bytes` compatible UTF-8, protection contre la récursion `ORC_DEPTH`, masquage `[REDACTED]` et déploiements soumis à confirmation.

## Architecture

![Architecture d'orchestration orcdeck](../../assets/architecture.svg)

## Mesures réelles et benchmark

Reproductible hors ligne via `node bin/orcdeck.mjs bench --format markdown` (Windows 11, Node.js `v24.14.0`) :

| Métrique | MCP équivalent (8 outils) | `orcdeck` (Skill `/orc`) | Écart |
|---|---:|---:|---:|
| Contexte inactif avant l'appel `/orc` | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| Corps complet de la skill à la demande | Toujours chargé | 5,756 B (~1,556 tok) | Progressif |
| Dépendances npm d'exécution | Variable | **0** | Zéro dep |
| Empreinte du noyau (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Léger |
| Latence réelle de `detect` (`win32`) | N/A | **247.4 ms** | Scan local rapide |
| Fanout 3 workers (120 ms simulés chacun) | 563 ms (séquentiel) | **220 ms** (parallèle) | **2.56x plus rapide** |

## Démarrage rapide (30 secondes)

```bash
# 1. Installer la skill /orc pour Claude Code, Antigravity, Codex et OpenCode
npx skills add F0Rextasy/orcdeck

# Ou utiliser l'installeur intégré (projet ou --global)
npx orcdeck init --target all --project

# 2. Vérifier les CLI et clés API détectées
npx orcdeck detect

# Launch zero-dependency local web control panel (127.0.0.1)
orcdeck panel
orcdeck models 9router

# 3. Lancer une revue parallèle en lecture seule sur git diff
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Repère les bugs, cas limites et failles de sécurité."
```

## Modes `/orc`

| Commande | Mode | Comportement |
|---|---|---|
| `/orc <tâche>` | `auto` | Détecte les workers, classe la tâche, délègue sans conflit et synthétise |
| `/orc review [focus]` | `review` | Exécute 2-3 workers en parallèle (`read-only`) sur `git diff HEAD` |
| `/orc debate <sujet>` | `debate` | Collecte des avis d'architecture indépendants et compare les compromis |
| `/orc plan <tâche>` | `plan` | Produit un plan multi-perspectives avant de modifier le code |
| `/orc deploy [cible]` | `deploy` | Liste les CLI de déploiement détectées et attend une confirmation explicite |

## Workers pris en charge

| Catégorie | Workers | Authentification | Mode écriture |
|---|---|---|---|
| **CLI de code** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Session locale CLI existante | Écrivain unique ou `--worktree` |
| **APIs directes** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` ou `process.env` | Lecture seule (analyse, revue, débat) |
| **CLI de déploiement** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Session locale CLI | Sur confirmation uniquement |

## Configuration optionnelle (`orc.config.json`)

Fonctionne sans configuration. Copiez [`orc.config.example.json`](../../orc.config.example.json) en `orc.config.json` à la racine du projet pour personnaliser modèles, timeouts ou routage.

## À qui cet outil ne s'adresse PAS ?

- **Clients web uniquement sans accès terminal :** `orcdeck` requiert un agent capable d'exécuter des commandes shell.
- **Moteurs de workflow d'entreprise :** Pour des machines à états persistantes ou files RBAC cloud, préférez Temporal.
- **Utilisateurs d'un seul modèle :** Si vous n'utilisez qu'un seul agent sans revue croisée, cette couche est superflue.

## Communauté et soutien

- **Communauté Telegram :** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Soutien sur Kreosus :** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Licence

[MIT](../../LICENSE)

---
world: modern-developer-admin-canon
seed: none (pinned)
mode: operate
---

# Design System · `orcdeck` Admin Panel

## Identity & Direction

**Modern Developer Admin Studio** (user-pinned standard: Vercel Dashboard · Supabase Studio · shadcn/ui Pro Admin craft level).

- **Core Purpose:** Visual orchestration flow map, live auto-refreshing run telemetry, and clean toggle-switch configuration for all 9 CLIs and multi-model LLM routers (`9router`, `OpenRouter`, `DeepSeek`, `OpenAI`, `Anthropic`, `Gemini API`, `Ollama`).
- **No Prompt Duplication:** Developers type `/orc` inside their IDE; this panel never competes with the IDE chat box.

## Color System

| Token | Dark (Primary) | Light | Role |
|---|---|---|---|
| `--bg` | `#09090B` | `#F4F4F5` | Main dashboard canvas |
| `--sidebar` | `#0E0E11` | `#FFFFFF` | Fixed 248px left navigation rail |
| `--card` | `#111114` | `#FFFFFF` | Primary panel surface (`10px` radius) |
| `--elev` | `#18181B` | `#F4F4F5` | Controls, inputs, subtle pills (`8px` radius) |
| `--border` | `rgba(255, 255, 255, 0.08)` | `#E4E4E7` | Clean 1px structural borders |
| `--border-strong` | `rgba(255, 255, 255, 0.16)` | `#D4D4D8` | Hover & form input borders |
| `--text` | `#FAFAFA` | `#09090B` | Primary ink |
| `--muted` | `#A1A1AA` | `#52525B` | Secondary labels & metadata |
| `--primary` | `#6366F1` | `#4F46E5` | Primary action buttons & active focus |
| `--success` | `#10B981` | `#059669` | Ready status, active switches, passing runs |
| `--warn` | `#F59E0B` | `#D97706` | Warnings & approval gates |
| `--danger` | `#EF4444` | `#DC2626` | Errors & failed probes |

## Typography

- **UI Sans:** `DM Sans`, fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- **Mono / Telemetry:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` on every latency (`ms`), timestamp, and count.
- **Scale:** View `<h1>` `22px/700`, section `<h2>` `16px/600`, KPI value `24px/700`, body `14px/400`, metadata `12px/500` (zero sub-12px body text).

## Layout & Component Anatomy

- **3 Clean Views (Sidebar Navigation):**
  1. `Overview & Flow` (default): 4 real KPI stat cards (`Active Workers`, `Routing Modes`, `Avg Latency`, `Doctor Health`), **Visual Orchestration Flow Map** (interactive left-to-right pipeline rows for `/orc review`, `debate`, `plan`, `implement`, `fix`, `deploy` with inline `Edit`), and **Live Activity Feed** (auto-polls `/api/state` every 4s with `Live` toggle and latency bars).
  2. `Workers & Routers`: 9 CLI toggle switches (`role="switch"`), API/Router list with 1-click `Test` ping, and **Connect Router / API Key + Live `/v1/models` Picker + Multi-Model Alias** card.
  3. `Doctor & Diagnostics`: 1-click full CLI (`--version`) + live API/router endpoint health report.
- **Browser Surfaces & Accessibility:** `<meta name="color-scheme" content="dark light">`, `:root { color-scheme: dark light; }`, `@media (prefers-color-scheme: light)` + `@supports (color: light-dark(...))`, skip link, semantic landmarks, `role="switch"` toggles, explicit `<label for>`, `aria-live="polite"`, and `2px` `:focus-visible`.

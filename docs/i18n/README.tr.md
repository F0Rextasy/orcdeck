<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>9 kodlama ajanı CLI'ını ve her türlü LLM router/API'yi tek bir <code>/orc</code> komutuyla veya sıfır bağımlılıklı yerel web panelinden, MCP sunucusu kurmadan orkestre edin.</strong>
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
  <strong>Türkçe</strong> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## Neden `orcdeck`?

Çoğu çoklu ajan kurulumu tek bir şefe sabitlenir, arka planda MCP sunucusu ister, elle JSON düzenletir veya iki CLI ajanının aynı çalışma dizinini aynı anda ezmesine yol açar.

`orcdeck`, bunların yerine **şef bağımsız bir `/orc` Skill (`SKILL.md`)**, **133.8 KiB sıfır bağımlılıklı Node.js CLI** ve **yerleşik yerel web kontrol paneli (`orcdeck panel`)** sunar:

- **Her ajan şef olabilir:** `/orc` komutunu Claude Code, Antigravity (`agy`), Codex, OpenCode, OMP, OMO, Pi veya Hermes içinden çağırın. Aktif ajan şef olur; diğer aktif CLI ve API/router'lar otomatik alt işçi (worker) olur.
- **Sohbetle kurulum (`/orc setup`) + Yerel Kontrol Paneli (`orcdeck panel`):** Ajana hangi model, router ve anahtarları kullanacağını söyleyin (**Global** `~/.config/orcdeck/` veya **Projeye Özel** `./orc.config.json` + `./.env`), ya da `127.0.0.1` üzerindeki kimlik doğrulamalı web panelinden işçileri açıp kapatın ve paralel fanout çalıştırın.
- **Canlı router model keşfi (`orcdeck models`):** `9router`, `OpenRouter`, `DeepSeek`, `OpenAI`, `Ollama` veya herhangi bir `--base-url` üzerinde `/v1/models` sorgular; model adı uydurmadan gerçek aktif modelleri listeler ve rol önerir.
- **Yazma güvenliği ve sağlık kontrolü (`orcdeck doctor`):** Paralel işçiler `--worktree` olmadan katı `read-only` çalışır, `orcdeck doctor` gerçek CLI/API sağlığını doğrular, Windows `.cmd`/`.exe` kısayolları `shell: false` ile güvenle çalışır ve anahtarlar otomatik `[REDACTED]` ile maskelenir.

## Mimari

![orcdeck orkestrasyon mimarisi](../../assets/architecture.svg)

## Gerçek Ölçülmüş Performans ve Boyut

`node bin/orcdeck.mjs bench --format markdown` ile çevrimdışı tekrarlanabilir (Windows 11, Node.js `v24.14.0`):

| Metrik | Eşdeğer 8-Araçlı MCP | `orcdeck` (`/orc` Skill + Panel) | Fark |
|---|---:|---:|---:|
| `/orc` çağrılmadan önce boşta bağlam | 9,882 B (~2,671 tok) | 530 B (~144 tok) | **-94.6%** |
| İhtiyaç anında yüklenen tam skill | Her zaman yüklü | 5,756 B (~1,556 tok) | Aşamalı |
| Çalışma zamanı npm bağımlılığı | Değişken | **0** | Sıfır bağımlılık |
| Çekirdek boyut (`bin/` + `src/` + `SKILL.md`) | N/A | **133.8 KiB** (137,017 B) | Hafif |
| Canlı `detect` tarama süresi (`win32`) | N/A | **247.4 ms** | Hızlı yerel tarama |
| 3-işçili fanout (her biri 120 ms mock) | 563 ms (sıralı) | **220 ms** (paralel) | **2.56x hızlı** |

## Hızlı Kurulum (30 Saniye)

```bash
# 1. /orc skill'ini kurun
npx skills add F0Rextasy/orcdeck
npx orcdeck init --target all --global

# 2. Sıfır bağımlılıklı yerel web kontrol panelini açın (127.0.0.1)
orcdeck panel

# 3. Veya Global / Projeye özel CLI / sohbet (/orc setup) ile ayarlayın
orcdeck config disable codex,claude --global
orcdeck config set-key 9router --from-file ./keys.env --global
orcdeck models 9router
orcdeck config add-worker r-claude --provider 9router --model claude-sonnet-5-5 --global
orcdeck config add-worker r-gpt --provider 9router --model gpt-6.2-sol --global
orcdeck config add-worker r-deepseek --provider 9router --model deepseek-v4-pro --global

# 4. Farklı model aileleriyle paralel read-only diff incelemesi başlatın
orcdeck fanout --workers r-claude,r-gpt,r-deepseek --mode review --diff --prompt "Hataları, uç durumları ve güvenlik açıklarını bul."
```

## `/orc` Modları

| Komut | Mod | Davranış |
|---|---|---|
| `/orc setup [talimat]` | `setup` | Alt ajanları, kapalı CLI'ları, rotaları ve API anahtarlarını (`--global` veya `--project`) ayarlar |
| `/orc panel` | `panel` | Kimlik doğrulamalı yerel `127.0.0.1` web kontrol panelini başlatır |
| `/orc <görev>` | `auto` | Aktif işçileri algılar, görevi sınıflandırır, güvenle delege edip sentezler |
| `/orc review [odak]` | `review` | `git diff HEAD` üzerinde 2-3 farklı modeli paralel (`read-only`) incelemeye sokar |
| `/orc debate <konu>` | `debate` | Mimari kararlar için paralel bağımsız görüşler toplar |
| `/orc plan <görev>` | `plan` | Dosyalara dokunmadan önce çoklu bakış açısıyla plan çıkarır |
| `/orc fix <hata>` | `fix` | Hatayı çoklu modelle teşhis edip tek yazıcıyla doğrulanmış düzeltme uygular |
| `/orc deploy [hedef]` | `deploy` | Deploy CLI'larını listeler ve açık kullanıcı onayı olmadan çalıştırmaz |

## Desteklenen İşçiler

| Kategori | İşçiler | Kimlik Doğrulama | Yazma Modu |
|---|---|---|---|
| **9 Kodlama CLI'ı** | `claude`, `codex`, `agy`, `gemini`, `opencode`, `omp`, `omo`, `pi`, `hermes` | Mevcut yerel CLI oturumunuz | Tek yazıcı veya `--worktree` |
| **Router ve API'ler** | `9router`, `openrouter`, `deepseek`, `openai`, `anthropic`, `gemini-api`, `ollama` | Global `~/.config/orcdeck/.env`, `./.env` veya `process.env` | Sadece okuma (analiz, review, debate, plan) |
| **Deploy CLI'ları** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Yerel CLI oturumu | Yalnızca kullanıcı onayıyla |

## Opsiyonel Yapılandırma (`orc.config.json`)

Sıfır ayar ile çalışır ya da `/orc setup` / `orcdeck panel` üzerinden yönetilir. Güncel 2026 model örnekleri için [`orc.config.example.json`](../../orc.config.example.json) dosyasına bakabilirsiniz (`claude-sonnet-5-5`, `gpt-6.2-sol`, `deepseek-v4-pro`, `gemini-3.5-flash-lite`).

## Bu Araç Kimin İçin DEĞİL?

- **Terminal erişimi olmayan yalnızca web/GUI sohbet arayüzleri:** `orcdeck`, shell komutu çalıştırabilen bir şef ajan veya yerel terminal gerektirir.
- **Kurumsal çok kiracılı iş akışı sunucuları:** Bulut üzerinde kalıcı durum makineleri ve RBAC kuyrukları arıyorsanız Temporal kullanın.
- **Tek model kullanan minimalistler:** Yalnızca tek bir kodlama ajanı kullanıyor ve çapraz model incelemesine ihtiyaç duymuyorsanız bu katmana ihtiyacınız yoktur.

## Topluluk ve Destek

- **Telegram Topluluğu:** [https://t.me/BigBull_App](https://t.me/BigBull_App)
- **Kreosus Destek:** [https://kreosus.com/f0rextasy](https://kreosus.com/f0rextasy)

## Star History

<a href="https://star-history.com/#F0Rextasy/orcdeck&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=F0Rextasy/orcdeck&type=Date" />
  </picture>
</a>

## Lisans

[MIT](../../LICENSE)

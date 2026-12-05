<p align="center">
  <img src="../../assets/logo.svg" alt="orcdeck logo" width="240" />
</p>

<h1 align="center">orcdeck</h1>

<p align="center">
  <strong>Makinenizdeki tüm kodlama ajanı CLI araçlarını ve LLM API'lerini tek bir <code>/orc</code> komutuyla, MCP sunucusu kurmadan ve sıfır bağımlılıkla orkestre edin.</strong>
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

Çoğu çoklu ajan kurulumu tek bir orkestra şefine sabitlenir, arka planda MCP sunucusu ayakta tutmayı gerektirir veya iki CLI ajanının aynı çalışma dizinini aynı anda ezmesine yol açar.

`orcdeck`, bunların yerine **şef bağımsız bir `/orc` Skill dosyası (`SKILL.md`)** ve **61 KiB sıfır bağımlılıklı Node.js CLI** sunar:

- **Her ajan şef olabilir:** `/orc` komutunu Claude Code, Antigravity (`agy`), Codex CLI veya OpenCode içinden çağırın. Aktif ajan şef olur; makinedeki diğer kurulu CLI araçları ve `.env` API anahtarları otomatik olarak alt işçi (worker) olur.
- **Otomatik keşif (`detect`):** `PATH` üzerindeki yerel CLI'ları (`claude`, `codex`, `agy`, `gemini`, `opencode`, `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh`) ve `.env` / `process.env` anahtarlarını tek bir gizli değeri bile ekrana yazmadan tarar.
- **Varsayılan yazma güvenliği:** Paralel çalışan işçiler `--worktree` izolasyonu verilmedikçe katı `read-only` modda çalışır. `orcdeck fanout`, aynı dizinde birden fazla yazıcı çalıştırmayı çıkış kodu `2` ile reddeder.
- **Güvenli Windows + POSIX çalıştırma:** Windows npm `.cmd` kısayollarını doğrudan arka plandaki Node giriş dosyasına çözer ve `shell: false` ile çalıştırır; `cmd.exe` tırnak hatalarını ve komut enjeksiyonunu önler.
- **Yerleşik korumalar:** Kesin zaman aşımı (`timeout`), UTF-8 güvenli `--max-bytes` kırpma, `ORC_DEPTH` sonsuz döngü engeli, otomatik `[REDACTED]` gizli anahtar maskeleme ve onay kapılı deploy.

## Mimari

![orcdeck orkestrasyon mimarisi](../../assets/architecture.svg)

## Gerçek Ölçülmüş Performans ve Boyut

`node bin/orcdeck.mjs bench --format markdown` komutuyla çevrimdışı olarak her yerde tekrarlanabilir (Windows 11, Node.js `v24.14.0` ölçümü):

| Metrik | Eşdeğer 8-Araçlı MCP | `orcdeck` (`/orc` Skill) | Fark |
|---|---:|---:|---:|
| `/orc` çağrılmadan önce boşta bağlam | 9,882 B (~2,671 tok) | 435 B (~118 tok) | **-95.6%** |
| İhtiyaç anında yüklenen tam skill | Her zaman yüklü | 3,620 B (~979 tok) | Aşamalı |
| Çalışma zamanı npm bağımlılığı | Değişken | **0** | Sıfır bağımlılık |
| Çekirdek boyut (`bin/` + `src/` + `SKILL.md`) | N/A | **60.6 KiB** (62,031 B) | Hafif |
| Canlı `detect` tarama süresi (`win32`) | N/A | **138.5 ms** | Hızlı yerel tarama |
| 3-işçili fanout (her biri 120 ms mock) | 577 ms (sıralı) | **225 ms** (paralel) | **2.56x hızlı** |

## Hızlı Kurulum (30 Saniye)

```bash
# 1. /orc skill'ini Claude Code, Antigravity, Codex ve OpenCode'a kurun
npx skills add F0Rextasy/orcdeck

# Veya orcdeck yerleşik kurucusuyla proje/global kurulum yapın
npx orcdeck init --target all --project

# 2. Makinenizdeki mevcut CLI ve API anahtarlarını görün
npx orcdeck detect

# 3. Kurulu işçilerle paralel read-only git diff incelemesi başlatın
npx orcdeck fanout --workers codex,deepseek,agy --mode review --diff --prompt "Hataları, uç durumları ve güvenlik açıklarını bul."
```

## `/orc` Modları

| Komut | Mod | Davranış |
|---|---|---|
| `/orc <görev>` | `auto` | Mevcut işçileri algılar, görevi sınıflandırır, tek yazıcı veya paralel okuyucularla çalıştırıp sentezler |
| `/orc review [odak]` | `review` | `git diff HEAD` üzerinde 2-3 işçiyi paralel (`read-only`) incelemeye sokar |
| `/orc debate <konu>` | `debate` | Mimari kararlar için paralel bağımsız görüşler toplar ve ödünleşimleri sentezler |
| `/orc plan <görev>` | `plan` | Dosyalara dokunmadan önce çoklu bakış açısıyla uygulama planı çıkarır |
| `/orc deploy [hedef]` | `deploy` | Algılanan deploy CLI'larını listeler ve açık kullanıcı onayı olmadan asla çalıştırmaz |

## Desteklenen İşçiler

| Kategori | İşçiler | Kimlik Doğrulama | Yazma Modu |
|---|---|---|---|
| **Kodlama CLI'ları** | `claude`, `codex`, `agy`, `gemini`, `opencode` | Mevcut yerel CLI oturumunuz | Tek yazıcı veya `--worktree` |
| **Doğrudan API'ler** | `deepseek`, `openrouter`, `openai`, `anthropic`, `gemini-api`, `ollama` | `.env`, `.env.local` veya `process.env` | Sadece okuma (analiz, review, debate) |
| **Deploy CLI'ları** | `vercel`, `wrangler`, `railway`, `flyctl`, `netlify`, `gh` | Yerel CLI oturumu | Yalnızca kullanıcı onayıyla |

## Opsiyonel Yapılandırma (`orc.config.json`)

Sıfır ayar ile çalışır. Varsayılan modelleri, zaman aşımını veya yönlendirme sırasını özelleştirmek için [`orc.config.example.json`](../../orc.config.example.json) dosyasını `orc.config.json` olarak proje köküne kopyalayabilirsiniz.

## Bu Araç Kimin İçin DEĞİL?

- **Terminal erişimi olmayan yalnızca web/GUI sohbet arayüzleri:** `orcdeck`, shell komutu çalıştırabilen bir şef ajan gerektirir.
- **Kurumsal çok kiracılı iş akışı sunucuları:** Bulut üzerinde kalıcı durum makineleri ve RBAC kuyrukları arıyorsanız Temporal veya özel bir orkestrasyon sunucusu kullanın.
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

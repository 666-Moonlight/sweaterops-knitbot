# 🎄 SweaterOps (Grandma's KnitBot 9000) — Hack-mas 2026 Submission Kit

Ready-to-post copy for the Fly.io Hack-mas 2026 submission form and social channels (X, Bluesky, LinkedIn, Reddit). Replace `https://github.com/666-Moonlight/sweaterops-knitbot` and `https://sweaterops-knitbot-calxg.sprites.app` with your repository and public Sprite links before posting.

---

## Hack-mas Form — Short Description (1–2 Sentences)

> **SweaterOps (Grandma's KnitBot 9000)** is a gloriously tacky, zero-secret persistent personal AI agent built for Fly.io Sprites 2 that triages GitHub repos, organizes Box cloud files, and knits festive daily briefs via Fly's managed OpenRouter connector — storing its memory ledger and gateway audit traces in SQLite on the Sprite's durable disk with **zero raw API keys inside the VM**. It features Fair Isle jacquard knit borders, twinkling holiday lights, a live Zero-Secret Vault Proof panel, and a persistent 3-level **Tackiness Dial** (*Cozy Knit → Maximum Sequin Chaos*).

---

## X (Twitter) Post

```text
I built SweaterOps (Grandma's KnitBot 9000) for @flydotio Hack-mas 2026 🧶🎄

A genuinely useful personal AI agent on Fly.io Sprites 2 wrapped in the loudest Fair Isle holiday sweater on the internet:
🐙 Triages GitHub repos & opens issues
📦 Organizes & searches Box cloud folders
🤖 Drafts festive daily briefs via Fly's managed OpenRouter connector
💾 Persists notes, runs & wake count in built-in SQLite on Sprite disk
🔐 0 raw API keys inside the Sprite — every call routes through http://sprite.internal/v1/gateway with live Zero-Secret Vault Proof!

Plus a 3-stage Tackiness Dial: Cozy Knit → MAXIMUM SEQUIN CHAOS ✨

Demo: https://sweaterops-knitbot-calxg.sprites.app
Code: https://github.com/666-Moonlight/sweaterops-knitbot

#Hackmas #Flyio #Sprites
```

---

## Bluesky Post

```text
Built SweaterOps (Grandma's KnitBot 9000) for @flydotio Hack-mas 2026! 🧶

It's a persistent personal AI agent running on Fly.io Sprites 2 with zero raw third-party credentials inside the microVM — GitHub triage, Box file organization, managed OpenRouter daily briefs, and custom API calls all flow through http://sprite.internal/v1/gateway with a live Zero-Secret Vault Audit + SQLite disk persistence across sleep/wake.

Oh, and it has twinkling fairy lights, knitted Fair Isle SVG borders, and a "Maximum Sequin Chaos" Tackiness Dial.

Live Sprite: https://sweaterops-knitbot-calxg.sprites.app
Repo: https://github.com/666-Moonlight/sweaterops-knitbot
```

---

## LinkedIn Post

```text
What happens when you combine zero-secret AI agent infrastructure with an aggressively tacky holiday sweater? 🧶🎄

For @flydotio Hack-mas 2026, I built **SweaterOps (Grandma's KnitBot 9000)** — a persistent personal AI agent designed specifically for Fly.io Sprites 2.

Why I loved building on Sprites 2 Connectors:
Instead of copying GitHub, Box, and OpenRouter tokens into a sandbox's `.env` file, SweaterOps auto-discovers attached connectors from `http://sprite.internal/v1/gateway/list` and routes every API call through the Sprites Gateway with zero `Authorization` headers leaving the Sprite. Credentials remain encrypted in Fly.io's control plane with deny-by-default path policies.

What KnitBot 9000 actually does:
• **Box Cloud Organizer**: Lists folders, searches files, recommends filing buckets for receipts/specs/assets, and creates folders through the Box connector.
• **GitHub Triage**: Summarizes active repositories, open issues/PRs, and opens new triage issues through the GitHub connector.
• **Festive Daily Brief**: Synthesizes GitHub + Box + personal ledger notes via Fly's managed OpenRouter connector and persists the digest to local SQLite (`node:sqlite`, zero runtime dependencies) so memory survives Sprite sleep/wake cycles.
• **Live Zero-Secret Vault Proof & Trace Inspector**: Audits `process.env` key names only (never values) and verifies 0 outbound auth headers across every logged gateway call.
• **Tackiness Dial**: Crank the Fair Isle sweater UI from "Cozy Knit" to "Maximum Sequin Chaos" (complete with pauseable twinkling lights and snowfall).

Live demo: https://sweaterops-knitbot-calxg.sprites.app
Source code: https://github.com/666-Moonlight/sweaterops-knitbot

#Flyio #Hackmas #AIAgents #CloudSecurity #DeveloperTools
```

---

## Reddit Post (r/programming, r/SideProject, or r/selfhosted)

**Title:** `I built "SweaterOps (Grandma's KnitBot 9000)" — a zero-secret persistent personal AI agent in an ugly Fair Isle sweater for Fly.io Hack-mas 2026 (@flydotio)`

```markdown
For Fly.io's Hack-mas 2026 hackathon (tag: @flydotio), I wanted to build a personal AI ops agent that actually takes advantage of **Fly.io Sprites 2** — durable microVM disk persistence + zero-secret **Sprites Connectors** — while going all-in for the Ugliest Sweater Award.

### How it works
- **Zero raw secrets in the VM**: On boot, the agent probes `http://sprite.internal/v1/gateway/list` (or falls back honestly to a local sandbox simulator off-Sprite). Every GitHub, Box, OpenRouter, and Custom API request goes to `<gateway>/<provider>/<connection_id>/<path>` with an explicit header guard that strips any `Authorization` header.
- **Live Zero-Secret Vault Proof (`/api/security-audit`)**: Scans `Object.keys(process.env)` (key names only — never values) and checks the SQLite gateway trace log to verify zero auth headers left the Sprite.
- **Durable SQLite with zero npm dependencies**: Runs on Node.js 22 built-in `node:sqlite` (`./data/sweaterops.db`), persisting your personal task/memory ledger, workflow runs, gateway traces, Knit-Mood, Tackiness Dial level, and Sprite wake count across sleep/wake.
- **Real workflows**:
  - **Box File Organizer**: Browse folders, search content, get categorized filing buckets, and create Box folders.
  - **GitHub Triage**: Inspect recent repos & open issues/PRs and open new issues directly via the gateway.
  - **Festive Daily Brief**: Combines GitHub + Box + SQLite ledger via Fly's managed OpenRouter connector.
  - **Custom API Caller**: Fire safe `GET`/`POST` calls against any custom connector returned by `/list`.
- **The Ugly Sweater UI**: Pure vanilla HTML/CSS/ES modules (zero build step), Fair Isle SVG knit bands, twinkling holiday lights (with pause button + `prefers-reduced-motion` support), knitted KnitBot SVG mascot, and a 3-stage **Tackiness Dial** (*Cozy Knit → Festive Jingle → Maximum Sequin Chaos*).

- Live Sprite demo: https://sweaterops-knitbot-calxg.sprites.app
- Source & 3-step Sprites 2 deploy script (`flyctl` / `ssh` / HTTP API `2026-12-01`): https://github.com/666-Moonlight/sweaterops-knitbot
```

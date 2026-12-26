# 🧶 SweaterOps — Grandma's KnitBot 9000

> **Live Fly.io Sprites 2 Demo:** https://sweaterops-knitbot-calxg.sprites.app  
> **GitHub Repository:** https://github.com/666-Moonlight/sweaterops-knitbot

> **A genuinely useful, zero-secret persistent personal AI agent for [Fly.io Sprites 2](https://docs.fly.io/sprites), stitched inside the world's loudest Fair Isle holiday sweater for [Fly.io Hack-mas 2026](https://fly.io/hackmas/).**

- 🎯 **Targeting**: **Grand Prize ($2,500)** · **The Ugliest Sweater Award ($1,000)** · **Box Partner Prize ($1,500)**
- 🔐 **Zero-Secret Architecture**: Zero raw GitHub, Box, OpenRouter, or Custom API credentials ever enter the Sprite environment or filesystem.
- 💾 **Durable Sprite Disk State**: Built-in Node.js 22 `node:sqlite` (`DATA_DIR/sweaterops.db`) persists your notes, reminders, generated briefs, Knit-Mood, Tackiness Dial level, wake counter, and full gateway audit log across Sprite sleep/wake cycles.
- ⚡ **Zero Runtime Dependencies & Zero Build Step**: Pure Node.js 22 ESM + vanilla HTML/CSS/ES modules — boots instantaneously on any Ubuntu Sprite.

---

## Architecture

```mermaid
flowchart LR
    U["User Browser (Ugly Fair Isle UI + Tackiness Dial)"] -->|"HTTPS (Sprites Public/Org URL)"| S

    subgraph Sprite["Fly.io Sprite 2 MicroVM (Zero Secrets Inside)"]
        S["SweaterOps Node.js 22 Server (:8080)"]
        A["KnitBot 9000 Agent + Routines"]
        DB[("Durable SQLite Disk\n./data/sweaterops.db\n(Notes, Runs, Traces, Wake #)")]
        AUD["Zero-Secret Audit\n(process.env KEY NAMES ONLY)"]
        S --> A
        S --> AUD
        A --> DB
        S --> DB
    end

    A -->|"GET /v1/gateway/list\n(NO Authorization header)"| GW
    A -->|"HTTP via Sprite Identity\nhttp://sprite.internal/v1/gateway/{provider}/{id}/{path}"| GW

    subgraph ControlPlane["Fly.io Sprites Control Plane (Encrypted Credentials + Deny-by-Default Policy)"]
        GW["Sprites Connector Gateway\n(Injects OAuth / Managed / API Keys)"]
    end

    GW -->|"Injected GitHub OAuth"| GH["GitHub API"]
    GW -->|"Injected Box OAuth"| BOX["Box Content Cloud API"]
    GW -->|"Managed OpenRouter Key"| OR["OpenRouter API"]
    GW -->|"Injected Custom Token"| CUST["Any Custom HTTP API"]
```

---

## Why Zero-Secret Sprites Connectors Matter

Most personal AI agents still dump `GITHUB_TOKEN`, `BOX_ACCESS_TOKEN`, and `OPENROUTER_API_KEY` into `.env` files inside the sandbox. If a prompt injection or rogue tool call reads the environment, every key is burned.

**SweaterOps never holds a single third-party token:**

1. **Dynamic Discovery**: On startup (and whenever you click **Re-probe Gateway**), SweaterOps auto-detects:
   - `SPRITES_GATEWAY_URL` (custom override), then
   - **Sprites 2 Gateway** (`http://sprite.internal/v1/gateway/list`), then
   - **Sprites 1 Gateway** (`https://api.sprites.dev/v1/gateway/list`), then
   - Honestly falls back to its built-in **Local Sandbox Simulator** when running off-Sprite (clearly badged in the UI as `SIMULATOR` vs `LIVE`).
2. **Strict No-Auth-Header Guard**: Every connector request routes strictly to `<gateway>/<provider>/<connection_id>/<path>` through a header sanitizer that strips any `Authorization`, `Proxy-Authorization`, `X-Api-Key`, or `X-Auth-Token` header before hitting the wire.
3. **Live Zero-Secret Vault Audit (`/api/security-audit`)**: Inspects `Object.keys(process.env)` **names only** (values are never read, logged, or serialized) and cross-checks SQLite `gateway_traces` to prove `0` outbound Authorization headers were sent from the Sprite.

---

## Features

| Capability | Description |
| --- | --- |
| **KnitBot 9000 Console & Routines** | Natural-language personal goal planner + 4 one-click routines: **Triage GitHub Repos**, **Sort Box Files**, **Generate Festive Daily Brief**, and **Run Zero-Secret Audit**. |
| **Box Cloud Organizer ($1,500 Box Prize)** | Browse root & nested Box folders (`folders/:id/items`), search Box content (`search?query=...`), get automated filing buckets (Finance/Receipts, Docs/Specs, Creative Assets), and create new folders (`POST folders`) without storing any Box credential in the Sprite. |
| **GitHub Triage Workbench** | List updated repositories, inspect open issues & PRs, and open new triage issues (`POST repos/:owner/:repo/issues`) through the Sprites Gateway. |
| **Managed OpenRouter Synthesis** | Powers KnitBot's natural-language planner & Festive Daily Brief via Fly's managed OpenRouter connector (`POST chat/completions`), with graceful deterministic fallback if no LLM connector is attached. |
| **Generic Custom API Caller** | Discover any custom connector returned by `/v1/gateway/list` and send safe `GET` or `POST` requests with live JSON response inspection. |
| **Persistent SQLite Ledger** | Notes, reminders, agent memories, and saved daily briefs stored in `DATA_DIR/sweaterops.db` with live wake-count tracking across Sprite sleep/wake cycles. |
| **Ugliest Holiday Sweater UI** | Authentic Fair Isle SVG/CSS jacquard knit borders, twinkling holiday lights (with WCAG pause button), knitted KnitBot 9000 SVG mascot, snowfall toggle, Knit-Mood switcher, and a 3-stage **Tackiness Dial** (*Cozy Knit* → *Festive Jingle* → *Maximum Sequin Chaos*) persisted in SQLite! |

---

## 3-Step Deployment to Fly.io Sprites 2

### Step 1 — Deploy SweaterOps to a Sprites 2 MicroVM

Pick whichever Fly.io Sprites 2 workflow you prefer (`flyctl`, plain `ssh`, or the `2026-12-01` HTTP API):

```bash
# Option A: flyctl (v0.5.34+)
./scripts/deploy-sprite.sh --mode flyctl --org <your-fly-org> --name sweaterops-knitbot

# Option B: Plain SSH (zero CLI install required)
./scripts/deploy-sprite.sh --mode ssh --org <your-fly-org> --name sweaterops-knitbot

# Option C: Sprites 2 HTTP API (Sprites-Api-Version: 2026-12-01)
SPRITES_TOKEN=<your-org-token> ./scripts/deploy-sprite.sh --mode api --name sweaterops-knitbot
```

> Tip: Add `--dry-run` to preview every deployment command before executing.

### Step 2 — Attach Connectors in the Fly.io Dashboard

1. Open **Fly.io Dashboard → Your Organization → Sprites → Connectors**.
2. Add any combination of:
   - **GitHub** (OAuth)
   - **Box** (OAuth — unlocks the Box File Organizer & Box partner prize workflow)
   - **OpenRouter** (one-click **Managed by Sprites** connector!)
   - **Custom API** (wrap any personal HTTP service)
3. Under each connector's **Access Configuration**, grant access to your `sweaterops-knitbot` Sprite (by name prefix or label).

### Step 3 — Open Your Sprite URL & Stitch!

1. Open `https://sweaterops-knitbot-<orgcode>.sprites.app/` (printed at the end of Step 1).
2. Click **Re-probe Gateway** — the top badge switches to **`LIVE · LIVE SPRITES 2 GATEWAY`** (`http://sprite.internal/v1/gateway`).
3. Click **Generate Festive Daily Brief**, **Sort Box Files**, or **Run Zero-Secret Audit**, and crank the **Tackiness Dial** to **Level 3: MAXIMUM SEQUIN CHAOS**!

---

## Local Sandbox Demo (Off-Sprite)

Requires **Node.js >= 22.5** (uses built-in `node:sqlite`, zero `npm install` needed):

```bash
# Start SweaterOps on http://localhost:8080 in honest Local Sandbox Simulator mode
npm start

# Run the complete automated test suite (SQLite persistence, Mock Sprites 2 Gateway, API routes, frontend integrity)
npm test
```

### Configuration Environment Variables (All Optional, Zero Secrets)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP server port (matches Fly Sprites `http` service) |
| `DATA_DIR` | `./data` | Directory (or `.db` path) for persistent SQLite storage (`sweaterops.db`) |
| `SPRITES_GATEWAY_URL` | *(auto-detect)* | Explicit gateway base URL (defaults to probing `http://sprite.internal/v1/gateway`, then `https://api.sprites.dev/v1/gateway`, then Local Sandbox Simulator) |
| `SPRITES_SIMULATOR_ONLY` | `0` | Set to `1` to skip network probing and start immediately in Simulator mode |

---

## Project Structure

```text
├── package.json              # Zero runtime dependencies, Node 22 ESM
├── scripts/
│   └── deploy-sprite.sh      # Sprites 2 deploy kit (flyctl / SSH / HTTP API 2026-12-01)
├── src/
│   ├── server.js             # Entrypoint (:8080) with graceful SIGTERM/SIGINT shutdown
│   ├── app.js                # HTTP API router, strict CSP/security headers, static server
│   ├── db.js                 # Built-in node:sqlite WAL persistence (notes, runs, traces, settings)
│   ├── gateway.js            # Auto-detecting Sprites Connector Gateway client + no-auth guard
│   ├── connectors.js         # GitHub, Box, OpenRouter, and Generic Custom API action handlers
│   ├── agent.js              # KnitBot 9000 personal agent routines & natural-language planner
│   ├── security-audit.js     # Zero-Secret Vault Audit (process.env key names only)
│   └── simulator.js          # Honest off-Sprite Local Sandbox Simulator
├── public/
│   ├── index.html            # Semantic HTML5 Fair Isle ugly sweater dashboard + native <dialog>s
│   ├── styles.css            # Knitted jacquard borders, twinkling lights, 3-level Tackiness Dial
│   ├── app.js                # Zero-innerHTML, Trusted-Types-safe vanilla ES module frontend
│   └── favicon.svg           # Knitted holiday sweater icon
├── test/                     # Automated node:test suite (db, mock gateway, API, frontend)
└── SUBMISSION_POSTS.md       # Ready-to-post social demos & Hack-mas form blurb
```

---

## License

MIT — knit responsibly and never stash raw API keys in your sweater pockets.

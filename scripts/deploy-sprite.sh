#!/usr/bin/env bash
set -euo pipefail

# SweaterOps (Grandma's KnitBot 9000) — Fly.io Sprites 2 Deployment Script
# Supports Sprites 2 HTTP API (Sprites-Api-Version: 2026-12-01), SSH (<org>@sprites.dev), or flyctl.
# Zero third-party API keys are ever copied into the Sprite.

MODE="flyctl"
ORG="${FLY_ORG:-}"
SPRITE_NAME="${SPRITE_NAME:-sweaterops-knitbot}"
REMOTE_DIR="/home/sprite/sweaterops"
URL_AUTH="public"
DRY_RUN="false"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
API_BASE="${SPRITES_API_BASE:-https://api.sprites.dev/v1}"
API_VERSION="2026-12-01"

usage() {
  cat <<'EOF'
Usage: ./scripts/deploy-sprite.sh [options]

Deploy SweaterOps (Grandma's KnitBot 9000) to a Fly.io Sprites 2 microVM.

Options:
  --mode <api|ssh|flyctl>   Deployment transport (default: flyctl)
  --org <slug>              Fly.io organization slug (required for ssh and flyctl)
  --name <sprite-name>      Sprite name (default: sweaterops-knitbot)
  --auth <public|org>       HTTP URL auth mode (default: public)
  --dry-run                 Print deployment actions without executing remote calls
  -h, --help                Show this help

Environment variables:
  SPRITES_TOKEN             Organization token (required for --mode api; never sent inside Sprite)
  FLY_ORG                   Default organization slug for --mode ssh or --mode flyctl
  SPRITE_NAME               Default Sprite name

Examples:
  ./scripts/deploy-sprite.sh --mode flyctl --org my-org --name sweaterops-knitbot
  ./scripts/deploy-sprite.sh --mode ssh    --org my-org --name sweaterops-knitbot
  SPRITES_TOKEN=... ./scripts/deploy-sprite.sh --mode api --name sweaterops-knitbot
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode) MODE="${2:-}"; shift 2 ;;
    --org) ORG="${2:-}"; shift 2 ;;
    --name) SPRITE_NAME="${2:-}"; shift 2 ;;
    --auth) URL_AUTH="${2:-public}"; shift 2 ;;
    --dry-run) DRY_RUN="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

case "$MODE" in
  api|ssh|flyctl) ;;
  *) echo "Invalid --mode '$MODE'. Use api, ssh, or flyctl." >&2; exit 1 ;;
esac

if [[ "$MODE" != "api" && -z "$ORG" ]]; then
  echo "Error: --org <slug> (or FLY_ORG) is required for --mode $MODE." >&2
  exit 1
fi

if [[ "$MODE" == "api" && "$DRY_RUN" != "true" && -z "${SPRITES_TOKEN:-}" ]]; then
  echo "Error: SPRITES_TOKEN environment variable is required for --mode api." >&2
  echo "Create an org token at https://fly.io/dashboard/<ORG>/sprites/tokens" >&2
  exit 1
fi

TMP_TAR="$(mktemp /tmp/sweaterops-XXXXXX.tar.gz)"
cleanup() { rm -f "$TMP_TAR"; }
trap cleanup EXIT

echo "🧶 Packaging SweaterOps from $PROJECT_DIR (zero runtime deps, zero secrets)..."
tar -czf "$TMP_TAR" \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='data' \
  --exclude='*.db' \
  --exclude='*.db-wal' \
  --exclude='*.db-shm' \
  --exclude='.env' \
  --exclude='.env.*' \
  -C "$PROJECT_DIR" \
  package.json src public README.md

# Setup command run inside the Sprite (verifies Node 22+, unpacks code, creates persistent data dir)
read -r -d '' REMOTE_SETUP_CMD <<EOF || true
set -euo pipefail
mkdir -p "$REMOTE_DIR" "$REMOTE_DIR/data"
tar -xzf /tmp/sweaterops.tar.gz -C "$REMOTE_DIR"
rm -f /tmp/sweaterops.tar.gz
if ! command -v node >/dev/null 2>&1 || [ "\$(node -p 'Number(process.versions.node.split(\".\")[0])')" -lt 22 ]; then
  echo "Installing Node.js 22 LTS for built-in node:sqlite..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
cat <<'RUNNER' > "$REMOTE_DIR/run.sh"
#!/usr/bin/env bash
set -euo pipefail
cd "$REMOTE_DIR"
export PORT="\${PORT:-8080}"
export DATA_DIR="\${DATA_DIR:-$REMOTE_DIR/data}"
exec node "$REMOTE_DIR/src/server.js"
RUNNER
chmod +x "$REMOTE_DIR/run.sh"
node -v
EOF

run_cmd() {
  if [[ "$DRY_RUN" == "true" ]]; then
    printf '[dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

if [[ "$MODE" == "flyctl" ]]; then
  echo "🚀 Deploying '$SPRITE_NAME' via flyctl (org: $ORG)..."
  run_cmd fly sprites create -o "$ORG" "$SPRITE_NAME" --skip-console || true
  run_cmd fly sprites file push -o "$ORG" -s "$SPRITE_NAME" "$TMP_TAR" /tmp/sweaterops.tar.gz
  run_cmd fly sprites exec -o "$ORG" -s "$SPRITE_NAME" --timeout 5m -- sh -lc "$REMOTE_SETUP_CMD"
  run_cmd fly sprites services register -o "$ORG" -s "$SPRITE_NAME" http --port 8080 -- "$REMOTE_DIR/run.sh"
  if [[ "$URL_AUTH" == "public" ]]; then
    run_cmd fly sprites config update -o "$ORG" "$SPRITE_NAME" --url-auth public
  fi
  run_cmd fly sprites info -o "$ORG" "$SPRITE_NAME"

elif [[ "$MODE" == "ssh" ]]; then
  CTRL_HOST="${ORG}@sprites.dev"
  SPRITE_HOST="${SPRITE_NAME}--default--${ORG}@sprites.dev"
  echo "🚀 Deploying '$SPRITE_NAME' via Sprites 2 SSH ($CTRL_HOST)..."
  run_cmd ssh -T "$CTRL_HOST" sprite create "$SPRITE_NAME" || true
  run_cmd scp "$TMP_TAR" "${SPRITE_HOST}:/tmp/sweaterops.tar.gz"
  run_cmd ssh -T "$CTRL_HOST" sprite exec "$SPRITE_NAME" --timeout-ms 300000 -- "$REMOTE_SETUP_CMD"
  run_cmd ssh -T "$CTRL_HOST" sprite service register "$SPRITE_NAME" http --port 8080 --protocol http -- "$REMOTE_DIR/run.sh"
  if [[ "$URL_AUTH" == "public" ]]; then
    run_cmd ssh -T "$CTRL_HOST" sprite update "$SPRITE_NAME" --public
  fi
  run_cmd ssh -T "$CTRL_HOST" sprite get "$SPRITE_NAME"

elif [[ "$MODE" == "api" ]]; then
  echo "🚀 Deploying '$SPRITE_NAME' via Sprites 2 HTTP API (Sprites-Api-Version: $API_VERSION)..."
  if [[ "$DRY_RUN" == "true" ]]; then
    echo "[dry-run] POST $API_BASE/sprites (Sprites-Api-Version: $API_VERSION) {\"name\":\"$SPRITE_NAME\"}"
    echo "[dry-run] PUT  $API_BASE/sprites/$SPRITE_NAME/fs/write?path=/tmp/sweaterops.tar.gz"
    echo "[dry-run] POST $API_BASE/sprites/$SPRITE_NAME/exec (unpack + verify Node 22)"
    echo "[dry-run] PUT  $API_BASE/sprites/$SPRITE_NAME/services/http (port 8080 -> $REMOTE_DIR/run.sh)"
    echo "[dry-run] PUT  $API_BASE/sprites/$SPRITE_NAME (url_settings.auth=$URL_AUTH)"
    echo "[dry-run] GET  $API_BASE/sprites/$SPRITE_NAME"
  else
    # Pass Authorization header via curl stdin config so token never appears in process args
    curl_auth_cfg() {
      printf 'header = "Authorization: Bearer %s"\n' "$SPRITES_TOKEN"
      printf 'header = "Sprites-Api-Version: %s"\n' "$API_VERSION"
    }

    echo "1/5 Creating Sprite '$SPRITE_NAME'..."
    curl_auth_cfg | curl -fsS -K - -X POST "$API_BASE/sprites" \
      -H "Content-Type: application/json" \
      -d "{\"name\":\"$SPRITE_NAME\"}" || true

    echo "2/5 Uploading SweaterOps bundle..."
    curl_auth_cfg | curl -fsS -K - -X PUT "$API_BASE/sprites/$SPRITE_NAME/fs/write?path=/tmp/sweaterops.tar.gz" \
      -H "Content-Type: application/octet-stream" \
      --data-binary "@$TMP_TAR"

    echo "3/5 Unpacking and verifying Node 22..."
    EXEC_PAYLOAD="$(node -e 'console.log(JSON.stringify({ argv: ["/bin/sh", "-lc", process.argv[1]], timeout_ms: 300000 }))' "$REMOTE_SETUP_CMD")"
    curl_auth_cfg | curl -fsS -K - -X POST "$API_BASE/sprites/$SPRITE_NAME/exec" \
      -H "Content-Type: application/json" \
      -d "$EXEC_PAYLOAD"

    echo "4/5 Registering HTTP service on port 8080..."
    SERVICE_PAYLOAD="$(node -e 'console.log(JSON.stringify({ endpoint: { port: 8080, protocol: "http" }, process: { argv: [process.argv[1]] } }))' "$REMOTE_DIR/run.sh")"
    curl_auth_cfg | curl -fsS -K - -X PUT "$API_BASE/sprites/$SPRITE_NAME/services/http" \
      -H "Content-Type: application/json" \
      -d "$SERVICE_PAYLOAD"

    if [[ "$URL_AUTH" == "public" ]]; then
      echo "5/5 Enabling public Sprite URL..."
      curl_auth_cfg | curl -fsS -K - -X PUT "$API_BASE/sprites/$SPRITE_NAME" \
        -H "Content-Type: application/json" \
        -d '{"url_settings":{"auth":"public"}}'
    fi

    echo "Fetching Sprite status..."
    curl_auth_cfg | curl -fsS -K - "$API_BASE/sprites/$SPRITE_NAME"
    echo ""
  fi
fi

cat <<'NEXT'

🎄 Next Step — Attach Zero-Secret Connectors (NO API keys inside the Sprite!):
  1. Open Fly.io Dashboard -> Your Org -> Sprites -> Connectors.
  2. Attach any combination of:
     - GitHub (OAuth)
     - Box (OAuth — targets the $1,500 Box Hack-mas partner prize!)
     - OpenRouter (1-click Managed Connector by Sprites!)
     - Custom API (any token-authenticated HTTP API)
  3. Grant access to Sprite "$SPRITE_NAME" under Access Configuration.
  4. Open your Sprite URL and click "Re-probe Gateway" — KnitBot 9000 will auto-discover every connector via http://sprite.internal/v1/gateway/list!
NEXT

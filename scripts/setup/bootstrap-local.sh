#!/usr/bin/env bash
# Bootstrap a local Priaxis checkout for first-time use.
#
# Safe to re-run. It creates .env from .env.example when needed, generates a
# local bridge token, keeps BRIDGE_TOKEN and VITE_BRIDGE_TOKEN in sync, and
# installs npm dependencies.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$ROOT/.env"
ENV_EXAMPLE="$ROOT/.env.example"
SKIP_INSTALL=false

for arg in "$@"; do
  case "$arg" in
    --skip-install)
      SKIP_INSTALL=true
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: bash scripts/setup/bootstrap-local.sh [--skip-install]" >&2
      exit 2
      ;;
  esac
done

if [ ! -f "$ENV_EXAMPLE" ]; then
  echo "Missing .env.example at $ENV_EXAMPLE" >&2
  exit 1
fi

if [ ! -f "$ENV_FILE" ]; then
  cp "$ENV_EXAMPLE" "$ENV_FILE"
  echo "Created .env from .env.example"
else
  echo ".env already exists; preserving existing custom values"
fi

TOKEN_FILE="$(mktemp)"
trap 'rm -f "$TOKEN_FILE"' EXIT

cd "$ROOT"
node - "$TOKEN_FILE" <<'NODE'
const fs = require('node:fs');
const crypto = require('node:crypto');

const envPath = '.env';
const tokenPath = process.argv[2];
const content = fs.readFileSync(envPath, 'utf8');

function readKey(name) {
  const match = content.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : '';
}

function isPlaceholder(value) {
  return !value || value.includes('replace-with') || value.includes('your_') || value === 'changeme';
}

const existingBridgeToken = readKey('BRIDGE_TOKEN');
const existingViteToken = readKey('VITE_BRIDGE_TOKEN');
const token = !isPlaceholder(existingBridgeToken)
  ? existingBridgeToken
  : (!isPlaceholder(existingViteToken) ? existingViteToken : crypto.randomBytes(32).toString('hex'));

const desired = {
  BRIDGE_TOKEN: token,
  VITE_BRIDGE_TOKEN: token,
  BRIDGE_REQUIRE_TOKEN: 'true',
  BRIDGE_PORT: readKey('BRIDGE_PORT') || '3002',
  VITE_BRIDGE_PORT: readKey('VITE_BRIDGE_PORT') || '3002',
  BRIDGE_HOST: readKey('BRIDGE_HOST') || '127.0.0.1',
  BRIDGE_ALLOWED_ORIGINS: readKey('BRIDGE_ALLOWED_ORIGINS') || 'http://localhost:3001,http://127.0.0.1:3001',
  BRIDGE_JSON_LIMIT: readKey('BRIDGE_JSON_LIMIT') || '10mb',
};

let next = content;
for (const [key, value] of Object.entries(desired)) {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  if (pattern.test(next)) {
    next = next.replace(pattern, line);
  } else {
    next += `${next.endsWith('\n') ? '' : '\n'}${line}\n`;
  }
}

fs.writeFileSync(envPath, next);
fs.writeFileSync(tokenPath, token);
NODE
TOKEN="$(cat "$TOKEN_FILE")"

echo "Configured bridge token in .env"
echo "Token preview: ${TOKEN:0:8}..."

if [ "$SKIP_INSTALL" = false ]; then
  echo "Installing npm dependencies..."
  cd "$ROOT"
  npm install
else
  echo "Skipping npm install"
fi

cat <<'EOF'

Setup complete.

Next:
  npm run dev
  open http://localhost:3001

Optional checks:
  npm run check:fast
  npm run build
EOF

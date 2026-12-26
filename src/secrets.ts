import { randomBytes } from 'node:crypto'

import { DEMO_ENCRYPTION_KEY, providerEnv } from './catalog.js'
import type { SecretGroup } from './types.js'
import type { ProjectOptions } from './types.js'

export function secretGroups(
  options: Pick<ProjectOptions, 'harnesses' | 'providers' | 'searxng' | 'queue'> &
    Partial<Pick<ProjectOptions, 'ollama' | 'serve'>>,
): SecretGroup[] {
  const groups: SecretGroup[] = []
  if (options.harnesses.includes('n8n')) {
    groups.push(
      { keys: ['N8N_RUNNERS_AUTH_TOKEN'] },
      { keys: ['SANDBOX_API_KEYS', 'N8N_SANDBOX_SERVICE_API_KEY'] },
      { keys: ['SANDBOX_API_RUNNER_REGISTRATION_TOKEN', 'SANDBOX_RUNNER_REGISTRATION_TOKEN'] },
      { keys: ['SANDBOX_API_RUNNER_API_KEY', 'SANDBOX_RUNNER_API_KEYS'] },
      { keys: ['POSTGRES_PASSWORD'] },
      { keys: ['N8N_USER_MANAGEMENT_JWT_SECRET'] },
      { keys: ['N8N_ENCRYPTION_KEY'], literal: DEMO_ENCRYPTION_KEY },
    )
    if (options.searxng) groups.push({ keys: ['SEARXNG_SECRET'] })
    if (options.queue) groups.push({ keys: ['REDIS_PASSWORD'] })
  }
  if (options.harnesses.includes('hermes')) {
    groups.push({ keys: ['API_SERVER_KEY'] })
  }
  if (options.harnesses.includes('nod')) {
    groups.push({ keys: ['NOD_AUTH_TOKEN'] }, { keys: ['NOD_VAULT_KEY'], format: 'base64' }, { keys: ['NOD_POSTGRES_PASSWORD'] })
  }
  if (options.ollama && options.serve === 'vllm') {
    groups.push({ keys: ['HF_TOKEN'], literal: '' })
  }
  for (const provider of options.providers) {
    const env = providerEnv(provider)
    if (env) groups.push({ keys: [env], literal: '' })
  }
  return groups
}

export function createSecretValues(
  options: Pick<ProjectOptions, 'harnesses' | 'providers' | 'providerKeys' | 'searxng' | 'queue'> &
    Partial<Pick<ProjectOptions, 'ollama' | 'serve' | 'hfToken'>>,
  rng: (format?: 'hex' | 'base64') => string = defaultSecret,
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const group of secretGroups(options)) {
    const literal = group.literal
    const generated = literal === undefined ? rng(group.format ?? 'hex') : literal
    for (const key of group.keys) {
      if (key === 'HF_TOKEN') {
        values[key] = options.hfToken || options.providerKeys[key] || ''
      } else if (options.providerKeys[key]) {
        values[key] = options.providerKeys[key]
      } else if (literal === '') {
        values[key] = options.providerKeys[key] ?? ''
      } else {
        values[key] = generated
      }
    }
  }
  return values
}

export function defaultSecret(format: 'hex' | 'base64' = 'hex'): string {
  const bytes = randomBytes(32)
  return format === 'base64' ? bytes.toString('base64') : bytes.toString('hex')
}

export function renderGenSecretsScript(): string {
  return `#!/bin/sh
# Refresh generated secrets in .env. Provider API keys are left untouched.
# N8N_ENCRYPTION_KEY stays at the demo value unless you pass --rotate-encryption-key.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
ENV_FILE="\${ROOT}/.env"
ROTATE_ENCRYPTION_KEY=0

for arg in "$@"; do
  case "$arg" in
  --rotate-encryption-key) ROTATE_ENCRYPTION_KEY=1 ;;
  -h | --help)
    printf '%s\\n' "Usage: ./scripts/gen-secrets.sh [--rotate-encryption-key]"
    exit 0
    ;;
  *)
    printf 'Unknown option: %s\\n' "$arg" >&2
    exit 1
    ;;
  esac
done

if [ ! -f "$ENV_FILE" ]; then
  printf 'Missing %s\\n' "$ENV_FILE" >&2
  exit 1
fi

gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    od -An -N32 -tx1 /dev/urandom | tr -d ' \\n'
  fi
}

set_env() {
  key="$1"
  value="$2"
  tmp="\${ENV_FILE}.tmp"
  if grep -q "^\${key}=" "$ENV_FILE"; then
    sed "s|^\${key}=.*|\${key}=\${value}|" "$ENV_FILE" >"$tmp"
    mv "$tmp" "$ENV_FILE"
  fi
}

rotate_if_present() {
  key="$1"
  if grep -q "^\${key}=" "$ENV_FILE"; then
    set_env "$key" "$(gen_secret)"
  fi
}

rotate_pair() {
  left="$1"
  right="$2"
  if grep -q "^\${left}=" "$ENV_FILE"; then
    value="$(gen_secret)"
    set_env "$left" "$value"
    set_env "$right" "$value"
  fi
}

rotate_if_present N8N_RUNNERS_AUTH_TOKEN
rotate_if_present SEARXNG_SECRET
rotate_pair REDIS_PASSWORD QUEUE_BULL_REDIS_PASSWORD
rotate_pair SANDBOX_API_KEYS N8N_SANDBOX_SERVICE_API_KEY
rotate_pair SANDBOX_API_RUNNER_REGISTRATION_TOKEN SANDBOX_RUNNER_REGISTRATION_TOKEN
rotate_pair SANDBOX_API_RUNNER_API_KEY SANDBOX_RUNNER_API_KEYS
rotate_if_present POSTGRES_PASSWORD
rotate_if_present N8N_USER_MANAGEMENT_JWT_SECRET
rotate_if_present API_SERVER_KEY
rotate_if_present NOD_AUTH_TOKEN
if grep -q '^NOD_VAULT_KEY=' "$ENV_FILE"; then
  if command -v openssl >/dev/null 2>&1; then
    set_env NOD_VAULT_KEY "$(openssl rand -base64 32 | tr -d '\\n')"
  elif command -v node >/dev/null 2>&1; then
    set_env NOD_VAULT_KEY "$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64"))')"
  else
    printf 'openssl or node is required to rotate NOD_VAULT_KEY\\n' >&2
    exit 1
  fi
fi
rotate_if_present NOD_POSTGRES_PASSWORD

if [ "$ROTATE_ENCRYPTION_KEY" -eq 1 ]; then
  set_env N8N_ENCRYPTION_KEY "$(gen_secret)"
  printf 'Rotated N8N_ENCRYPTION_KEY. Demo credentials will not decrypt until you recreate them.\\n'
else
  if grep -q '^N8N_ENCRYPTION_KEY=' "$ENV_FILE"; then
    set_env N8N_ENCRYPTION_KEY '${DEMO_ENCRYPTION_KEY}'
    printf 'Kept the demo N8N_ENCRYPTION_KEY so bundled credentials still decrypt.\\n'
  fi
fi

chmod 600 "$ENV_FILE" 2>/dev/null || true
printf 'Updated secrets in %s\\n' "$ENV_FILE"
`
}

export function renderSetupHermesScript(): string {
  return `#!/bin/sh
# Pull the Hermes image and confirm hermes/config.yaml is the file the gateway mounts.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -f "$ROOT/.env" ]; then
  printf 'Missing %s\\n' "$ROOT/.env" >&2
  exit 1
fi
if [ ! -f "$ROOT/hermes/config.yaml" ]; then
  printf 'Missing %s\\n' "$ROOT/hermes/config.yaml" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. "$ROOT/.env"
set +a

if ! command -v docker >/dev/null 2>&1; then
  printf 'docker is required to install the Hermes image\\n' >&2
  exit 1
fi
docker version >/dev/null

IMAGE="nousresearch/hermes-agent:\${HERMES_TAG:-v1.1.1}"
docker pull "$IMAGE"
docker run --rm \\
  -v "$ROOT/hermes/config.yaml:/opt/data/config.yaml:ro" \\
  --env-file "$ROOT/.env" \\
  "$IMAGE" \\
  --version
docker compose --profile hermes config --quiet
printf 'Hermes image %s is installed. hermes/config.yaml is mounted at /opt/data/config.yaml.\\n' "$IMAGE"
`
}

export function renderSetupNodScript(): string {
  return `#!/bin/sh
# Clone n8n-io/nod, build the server, browser, and workspace images, and copy the Docker proxy.
# Nod does not publish those images. See https://nod.n8n.io/docs/deploy/self-host/
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -f "$ROOT/.env" ]; then
  printf 'Missing %s\\n' "$ROOT/.env" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. "$ROOT/.env"
set +a

URL="\${NOD_GIT_URL:-https://github.com/n8n-io/nod.git}"
if ! command -v git >/dev/null 2>&1; then
  printf 'git is required to clone %s\\n' "$URL" >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  printf 'docker is required to build the Nod images\\n' >&2
  exit 1
fi
docker version >/dev/null

# The Nod Dockerfiles use BuildKit heredocs. The legacy builder stops at the runtime copy.
export DOCKER_BUILDKIT=1

DEST="$ROOT/.nod-src"
REF="\${NOD_GIT_REF:-main}"
TAG="\${NOD_IMAGE_TAG:-local}"

if [ ! -d "$DEST/.git" ]; then
  git clone --depth 1 --branch "$REF" "$URL" "$DEST"
else
  printf 'Using existing %s\\n' "$DEST"
fi

docker build -t "nod-server:\${TAG}" -f "$DEST/deployment/self-host/Dockerfile" "$DEST"
docker build -t "nod-browser:\${TAG}" -f "$DEST/Dockerfile.browser" "$DEST"
docker build -t "nod-workspace:\${TAG}" -f "$DEST/Dockerfile.workspace" "$DEST"

mkdir -p "$ROOT/nod"
cp "$DEST/deployment/self-host/docker-proxy.mjs" "$ROOT/nod/docker-proxy.mjs"

docker compose --profile nod config --quiet
printf 'Built nod-server:%s, nod-browser:%s, and nod-workspace:%s\\n' "$TAG" "$TAG" "$TAG"
printf 'Start Nod with: docker compose --profile nod up -d\\n'
`
}

export function renderCheckScript(options: ProjectOptions): string {
  const probes: string[] = []
  if (options.harnesses.includes('n8n')) {
    probes.push(`probe n8n "http://127.0.0.1:\${N8N_PORT:-${options.ports.n8n}}/healthz"`)
  }
  if (options.ollama && options.serve === 'vllm') {
    probes.push(`probe vllm "http://127.0.0.1:\${VLLM_PORT:-${options.ports.vllm}}/v1/models"`)
  } else if (options.ollama) {
    probes.push(`probe ollama "http://127.0.0.1:\${OLLAMA_PORT:-${options.ports.ollama}}/v1/models"`)
  }
  if (options.rag) {
    probes.push(`probe qdrant "http://127.0.0.1:\${QDRANT_PORT:-${options.ports.qdrant}}/collections"`)
  }
  if (options.searxng) {
    probes.push(`probe searxng "http://127.0.0.1:\${SEARXNG_PORT:-${options.ports.searxng}}/"`)
  }
  if (options.harnesses.includes('hermes')) {
    probes.push(`probe hermes "http://127.0.0.1:\${HERMES_PORT:-${options.ports.hermes}}/health"`)
  }
  if (options.webui) {
    probes.push(`probe webui "http://127.0.0.1:\${OPEN_WEBUI_PORT:-${options.ports.webui}}/"`)
  }
  if (options.harnesses.includes('nod')) {
    probes.push(
      `probe nod "http://127.0.0.1:\${NOD_PORT:-${options.ports.nod}}/api/health" "\${NOD_AUTH_TOKEN:-}"`,
    )
  }
  if (options.panel) {
    probes.push(`probe panel "http://127.0.0.1:\${PANEL_PORT:-${options.ports.panel}}/api/state"`)
  }
  if (options.caddy) {
    probes.push(`probe caddy "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/"`)
    if (options.harnesses.includes('n8n')) {
      probes.push(`probe caddy-n8n "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/n8n/healthz"`)
    }
    if (options.ollama && options.serve === 'vllm') {
      probes.push(`probe caddy-vllm "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/vllm/v1/models"`)
    } else if (options.ollama) {
      probes.push(`probe caddy-ollama "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/ollama/api/tags"`)
    }
    if (options.rag) {
      probes.push(`probe caddy-qdrant "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/qdrant/collections"`)
    }
    if (options.searxng) {
      probes.push(`probe caddy-searxng "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/searxng/"`)
    }
    if (options.harnesses.includes('hermes')) {
      probes.push(`probe caddy-hermes "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/hermes/health"`)
    }
    if (options.harnesses.includes('nod')) {
      probes.push(
        `probe caddy-nod "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/nod/api/health" "\${NOD_AUTH_TOKEN:-}"`,
      )
    }
    if (options.webui) {
      probes.push(`probe caddy-webui "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/webui/"`)
    }
    if (options.panel) {
      probes.push(`probe caddy-panel "http://127.0.0.1:\${CADDY_PORT:-${options.ports.caddy}}/panel/api/state"`)
    }
  }
  const body = probes.length > 0 ? probes.join('\n') : 'printf "No host endpoints were selected.\\n"'
  return `#!/bin/sh
# Probe the host endpoints this project publishes. Prints status codes only.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/.env"
  set +a
fi

if ! command -v curl >/dev/null 2>&1; then
  printf 'curl is required\\n' >&2
  exit 1
fi

failed=0

probe() {
  name="$1"
  url="$2"
  auth="\${3:-}"
  if [ -n "$auth" ]; then
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 -H "Authorization: Bearer $auth" "$url" 2>/dev/null || true)"
  else
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$url" 2>/dev/null || true)"
  fi
  case "$code" in
  2??)
    printf '%-7s ok    %s (%s)\\n' "$name" "$url" "$code"
    ;;
  *)
    if [ -z "$code" ] || [ "$code" = "000" ]; then
      code="unreachable"
    fi
    printf '%-7s DOWN  %s (%s)\\n' "$name" "$url" "$code"
    failed=1
    ;;
  esac
}

${body}

exit "$failed"
`
}

import { randomBytes } from 'node:crypto'

import { DEMO_ENCRYPTION_KEY, providerEnv } from './catalog.js'
import type { SecretGroup } from './types.js'
import type { ProjectOptions } from './types.js'

export function secretGroups(options: Pick<ProjectOptions, 'harnesses' | 'providers'>): SecretGroup[] {
  const groups: SecretGroup[] = []
  if (options.harnesses.includes('n8n')) {
    groups.push(
      { keys: ['N8N_RUNNERS_AUTH_TOKEN'] },
      { keys: ['SEARXNG_SECRET'] },
      { keys: ['SANDBOX_API_KEYS', 'N8N_SANDBOX_SERVICE_API_KEY'] },
      { keys: ['SANDBOX_API_RUNNER_REGISTRATION_TOKEN', 'SANDBOX_RUNNER_REGISTRATION_TOKEN'] },
      { keys: ['SANDBOX_API_RUNNER_API_KEY', 'SANDBOX_RUNNER_API_KEYS'] },
      { keys: ['POSTGRES_PASSWORD'] },
      { keys: ['N8N_USER_MANAGEMENT_JWT_SECRET'] },
      { keys: ['N8N_ENCRYPTION_KEY'], literal: DEMO_ENCRYPTION_KEY },
    )
  }
  if (options.harnesses.includes('hermes')) {
    groups.push({ keys: ['HERMES_API_SERVER_KEY'] })
  }
  if (options.harnesses.includes('nod')) {
    groups.push({ keys: ['NOD_AUTH_TOKEN'] }, { keys: ['NOD_VAULT_KEY'] }, { keys: ['NOD_POSTGRES_PASSWORD'] })
  }
  for (const provider of options.providers) {
    const env = providerEnv(provider)
    if (env) groups.push({ keys: [env], literal: '' })
  }
  return groups
}

export function createSecretValues(
  options: Pick<ProjectOptions, 'harnesses' | 'providers' | 'providerKeys'>,
  rng: () => string = defaultSecret,
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const group of secretGroups(options)) {
    const literal = group.literal
    const generated = literal === undefined ? rng() : literal
    for (const key of group.keys) {
      if (options.providerKeys[key]) {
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

export function defaultSecret(): string {
  return randomBytes(32).toString('hex')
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
rotate_pair SANDBOX_API_KEYS N8N_SANDBOX_SERVICE_API_KEY
rotate_pair SANDBOX_API_RUNNER_REGISTRATION_TOKEN SANDBOX_RUNNER_REGISTRATION_TOKEN
rotate_pair SANDBOX_API_RUNNER_API_KEY SANDBOX_RUNNER_API_KEYS
rotate_if_present POSTGRES_PASSWORD
rotate_if_present N8N_USER_MANAGEMENT_JWT_SECRET
rotate_if_present HERMES_API_SERVER_KEY
rotate_if_present NOD_AUTH_TOKEN
rotate_if_present NOD_VAULT_KEY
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

export function renderPrepareNodScript(): string {
  return `#!/bin/sh
# Nod does not publish a registry image. This clones the upstream repo and
# builds nod-server:local. The workspace and browser containers still come
# from Nod's own self-host compose: https://nod.n8n.io/docs/deploy/self-host/
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
DEST="\${ROOT}/.nod-src"
REF="\${NOD_GIT_REF:-main}"
IMAGE="\${NOD_IMAGE:-nod-server:local}"

if ! command -v git >/dev/null 2>&1; then
  printf 'git is required to clone https://github.com/n8n-io/nod\\n' >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  printf 'docker is required to build %s\\n' "$IMAGE" >&2
  exit 1
fi

if [ ! -d "$DEST/.git" ]; then
  git clone --depth 1 --branch "$REF" https://github.com/n8n-io/nod.git "$DEST"
else
  printf 'Using existing %s\\n' "$DEST"
fi

docker build -t "$IMAGE" -f "$DEST/deployment/self-host/Dockerfile" "$DEST"
printf 'Built %s\\n' "$IMAGE"
printf 'Start Nod with: docker compose --profile nod up -d\\n'
`
}

export function renderCheckScript(options: ProjectOptions): string {
  const probes: string[] = []
  if (options.harnesses.includes('n8n')) {
    probes.push(`probe n8n "http://127.0.0.1:\${N8N_PORT:-${options.ports.n8n}}/healthz"`)
  }
  if (options.ollama) {
    probes.push(`probe ollama "http://127.0.0.1:\${OLLAMA_PORT:-${options.ports.ollama}}/v1/models"`)
  }
  if (options.rag) {
    probes.push(`probe qdrant "http://127.0.0.1:\${QDRANT_PORT:-${options.ports.qdrant}}/collections"`)
  }
  if (options.harnesses.includes('hermes')) {
    probes.push(`probe hermes "http://127.0.0.1:\${HERMES_PORT:-${options.ports.hermes}}/health"`)
  }
  if (options.webui) {
    probes.push(`probe webui "http://127.0.0.1:\${OPEN_WEBUI_PORT:-${options.ports.webui}}/"`)
  }
  if (options.harnesses.includes('nod')) {
    probes.push(`probe nod "http://127.0.0.1:\${NOD_PORT:-${options.ports.nod}}/"`)
  }
  const body = probes.length > 0 ? probes.join('\n') : 'printf "No host endpoints were selected.\\n"'
  return `#!/bin/sh
# Probe the host endpoints this project publishes. Prints status codes only.
set -eu

if ! command -v curl >/dev/null 2>&1; then
  printf 'curl is required\\n' >&2
  exit 1
fi

failed=0

probe() {
  name="$1"
  url="$2"
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$url" 2>/dev/null || true)"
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

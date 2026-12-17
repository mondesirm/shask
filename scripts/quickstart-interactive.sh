#!/usr/bin/env bash
# Clone @mondesirm/create-shask, build it, and open the prompts with the arguments the caller passed.
set -euo pipefail

die() {
  printf 'quickstart: %s\n' "$*" >&2
  exit 1
}

if ! command -v node >/dev/null 2>&1; then
  die "node is not on PATH. Install Node.js 20 or newer."
fi

if ! node_version="$(node -v)"; then
  die "node failed to run. Install Node.js 20 or newer."
fi

node_major="${node_version#v}"
node_major="${node_major%%.*}"
case "$node_major" in
  ''|*[!0-9]*)
    die "could not read a Node.js major version from '${node_version}'. Install Node.js 20 or newer."
    ;;
esac
if [ "$node_major" -lt 20 ]; then
  die "Node.js 20 or newer is required (found ${node_version})."
fi

if ! command -v npm >/dev/null 2>&1; then
  die "npm is not on PATH. Install Node.js 20 or newer, which includes npm."
fi

if ! command -v git >/dev/null 2>&1; then
  die "git is not on PATH."
fi

if ! docker compose version >/dev/null 2>&1; then
  die "docker compose is not available. Install Docker Engine with Compose v2 and check 'docker compose version'."
fi

src="${SHASK_SRC:-$HOME/shask-src}"

if [ -e "$src" ]; then
  die "clone directory already exists: ${src}. Set SHASK_SRC to a new path, or remove that directory."
fi

mkdir -p "$(dirname "$src")"
printf 'Cloning https://github.com/mondesirm/shask.git into %s\n' "$src"
git clone --depth 1 https://github.com/mondesirm/shask.git "$src" </dev/null

cd "$src"
printf 'Installing dependencies and building @mondesirm/create-shask\n'
npm install </dev/null
npm run build </dev/null

printf 'Starting @mondesirm/create-shask\n'
# curl | bash leaves stdin on the pipe. Prompts need the terminal when one exists.
if (exec 3</dev/tty) 2>/dev/null; then
  node bin/create-shask.js "$@" </dev/tty
else
  node bin/create-shask.js "$@"
fi

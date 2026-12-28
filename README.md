<div align="center">

<pre>
███████╗██╗  ██╗ █████╗ ███████╗██╗  ██╗
██╔════╝██║  ██║██╔══██╗██╔════╝██║ ██╔╝
███████╗███████║███████║███████╗█████╔╝ 
╚════██║██╔══██║██╔══██║╚════██║██╔═██╗ 
███████║██║  ██║██║  ██║███████║██║  ██╗
╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝
</pre>

<h1>Self-hosted AI starter kit</h1>

<p>
  <a href="https://github.com/mondesirm/shask/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/mondesirm/shask/ci.yml?branch=main&amp;style=for-the-badge&amp;logo=githubactions&amp;logoColor=white&amp;label=CI"></a>
  <a href="https://www.npmjs.com/package/@mondesirm/create-shask"><img alt="npm" src="https://img.shields.io/npm/v/%40mondesirm%2Fcreate-shask?style=for-the-badge&amp;logo=npm&amp;logoColor=white"></a>
  <a href="https://github.com/users/mondesirm/packages/container/package/shask"><img alt="Docker" src="https://img.shields.io/badge/docker-ghcr.io%2Fmondesirm%2Fshask-2496ED?style=for-the-badge&amp;logo=docker&amp;logoColor=white"></a>
  <a href="https://github.com/mondesirm/shask/blob/main/LICENSE"><img alt="Apache-2.0" src="https://img.shields.io/github/license/mondesirm/shask?style=for-the-badge"></a>
  <a href="https://www.npmjs.com/package/@mondesirm/create-shask"><img alt="Node &gt;=20" src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=white"></a>
  <a href="https://github.com/mondesirm/shask/releases"><img alt="GitHub release" src="https://img.shields.io/github/v/release/mondesirm/shask?style=for-the-badge&amp;logo=github&amp;logoColor=white"></a>
</p>

<p>Version 0.4.0. <a href="CHANGELOG.md">Changelog</a>.</p>

</div>

`@mondesirm/create-shask` scaffolds a local Shask project: a Docker Compose stack you pick from n8n, Nod, and Hermes, with optional model serving, search, a vector store, a web UI, a reverse proxy, queue mode, and a service deck.

- Package name: `@mondesirm/create-shask`
- `npm init @mondesirm/shask` runs it, because npm looks up `@mondesirm/create-shask`
- Ollama is the default model server
- n8n includes SearXNG unless you turn it off
- Caddy, queue mode, and the deck are off unless you ask for them
- Every prompt choice is written to `.env`, `.env.example`, and the Compose file
- Hermes also gets `hermes/config.yaml`
- After those files exist, the CLI pulls the Hermes image and builds the Nod images unless you pass `--no-setup`

## Ways to use this repo

### Docker

The published image is `ghcr.io/mondesirm/shask`. Pull it and generate a project without installing Node on the host:

```bash
docker pull ghcr.io/mondesirm/shask:0.4.0
```

`latest` is the same image. Write the project into a host directory and match the container user to your host user so the generated files stay writable:

```bash
mkdir -p out
docker run --rm \
  -u "$(id -u):$(id -g)" \
  -v "$PWD/out:/work" \
  -w /work \
  ghcr.io/mondesirm/shask:0.4.0 \
  my-stack --yes --no-git --no-setup --no-install --no-start
```

That command writes `./out/my-stack`. Start the generated stack on the host with Docker Compose. [DOCKER.md](DOCKER.md) covers a local build of the same image.

### One-line stack (curl)

Clone this repo, build the scaffolder, and start a local stack when Node.js 20 or newer (including npm), git, and Docker Compose v2 are already installed:

```bash
curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart.sh | bash
```

`scripts/quickstart.sh`:

- Checks those tools
- Clones https://github.com/mondesirm/shask.git (depth 1) into `$HOME/shask-src` (`SHASK_SRC` overrides that)
- Runs `npm install` and `npm run build`
- Scaffolds and starts `$HOME/my-shask` (`SHASK_DIR` overrides that)

```bash
node bin/create-shask.js "${SHASK_DIR:-$HOME/my-shask}" --yes --harness n8n --ollama --gpu cpu --rag --webui --panel --start
```

That project is n8n with Ollama on the CPU profile, Qdrant, Open WebUI, and the Shask deck.

- The directory basename is the project name when it is valid (`my-shask` by default)
- `--yes` fills the remaining choices: `llama3.2:3b`, `nomic-embed-text`, named volumes, no provider API keys, no package install in the generated project, and git init (plus a first commit when git has a name and email)
- The script exits if node, npm, git, or `docker compose` is missing, if Node is older than 20, or if the clone directory already exists

### Interactive curl

To answer the prompts yourself, use `scripts/quickstart-interactive.sh`. It checks the same tools and fails with the same messages, clones and builds into the same directory, then runs `@mondesirm/create-shask` with only the arguments you passed:

```bash
node bin/create-shask.js "$@"
```

```bash
curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart-interactive.sh | bash
```

- With no arguments it opens the prompts and does not set a directory, harness, or any other choice
- `SHASK_*` still fills a choice you did not pass, the same as running `@mondesirm/create-shask` yourself
- This script does not apply `SHASK_DIR`
- A pipe does not forward arguments. Pass options with `bash -s --`:

```bash
curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart-interactive.sh | bash -s -- my-project --harness n8n
```

The same arguments work on the file: `bash scripts/quickstart-interactive.sh my-project --harness n8n`. Prompts are read from the terminal, including when the script itself arrives on a pipe.

### npm

```bash
npm init @mondesirm/shask
```

`npm init @mondesirm/shask`, `npm create @mondesirm/shask`, and `npm innit @mondesirm/shask` run this package. npm looks up `@mondesirm/create-shask`, which is also what `npx @mondesirm/create-shask` runs.

### From a checkout

```bash
git clone https://github.com/mondesirm/shask.git
cd shask
npm install
npm run build
node bin/create-shask.js --help
```

### Railway

Railway does not run a Compose file as the orchestrator. Each service is its own Railway service. See [Railway](#railway).

## Prerequisites

- Node.js 20 or newer (the package `engines` field)
- Docker Engine and Compose v2 on the machine that will run the generated stack (`docker compose version`)
- git, if you let the scaffolder initialize a repository or build the Nod image
- Enough disk and RAM for any Ollama models you pull. Hints in the model prompt include download size and a rough memory floor

The scaffolder itself only needs Node. Docker is checked before an optional auto-start and is required later, when you start the generated project.

## Usage

Installing the package adds the `create-shask` and `init-shask` commands. Each of those starts with the SHASK banner and the line `Self-hosted AI Starter Kit`.

- Put `@mondesirm/create-shask` flags after `--` so npm forwards them
- Flags before `--` belong to npm
- `npm init @mondesirm/shask -y` is npm's own yes, and `@mondesirm/create-shask` treats that as `--yes` too

```bash
npm init @mondesirm/shask
npm init @mondesirm/shask -- --yes --harness n8n --panel
npm create @mondesirm/shask -- -y -H n8n -H hermes
npx @mondesirm/create-shask my-project --yes
```

- The first positional argument is the target directory
- `npx @mondesirm/create-shask my-project` is the same as choosing the name and directory `my-project`
- A flag wins over the environment
- `SHASK_*` fills any choice you did not pass
- `--yes` or `SHASK_YES=true` fills whatever is still empty
- Repeat `--harness`, `--models`, and `--providers`, or pass a comma-separated list
- A non-interactive terminal must set every remaining choice by flag, environment, or `--yes`
- Cancel any prompt with Ctrl-C. The scaffolder writes files only after the answers are complete, so a cancel leaves the target directory untouched

### Provider keys and vLLM

Provider API keys are not flags. Set these in the environment and `@mondesirm/create-shask` copies the ones for the providers you selected into `.env`:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GOOGLE_API_KEY`
- `OPENROUTER_API_KEY`
- `GROQ_API_KEY`
- `MISTRAL_API_KEY`

The prompt can ask for any that are still empty. `.env.example` keeps those values empty. Do not commit `.env`.

- `--serve vllm` starts vLLM instead of Ollama
- CPU is the default
- `--gpu nvidia` and `--gpu amd` reuse the existing hardware choice
- The CPU service caps KV cache memory with `VLLM_KV_CACHE_MEMORY` (default `1G`)
- Gated Hugging Face models need `HF_TOKEN` in the environment or in `.env`
- `HF_TOKEN` is not a flag

## Update a generated project

A project that was generated earlier keeps the pins and Compose config from that scaffolder run. `update-shask` brings that directory up to the pins and config the current Shask code emits. It does not regenerate the project, and it does not change this repo's default image versions.

From a checkout, after `npm install` and `npm run build`:

```bash
node bin/update-shask.js ./my-stack
```

The same command is `update-shask ./my-stack` when the package bins are on `PATH`. With no directory it updates the current working directory.

The script:

- Reads `shask.json` and `.env` to see which services that project enabled
- Updates image pins in `.env`, `.env.example`, and the Compose file, including n8n, the sandbox, runners, queue Redis, Caddy, SearXNG, Ollama or vLLM, Qdrant, Hermes, Open WebUI, Nod, and the deck when those services are on
- Adds missing config those versions need, such as n8n path and proxy settings, sandbox services and keys, queue Redis and worker settings, and Caddy routes
- Leaves existing secrets, ports, provider keys, extra `.env` keys, and extra Compose services in place
- Prints every file change, then lists the secret keys it left unchanged

After the update, pull the new images and recreate the stack:

```bash
docker compose pull
docker compose up -d
```

## Options

Short aliases turn a boolean on. Turn it off with the long `--no-` form. There is no short alias when the letter would be shared.

| Flag | Alias | Environment | What it does |
| --- | --- | --- | --- |
| `--yes` | `-y` | `SHASK_YES`, and npm's `-y` | Accept defaults for any choice you did not set |
| `--name <name>` | `-n` | `SHASK_NAME` | Project name. Lowercase letters, numbers, dots, underscores, hyphens |
| `--dir <path>` | `-d` | `SHASK_DIR` | Target directory. The first positional argument sets this too |
| `--force` / `--no-force` | `-f` | `SHASK_FORCE` | Write into a directory that already has files |
| `--harness <id>` | `-H` | `SHASK_HARNESS` | `n8n`, `nod`, `hermes`. Repeat the flag, or separate ids with commas. At least one |
| `--ollama` / `--no-ollama` | `-o` | `SHASK_OLLAMA` | Local model server. Default with `--yes`: yes |
| `--serve <ollama\|vllm>` | | `SHASK_SERVE` | Model server. `ollama` or `vllm`. Default with `--yes`: `ollama` |
| `--models <model>` | `-m` | `SHASK_MODELS` | Chat model to pull. Repeat the flag, or use commas. At most 3 with Ollama. Empty pulls none. Default with `--yes`: `llama3.2:3b`. vLLM serves one model and also accepts a Hugging Face id |
| `--gpu <cpu\|nvidia\|amd>` | `-G` | `SHASK_GPU` | Hardware profile written to `COMPOSE_PROFILES`. Default with `--yes`: `cpu` |
| `--providers <id>` | `-P` | `SHASK_PROVIDERS` | `openai`, `anthropic`, `google`, `openrouter`, `groq`, `mistral`. Repeat the flag, or use commas. Empty selects none |
| `--rag` / `--no-rag` | `-r` | `SHASK_RAG` | Qdrant. Default with `--yes`: yes |
| `--embedding <model>` | `-e` | `SHASK_EMBEDDING` | Embedding pull when Ollama and Qdrant are both on. `none` skips it. Default with `--yes`: `nomic-embed-text`. Unused with vLLM |
| `--webui` / `--no-webui` | `-w` | `SHASK_WEBUI` | Open WebUI in front of the local model server. Requires that server. Default: no |
| `--panel` / `--no-panel` | | `SHASK_PANEL` | Shask deck: health, start, stop, and restart for the services you selected. Default: no |
| `--caddy` / `--no-caddy` | `-c` | `SHASK_CADDY` | Caddy reverse proxy. One entry point for the selected services. Default: no |
| `--queue` / `--no-queue` | `-q` | `SHASK_QUEUE` | n8n queue mode with Redis and a worker. Requires n8n. Default: no |
| `--searxng` / `--no-searxng` | `-s` | `SHASK_SEARXNG` | SearXNG search for n8n. Requires n8n. Default with `--yes`: yes |
| `--bind <address>` | `-b` | `SHASK_BIND` | Bind address for unauthenticated ports. Default: `127.0.0.1` |
| `--port-n8n <n>` | | `SHASK_PORT_N8N` | Default `5678` |
| `--port-ollama <n>` | | `SHASK_PORT_OLLAMA` | Default `11434` |
| `--port-vllm <n>` | | `SHASK_PORT_VLLM` | Default `8000` |
| `--port-qdrant <n>` | | `SHASK_PORT_QDRANT` | Default `6333` |
| `--port-hermes <n>` | | `SHASK_PORT_HERMES` | Default `8642` |
| `--port-nod <n>` | | `SHASK_PORT_NOD` | Default `4310` |
| `--port-webui <n>` | | `SHASK_PORT_WEBUI` | Default `3000` |
| `--port-panel <n>` | | `SHASK_PORT_PANEL` | Deck host port. Default `8787` |
| `--port-caddy <n>` | | `SHASK_PORT_CADDY` | Caddy host port. Default `8080` |
| `--port-searxng <n>` | | `SHASK_PORT_SEARXNG` | SearXNG host port. Default `8081` |
| `--volumes` / `--no-volumes` | | `SHASK_VOLUMES` | Named Docker volumes, or bind mounts under `./data`. Default with `--yes`: named volumes |
| `--pm <npm\|pnpm\|yarn\|bun>` | `-M` | `SHASK_PM` | Package manager for the generated scripts. Default: detected from `npm_config_user_agent`, otherwise npm |
| `--git` / `--no-git` | | `SHASK_GIT` | `git init`, and an initial commit when git has a name and email. Default with `--yes`: yes |
| `--install` / `--no-install` | `-i` | `SHASK_INSTALL` | Run that package manager after writing files. Default: no |
| `--start` / `--no-start` | | `SHASK_START` | `docker compose up -d` after writing files. Default: no |
| `--setup` / `--no-setup` | | `SHASK_SETUP` | Pull the Hermes image and build the Nod images after the files exist. Default: yes |
| `--help` | `-h` | | Show flags |
| `--version` | `-v` | | Print the scaffolder version |
| `--color` / `--no-color` | | | Colorize `--help`. Plain text keeps the same layout |

Chat models in this version:

- `llama3.2:3b`
- `llama3.1:8b`
- `qwen3:8b`
- `gemma3:4b`
- `deepseek-r1:8b`
- `mistral:7b`

Embedding models:

- `nomic-embed-text`
- `qwen3-embedding:0.6b`
- `mxbai-embed-large`
- `embeddinggemma`

Host ports are checked for conflicts. `--yes` fails if a default port is taken, and the interactive flow asks for another port.

## Services

Pick any mix of harnesses, then add the extras you want. The diagram shows how those pieces connect. Optional pieces stay off until you select them.

```mermaid
flowchart TB
  user((You))
  caddy[Caddy]
  deck[Deck]
  webui[WebUI]
  n8n[n8n]
  nod[Nod]
  hermes[Hermes]
  searx[SearXNG]
  models{Models}
  ollama[Ollama]
  vllm[vLLM]
  qdrant[(Qdrant)]
  redis[(Redis)]
  worker[Worker]

  user --> caddy
  user --> deck
  user --> n8n
  user --> webui
  caddy --> n8n
  caddy --> nod
  caddy --> hermes
  caddy --> webui
  caddy --> searx
  caddy --> deck
  n8n --> models
  n8n --> qdrant
  n8n --> searx
  n8n --> redis
  redis --> worker
  webui --> models
  hermes --> models
  models --> ollama
  models --> vllm
  deck -.-> n8n
  deck -.-> nod
  deck -.-> hermes

  classDef person fill:#dbeafe,stroke:#1d4ed8,color:#1e3a8a
  classDef proxy fill:#fef3c7,stroke:#b45309,color:#78350f
  classDef harness fill:#dcfce7,stroke:#15803d,color:#14532d
  classDef model fill:#ede9fe,stroke:#6d28d9,color:#4c1d95
  classDef store fill:#ffe4e6,stroke:#be123c,color:#881337
  classDef extra fill:#e0f2fe,stroke:#0369a1,color:#0c4a6e
  class user person
  class caddy,deck proxy
  class n8n,nod,hermes harness
  class models,ollama,vllm model
  class qdrant,redis store
  class webui,searx,worker extra
```

### Harnesses

- <img alt="n8n" src="https://img.shields.io/badge/n8n-%23EA4B71.svg?style=for-the-badge&amp;logo=n8n&amp;logoColor=white" align="middle"> **n8n** — low-code workflows, Postgres, task runners, a sandbox, and a demo import
- **Nod** — n8n Nod assistant. Postgres, secrets, and a local image build (no public image)
- **Hermes** — Nous Hermes gateway with an OpenAI-compatible API

### Model servers

- <img alt="Ollama" src="https://img.shields.io/badge/ollama-%23000000.svg?style=for-the-badge&amp;logo=ollama&amp;logoColor=white" align="middle"> **Ollama** — default local model server. CPU, NVIDIA, or AMD
- <img alt="vLLM" src="https://img.shields.io/badge/vllm-%2330A2FF.svg?style=for-the-badge&amp;logo=vllm&amp;logoColor=ffffff" align="middle"> **vLLM** — optional instead of Ollama (`--serve vllm`). Same hardware choice

### Extras

- <img alt="Qdrant" src="https://img.shields.io/badge/qdrant-DC244C?style=for-the-badge&amp;logo=qdrant&amp;logoColor=white" align="middle"> **Qdrant** — vector store (`--rag`)
- **Open WebUI** — chat UI in front of the local model server (`--webui`)
- <img alt="SearXNG" src="https://img.shields.io/badge/searxng-%233050FF.svg?style=for-the-badge&amp;logo=searxng&amp;logoColor=white" align="middle"> **SearXNG** — search for n8n, on by default with n8n (`--searxng`)
- <img alt="Caddy" src="https://img.shields.io/badge/caddy-0D597F?style=for-the-badge&amp;logo=caddy&amp;logoColor=white" align="middle"> **Caddy** — one entry point; each selected service is on its own path (`--caddy`)
- <img alt="Redis" src="https://img.shields.io/badge/redis-%23DD0031.svg?style=for-the-badge&amp;logo=redis&amp;logoColor=white" align="middle"> **Queue mode** — Redis and an n8n worker (`--queue`)
- **Shask deck** — health, start, stop, and restart for the services you picked (`--panel`)

## What a generated project contains

- `docker-compose.yml` is assembled from the harnesses and extras you picked
- `.env` gets every choice plus generated secrets (mode `0600`)
- `.env.example` gets the same keys, with secrets replaced by placeholders
- The project README only describes the services that were selected
- `shask.json` records the choices and does not contain secret values

Choices that select a service are also Compose profiles.

- `COMPOSE_PROFILES` in `.env` turns on n8n, Hermes, the Ollama GPU profile, Qdrant, Open WebUI, SearXNG, Caddy, and the deck
- Volume sources are env vars (`N8N_DATA_VOLUME`, `OLLAMA_VOLUME`, and the rest): a bare name is a Docker volume, and a `./data/...` path is a bind mount
- Nod stays on the `nod` profile, recorded as `NOD_PROFILE`, so `docker compose up` does not start it before its images exist

### n8n

- Includes the demo workflow, SearXNG, task runners, and the sandbox when selected
- Demo credentials decrypt with `N8N_ENCRYPTION_KEY=super-secret-key`
- Imported names are Local Ollama and Local Qdrant when those services are selected, plus Local SearXNG when SearXNG is on
- `--no-ollama` leaves Local Ollama out
- `--no-rag` leaves Local Qdrant out
- `--no-searxng` leaves SearXNG and that credential out
- Queue mode, when selected, adds Redis, an n8n worker, and Local Redis
- Redis is not started for a normal single-user stack
- Ollama, Qdrant, and the other harnesses do not get Redis

### Hermes and Nod

- Hermes runs `gateway run`, mounts `hermes/config.yaml` at `/opt/data/config.yaml`, and reads `API_SERVER_KEY` plus any provider keys from `.env`
- `npm run setup:hermes` pulls `nousresearch/hermes-agent`
- Nod's setup clones [n8n-io/nod](https://github.com/n8n-io/nod) and builds `nod-server`, `nod-browser`, and `nod-workspace` with BuildKit (`DOCKER_BUILDKIT=1`)
- `npm run up:nod` starts Postgres, the Docker proxy, the browser, and the workspace
- Nod's health URL is `GET /api/health` with `NOD_AUTH_TOKEN` as a bearer token

### Caddy, deck, and hardware

- Caddy, when selected, is one entry point. Locally it publishes `--port-caddy` (default 8080) and keeps the current per-service ports
- Each selected service is on its own path, such as `/n8n` or `/qdrant`
- The `ssh railway.new` prompt in [docs/railway.md](docs/railway.md) clones main and asks for Caddy on port 8080, because published npm 0.3.0 rejects `--caddy`
- The apply path in that doc publishes n8n, Open WebUI, and the deck on separate domains
- The deck, when selected, is a Compose service named `panel` on the `panel` profile
- It serves a control page and mounts the Docker socket so it can start, stop, and restart containers that belong to this Compose project
- It binds to `BIND_ADDRESS` (loopback by default) and does not add a password
- `npm run panel` runs the same server on the host
- Ollama services for CPU, NVIDIA, and AMD are all in the file when Ollama is the model server
- vLLM services for CPU, NVIDIA, and AMD are in the file when `--serve vllm` is selected
- `COMPOSE_PROFILES` turns one of them on
- Enable only one of `cpu`, `gpu-nvidia`, and `gpu-amd` at a time; they publish the same host port
- CPU is the local default. NVIDIA is optional

<details>
<summary>Environment variables written to <code>.env</code></summary>

Choices and runtime:

- `COMPOSE_PROJECT_NAME`, `SHASK_HARNESSES`, `SHASK_PACKAGE_MANAGER`
- `SHASK_NAMED_VOLUMES`, `SHASK_GIT`, `SHASK_INSTALL`, `SHASK_START`, `SHASK_SETUP`, `SHASK_FORCE`
- `BIND_ADDRESS`, `SHASK_PROVIDERS`, `COMPOSE_PROFILES`, `SHASK_SERVE`
- `OLLAMA_ENABLED`, `VLLM_ENABLED`, `QDRANT_ENABLED`, `OPEN_WEBUI_ENABLED`
- `SHASK_PANEL`, `PANEL_ENABLED`, `SHASK_CADDY`, `CADDY_ENABLED`
- `SHASK_QUEUE`, `N8N_QUEUE`, `SHASK_SEARXNG`, `SEARXNG_ENABLED`

n8n, when selected:

- `N8N_VERSION`, `N8N_SANDBOX_VERSION`, `N8N_PORT`
- `N8N_EDITOR_BASE_URL`, `N8N_WEBHOOK_URL`, `N8N_PATH`, `N8N_PROXY_HOPS`
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `N8N_RUNNERS_MODE`, `N8N_RUNNERS_BROKER_LISTEN_ADDRESS`, `N8N_RUNNERS_AUTH_TOKEN`
- `SANDBOX_API_KEYS`, `N8N_SANDBOX_SERVICE_API_KEY`
- `SANDBOX_API_RUNNER_REGISTRATION_TOKEN`, `SANDBOX_RUNNER_REGISTRATION_TOKEN`
- `SANDBOX_API_RUNNER_API_KEY`, `SANDBOX_RUNNER_API_KEYS`
- `N8N_ENCRYPTION_KEY`, `N8N_USER_MANAGEMENT_JWT_SECRET`
- `N8N_DEFAULT_BINARY_DATA_MODE`
- `N8N_INSTANCE_AI_SANDBOX_ENABLED`, `N8N_INSTANCE_AI_SANDBOX_PROVIDER`
- `N8N_INSTANCE_AI_SANDBOX_API_URL`, `N8N_SANDBOX_SERVICE_URL`

Queue mode, when selected:

- `EXECUTIONS_MODE`, `OFFLOAD_MANUAL_EXECUTIONS_TO_WORKERS`
- `QUEUE_BULL_REDIS_HOST`, `QUEUE_BULL_REDIS_PORT`, `QUEUE_BULL_REDIS_DB`, `QUEUE_BULL_REDIS_PASSWORD`
- `QUEUE_HEALTH_CHECK_ACTIVE`, `REDIS_VERSION`, `REDIS_PASSWORD`

SearXNG, Ollama, vLLM, Qdrant:

- `SEARXNG_VERSION`, `SEARXNG_PORT`, `SEARXNG_SECRET`, `SEARXNG_BASE_URL`, `N8N_INSTANCE_AI_SEARXNG_URL`
- `OLLAMA_GPU`, `OLLAMA_VERSION`, `OLLAMA_ROCM_VERSION`, `OLLAMA_PORT`, `OLLAMA_HOST`
- `OLLAMA_CHAT_MODELS`, `OLLAMA_PULL_MODELS`, `EMBEDDING_MODEL`
- `VLLM_GPU`, `VLLM_VERSION`, `VLLM_NVIDIA_VERSION`, `VLLM_ROCM_VERSION`, `VLLM_PORT`
- `VLLM_MODEL`, `VLLM_CHAT_MODELS`, `VLLM_MAX_MODEL_LEN`, `VLLM_KV_CACHE_MEMORY`, `VLLM_API_KEY`, `HF_TOKEN`
- `QDRANT_VERSION`, `QDRANT_PORT`, `QDRANT_URL`

Hermes, Nod, Open WebUI, deck, Caddy:

- `HERMES_TAG`, `HERMES_PORT`, `HERMES_CONFIG`
- `API_SERVER_ENABLED`, `API_SERVER_HOST`, `API_SERVER_PORT`, `API_SERVER_KEY`, `API_SERVER_CORS_ORIGINS`, `API_SERVER_MODEL_NAME`
- `NOD_PROFILE`, `NOD_IMAGE_TAG`, `NOD_GIT_URL`, `NOD_GIT_REF`, `NOD_PORT`, `NOD_BIND_ADDRESS`
- `NOD_PUBLIC_URL`, `NOD_AUTH_TOKEN`, `NOD_VAULT_KEY`, `NOD_POSTGRES_PASSWORD`, `NOD_POSTGRES_IMAGE`
- `NOD_RUNTIME_IMAGE`, `NOD_ANALYTICS_ENABLED`
- `NOD_SERVER_MEMORY`, `NOD_BROWSER_MEMORY`, `NOD_WORKSPACE_MEMORY`, `NOD_DATA_ROOT`
- `BROWSER_CONTAINER`, `WORKSPACE_CONTAINER`
- `OPEN_WEBUI_TAG`, `OPEN_WEBUI_PORT`, `WEBUI_URL`
- `PANEL_NODE_IMAGE`, `PANEL_PORT`, `PANEL_BASE_PATH`
- `CADDY_VERSION`, `CADDY_PORT`

Provider keys, only for the providers you selected:

- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`
- `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`

Volume sources use names such as `N8N_DATA_VOLUME` and `OLLAMA_VOLUME`. A bare name is a Docker volume. A `./data/...` path is a bind mount.

</details>

## Railway

- [`.railway/railway.ts`](.railway/railway.ts) is the quickstart stack (n8n, Ollama on the CPU image, Qdrant, Open WebUI, and the deck)
- [docs/railway.md](docs/railway.md) is the path a new account can follow: `ssh railway.new` when the project is not installed locally, or create a new empty project, link it, `railway config plan`, `railway config apply`, then generate domains
- [`deploy/railway/docker-compose.yml`](deploy/railway/docker-compose.yml) is the file you drag onto an empty project canvas. It is not the file a local `docker compose up` uses
- GPU profiles, Docker socket mounts, and host bind mounts are omitted
- Ollama stays on the CPU image
- The deck image only probes health
- The n8n sandbox and the demo workflow import are omitted
- `.railway/railway.ts` uses Railway managed Postgres
- Private hostnames are `<service>.railway.internal`

## Development

```bash
npm install
npm test
npm run build
npm run check:docs
npm pack --dry-run
```

## Changelog

Changes are recorded in [CHANGELOG.md](CHANGELOG.md). The `0.4.0` section is the change in this version.

Update the README and the changelog together on every version bump. The checklist and the `npm version` hook are in [CONTRIBUTING.md](CONTRIBUTING.md). `npm run check:docs` fails when `package.json`, `README.md`, and `CHANGELOG.md` disagree, and CI runs that check.

## Credits

- The n8n portion of the templates comes from the [n8n self-hosted AI starter kit](https://github.com/n8n-io/self-hosted-ai-starter-kit) and n8n's one-line setup
- Hermes uses the `nousresearch/hermes-agent` image
- Nod follows the [Nod self-host guide](https://nod.n8n.io/docs/deploy/self-host/)

## License

Apache License 2.0. See [LICENSE](LICENSE).

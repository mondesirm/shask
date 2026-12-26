# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0] - 2026-12-26

### Fixed

- The demo workflow uses the chat model the stack pulls. The default is `llama3.2:3b`.
- Local Ollama, Local vLLM, and Local Qdrant credentials are imported only when those services are selected.
- `scripts/gen-secrets.sh` rotates `QUEUE_BULL_REDIS_PASSWORD` together with `REDIS_PASSWORD`.
- The `ssh railway.new` prompt clones main and runs the local CLI with `--caddy`, because published npm 0.3.0 rejects that flag.
- `--serve vllm` accepts one chat model. A second `--models` value is rejected because vLLM serves one model per process.
- Hermes is pinned to `nousresearch/hermes-agent:v1.1.1`. Open WebUI is pinned to `ghcr.io/open-webui/open-webui:v0.14.3`.
- The Railway deck catalog lists SearXNG, matching `.railway/railway.ts`.
- Caddy serves the n8n editor at `/n8n/` with `N8N_PATH=/n8n/` and `N8N_PROXY_HOPS=1`. SearXNG, the deck, and Open WebUI get matching public base URLs.
- CLI next steps print the Caddy path URLs, matching the generated project README.
- The deck lists Caddy when it is selected. `scripts/check-endpoints.sh` probes `/nod` through Caddy when Nod and Caddy are both on.
- CI starts default n8n with SearXNG, and starts Caddy with queue mode. Nod image builds stay out of CI.

### Added

- The CLI prints a SHASK banner and the subheader `Self-hosted AI Starter Kit` at the start of `npx @mondesirm/create-shask`, `create-shask`, `init-shask`, and `npm init @mondesirm/shask`. `--help` shows the same banner. `--version` still prints only the version.
- Optional Caddy (`--caddy` / `--no-caddy`, default off). When it is on, Caddy is one entry point: locally `--port-caddy` (default 8080), with each selected service on its own path. Per-service ports stay published. When Caddy is off, the stack keeps the current per-service ports only.
- n8n queue mode (`--queue` / `--no-queue`, default off). Redis and an n8n worker start only in that mode. A normal single-user stack does not start Redis. Ollama, Qdrant, and the other harnesses do not get Redis.
- SearXNG stays on with n8n by default, matching the previous stack. `--searxng` / `--no-searxng` records that choice. It requires n8n.
- Generated n8n credentials are named Local Ollama and Local Qdrant. SearXNG adds Local SearXNG. Queue mode adds Local Redis.
- Those choices are flags, `SHASK_*` environment defaults, and `.env` keys.
- Queue-mode Redis and the n8n worker are written only when queue mode is on. A default n8n stack does not depend on Redis, so `docker compose config` succeeds for both the default stack and queue mode.
- Optional vLLM model server (`--serve vllm`, `SHASK_SERVE=vllm`). Ollama stays the default. CPU is the local default. `--gpu nvidia` and `--gpu amd` select the matching vLLM image. `--port-vllm` defaults to 8000. `HF_TOKEN` stays an env var.
- The generated vLLM CPU service caps KV cache memory at `VLLM_KV_CACHE_MEMORY` (default `1G`) so the server can start on a normal machine.

## [0.3.0] - 2026-12-14

### Added

- `scripts/quickstart.sh` clones this repo, builds `@mondesirm/create-shask`, and starts n8n with Ollama (CPU), Qdrant, Open WebUI, and the deck. Run `curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart.sh | bash`. `SHASK_SRC` chooses the clone directory (default `$HOME/shask-src`) and `SHASK_DIR` chooses the generated project (default `$HOME/my-shask`).
- `scripts/quickstart-interactive.sh` checks the same tools, clones, and builds, then runs `node bin/create-shask.js` with the arguments you passed and no preset flags. With no arguments it opens the prompts. Run `curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart-interactive.sh | bash`. A pipe does not forward arguments, so pass options with `bash -s --`.
- Optional Shask deck (`--panel` / `--no-panel`, default off). The page shows health for the services you selected and can start, stop, and restart their containers.
- That choice is written to `.env`, `.env.example`, and `shask.json`. Compose adds a `panel` service on the `panel` profile. The generated scripts and project README include the deck when it is on.
- Every prompt choice has a flag, a `SHASK_*` environment default, and a one-letter alias when that letter is unambiguous. `--harness`, `--models`, and `--providers` can be repeated. `npm init @mondesirm/shask --` forwards those flags; `npm create` and `npm innit` are the same npm command, and `npx @mondesirm/create-shask` runs this program directly. `npm init @mondesirm/shask -y` counts as `--yes`.
- `--help` groups the flags and can use color. `--no-color` prints the same layout in plain text.
- CI starts the deck with Hermes and Qdrant and calls stop, start, and restart. Nod image builds stay out of CI.

## [0.2.0] - 2026-12-14

### Added

- Every prompt choice is written to `.env` and `.env.example`, and Compose reads the service values from those variables. Hermes gets `hermes/config.yaml` for the selected model.
- After the files exist, the CLI installs Hermes (`docker pull`, config mount check) and Nod (clone n8n-io/nod, build the server, browser, and workspace images, copy the Docker proxy). `--no-setup` skips that step.
- Nod's Compose profile now includes Postgres, the Docker proxy, the browser, and the workspace. Setup builds those images with BuildKit. Health is `GET /api/health` with `NOD_AUTH_TOKEN`.
- CI runs the unit tests, `docker compose config` for a generated project including the Nod profile, and a smoke job that starts Hermes and Qdrant and probes their URLs.

## [0.1.0] - 2026-12-14

### Added

- `@mondesirm/create-shask`, the scaffolder behind `npm init @mondesirm/shask` and `npm create @mondesirm/shask`.
- Prompts for the project directory, harnesses (n8n, Nod, Hermes), Ollama models, provider API keys, and Qdrant.
- Optional package-manager detection, git init, dependency install, Compose auto-start, GPU profile, port checks, named volumes or bind mounts, Open WebUI, and an embedding model when Ollama and Qdrant are both selected.
- Non-interactive flags, including `--yes` and `--harness`, and cancel handling that writes nothing.
- Generated `docker-compose.yml`, `.env`, `.env.example`, and a project README that lists only the selected services.
- Release tooling: Keep a Changelog, `npm version` docs check, and a tag-triggered publish workflow with npm provenance.

[Unreleased]: https://github.com/mondesirm/shask/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/mondesirm/shask/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/mondesirm/shask/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/mondesirm/shask/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/mondesirm/shask/releases/tag/v0.1.0

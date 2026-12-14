# create-shask

Version 0.2.0. [Changelog](CHANGELOG.md).

`create-shask` scaffolds a local Shask project: a Docker Compose stack you pick from n8n, Nod, and Hermes, with optional Ollama, Qdrant, and Open WebUI. Every prompt choice is written to `.env`, `.env.example`, and the Compose file. Hermes also gets `hermes/config.yaml`. After those files exist, the CLI pulls the Hermes image and builds the Nod images unless you pass `--no-setup`. The package name is `create-shask`, so npm's initializer runs it.

```bash
npm init shask
```

## Prerequisites

- Node.js 20 or newer (the package `engines` field).
- Docker Engine and Compose v2 on the machine that will run the generated stack (`docker compose version`).
- git, if you let the scaffolder initialize a repository or build the Nod image.
- Enough disk and RAM for any Ollama models you pull. Hints in the model prompt include download size and a rough memory floor.

The scaffolder itself only needs Node. Docker is checked before an optional auto-start and is required later, when you start the generated project.

## Usage

Interactive:

```bash
npm init shask
npm create shask@latest my-project
```

The first positional argument is the target directory. `npm create shask@latest my-project` is the same as choosing the name and directory `my-project`.

Non-interactive (defaults listed under Options):

```bash
npm create shask@latest my-project -- --yes --harness n8n,hermes --no-webui
```

From a checkout of this repo, after `npm install` and `npm run build`:

```bash
node bin/create-shask.js --help
```

Cancel any prompt with Ctrl-C. The scaffolder writes files only after the answers are complete, so a cancel leaves the target directory untouched.

Provider API keys are never flags. The prompt can ask for them, or you edit `.env` later. `.env.example` keeps those values empty. Do not commit `.env`.

## Options

| Flag | What it does |
| --- | --- |
| `--yes`, `-y` | Accept defaults and skip prompts |
| `--name <name>` | Project name. Lowercase letters, numbers, dots, underscores, hyphens |
| `--dir <path>` | Target directory. The first positional argument sets this too |
| `--force` | Write into a directory that already has files |
| `--harness <list>` | `n8n`, `nod`, `hermes`. Comma-separated or repeated. At least one |
| `--ollama` / `--no-ollama` | Ollama service. Default with `--yes`: yes |
| `--models <list>` | Chat models to pull, at most 3. An empty string pulls none. Default with `--yes`: `llama3.2:3b` |
| `--gpu <cpu\|nvidia\|amd>` | Ollama profile written to `COMPOSE_PROFILES`. Default: `cpu` |
| `--providers <list>` | `openai`, `anthropic`, `google`, `openrouter`, `groq`, `mistral`. Empty string selects none |
| `--rag` / `--no-rag` | Qdrant. Default with `--yes`: yes |
| `--embedding <model>` | Embedding pull when Ollama and Qdrant are both on. `none` skips it. Default: `nomic-embed-text` |
| `--webui` / `--no-webui` | Open WebUI in front of Ollama. Requires Ollama. Default: no |
| `--bind <address>` | Bind address for unauthenticated ports. Default: `127.0.0.1` |
| `--port-n8n <n>` | Default `5678` |
| `--port-ollama <n>` | Default `11434` |
| `--port-qdrant <n>` | Default `6333` |
| `--port-hermes <n>` | Default `8642` |
| `--port-nod <n>` | Default `4310` |
| `--port-webui <n>` | Default `3000` |
| `--volumes` / `--no-volumes` | Named Docker volumes, or bind mounts under `./data`. Default: named volumes |
| `--pm <npm\|pnpm\|yarn\|bun>` | Package manager for the generated scripts. Default: detected from `npm_config_user_agent`, otherwise npm |
| `--git` / `--no-git` | `git init`, and an initial commit when git has a name and email. Default with `--yes`: yes |
| `--install` / `--no-install` | Run that package manager after writing files. Default: no |
| `--start` / `--no-start` | `docker compose up -d` after writing files. Default: no |
| `--setup` / `--no-setup` | Pull the Hermes image and build the Nod images after the files exist. Default: yes |
| `--help`, `-h` | Show flags |
| `--version`, `-v` | Print the scaffolder version |

Chat models in this version: `llama3.2:3b`, `llama3.1:8b`, `qwen3:8b`, `gemma3:4b`, `deepseek-r1:8b`, `mistral:7b`.

Embedding models: `nomic-embed-text`, `qwen3-embedding:0.6b`, `mxbai-embed-large`, `embeddinggemma`.

`--yes` fills anything you did not pass. A non-interactive terminal without `--yes` must pass the remaining flags. Host ports are checked for conflicts; `--yes` fails if a default port is taken, and the interactive flow asks for another port.

## What a generated project contains

`docker-compose.yml` is assembled from the harnesses and extras you picked. `.env` gets every choice plus generated secrets (mode `0600`). `.env.example` gets the same keys, with secrets replaced by placeholders. The project README only describes the services that were selected. `shask.json` records the choices and does not contain secret values.

Choices that select a service are also Compose profiles. `COMPOSE_PROFILES` in `.env` turns on n8n, Hermes, the Ollama GPU profile, Qdrant, and Open WebUI. Volume sources are env vars (`N8N_DATA_VOLUME`, `OLLAMA_VOLUME`, and the rest): a bare name is a Docker volume, and a `./data/...` path is a bind mount. Nod stays on the `nod` profile, recorded as `NOD_PROFILE`, so `docker compose up` does not start it before its images exist.

n8n, when selected, includes the demo workflow, SearXNG, task runners, and the sandbox. Demo credentials decrypt with `N8N_ENCRYPTION_KEY=super-secret-key`. Hermes runs `gateway run`, mounts `hermes/config.yaml` at `/opt/data/config.yaml`, and reads `API_SERVER_KEY` plus any provider keys from `.env`. `npm run setup:hermes` pulls `nousresearch/hermes-agent`. Nod's setup clones [n8n-io/nod](https://github.com/n8n-io/nod) and builds `nod-server`, `nod-browser`, and `nod-workspace` with BuildKit (`DOCKER_BUILDKIT=1`), then `npm run up:nod` starts Postgres, the Docker proxy, the browser, and the workspace. Nod's health URL is `GET /api/health` with `NOD_AUTH_TOKEN` as a bearer token.

Ollama services for CPU, NVIDIA, and AMD are all in the file. `COMPOSE_PROFILES` turns one of them on. Enable only one of `cpu`, `gpu-nvidia`, and `gpu-amd` at a time; they publish the same host port.

## Development

```bash
npm install
npm test
npm run build
npm run check:docs
npm pack --dry-run
```

## Changelog

Changes are recorded in [CHANGELOG.md](CHANGELOG.md). The `0.2.0` section is the history for this version.

Update the README and the changelog together on every version bump. The checklist and the `npm version` hook are in [CONTRIBUTING.md](CONTRIBUTING.md). `npm run check:docs` fails when `package.json`, `README.md`, and `CHANGELOG.md` disagree, and CI runs that check.

## Credits

The n8n portion of the templates comes from the [n8n self-hosted AI starter kit](https://github.com/n8n-io/self-hosted-ai-starter-kit) and n8n's one-line setup. Hermes uses the `nousresearch/hermes-agent` image. Nod follows the [Nod self-host guide](https://nod.n8n.io/docs/deploy/self-host/).

## License

Apache License 2.0. See [LICENSE](LICENSE).

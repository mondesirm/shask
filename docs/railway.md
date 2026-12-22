# Deploy the quickstart stack on Railway

Railway does not run `docker-compose.yml` as the orchestrator. Each Compose service becomes its own Railway service. Private traffic uses `<service>.railway.internal` and the port the process listens on. There is no Compose DNS and no `depends_on`. Docs used for this mapping:

- [Docker Compose import](https://docs.railway.com/builds/dockerfiles#docker-compose) (drag a file onto the project canvas; not every Compose key is supported)
- [Deploy a Docker Compose app](https://docs.railway.com/guides/docker-compose) (how a Compose service maps to a Railway service, volume, and variables)
- [Infrastructure as Code](https://docs.railway.com/infrastructure-as-code) (`.railway/railway.ts`; `railway.json` is not used for new services)

This covers the stack `scripts/quickstart.sh` starts: n8n, Ollama on the CPU profile, Qdrant, Open WebUI, and the Shask deck. It does not cover Nod, Hermes, or the NVIDIA and AMD profiles.

## What cannot run, and what is here instead

| Local Compose | On Railway |
| --- | --- |
| `gpu-nvidia` and `gpu-amd` (`deploy.resources.devices`, `/dev/kfd`, `/dev/dri`) | Omitted. Ollama is the CPU image `ollama/ollama:0.40.17`. |
| `/var/run/docker.sock` on the deck, Nod's proxy, and the n8n sandbox runner (`privileged` DinD) | Omitted. The deck image has no socket. Health probes still run. Start, stop, and restart do not. The deck already shows that when the socket is missing. n8n runs with `N8N_INSTANCE_AI_SANDBOX_ENABLED=false`. |
| Bind mounts `./n8n/shared`, `./n8n/searxng-settings.yml`, `.:/stack`, and `hermes/config.yaml` | Omitted. The demo workflow is not imported. SearXNG uses the image defaults. The deck is a Dockerfile that copies `templates/panel` and `deploy/railway/services.json` into the image. |
| `ollama-pull-*` sharing `ollama-data` with the server | Omitted. A volume attaches to one service. `deploy/railway/ollama-start.sh` runs `ollama serve`, then pulls `llama3.2:3b` and `nomic-embed-text`, on that one volume. |
| Postgres container in the generated Compose file | `.railway/railway.ts` uses Railway managed Postgres. The canvas file still has a `postgres:18-alpine` service with one volume, because a drag-and-drop import cannot create the managed database. Use one Postgres, not both. |
| Host ports on `127.0.0.1` | Private networking for Ollama, Qdrant, Postgres, SearXNG, and the task runners. Generate a public domain only for n8n (port 5678), Open WebUI (port 8080), and the deck (port 8787). |

`llama3.2:3b` wants about 8 GB of RAM. The Ollama volume is 4 GB, under the Hobby plan's 5 GB volume cap, which fits `llama3.2:3b` (about 2 GB) and `nomic-embed-text` (about 274 MB). If Ollama is killed while it loads the model, raise that service's memory. Hobby allows up to 48 GB of RAM per service, up to 50 services per project, and up to 5 GB per volume. The Free plan allows 1 project, 3 services, 0.5 GB of RAM per service, and one 0.5 GB volume, so this stack does not fit there. Current limits are on [Railway pricing](https://railway.com/pricing) and the [Free plan](https://docs.railway.com/pricing/free-plan) page.

If create or apply fails because the plan cannot provision the services, volumes, or memory, upgrade before you apply:

1. Open the workspace in the [Railway dashboard](https://railway.com/dashboard).
2. **Plans**, then **Hobby** ($5 a month, $5 of usage included). Railway asks for a card on that page. Do not paste a token or a card number into the repo or into chat.
3. Create a new empty project, or use an empty project you already created, and continue with the steps below. Do not apply this file to a project that already has other services.

## Config

- `.railway/railway.ts` is the project to apply. Managed Postgres, image services, and two GitHub builds (`deploy/railway/ollama.Dockerfile`, `deploy/railway/panel.Dockerfile`) from `mondesirm/shask` branch `main`. Secrets are `${{secret()}}` generators. Nothing in that file is a password.
- `deploy/railway/docker-compose.yml` is for the canvas importer. Placeholders `change-me` and `change-me-password` are copied into the staged services. Replace them before you generate a public domain. This file is not what `docker compose up` uses for a local project.

Apply `.railway/railway.ts` only to an empty project. The file is the desired state of that project. Linking it to a project that already has other services can plan deletions of those services.

## Create over SSH

You do not need this repository, or a Shask project, installed on your computer. Run the SSH command in your terminal. If you have no SSH key, run `ssh-keygen -t ed25519` and connect again.

```bash
ssh agent@railway.new
```

With an SSH key that is not linked to a Railway account, that command does not open an agent. A non-interactive session returns `signup_required`. An interactive session shows a screen that tells you to connect with `ssh railway.new`. A June 2026 Railway changelog said `ssh agent@railway.new` opens a conversation with the Railway Agent. That was not the anonymous behavior checked for these docs. Behavior after the key is linked to an account was not checked.

`ssh railway.new` opens a free Linux VM. No account and no card. The same key returns to the same VM. On the VM, `agent` starts the Railway Agent. Node, npm, Docker, Docker Compose, and Caddy are installed there. The VM preview URL forwards `$PORT`, which was `8080` on the VM checked for these docs. Details: [railway.com/free-vm](https://railway.com/free-vm).

```bash
ssh railway.new
```

On that VM, start the agent and paste this prompt:

```text
Run npm init @mondesirm/shask. Put the services behind a Caddy reverse proxy on port 8787, each service on its own path. Keep the n8n, Open WebUI, and deck URLs reachable through that proxy.
```

Read the welcome message. It includes a preview URL, a build window, and a claim link. To keep the VM, open the claim link, sign up, and pick a workspace. Unclaimed boxes are deleted with their files. This path runs the stack on the VM. It does not create the empty Railway project used by `.railway/railway.ts`. Use the next section for that project.

## Create, link, apply, domains

Use a new empty project in your own workspace. Any project name works. `shask` matches the name in `.railway/railway.ts`. After Railway creates the project, open it from your own dashboard. Do not reuse a project URL from these docs; none is published here.

1. Install the CLI if it is not already installed: `bash <(curl -fsSL https://railway.com/install.sh)`
2. `railway login`. The CLI opens a browser, or prints a device code on a headless machine. Do not paste a token.
3. Create the empty project with one of these:
   - In a checkout of this repo: `railway init --name shask`. `railway init` creates the project and links this directory to it. Choose your workspace if the CLI asks.
   - Or in the dashboard: [railway.com/new](https://railway.com/new), **Empty project**. Then, in the checkout: `railway link`, and choose that project and its `production` environment.
4. If the directory is not linked yet, run `railway link` and choose the empty project and `production`. Link only that empty project.
5. `railway config plan`. Read the plan. It should only add resources.
6. `railway config apply`.
7. Public domains, from the repo directory after the project is linked:
   - `railway domain --service n8n --port 5678`
   - `railway domain --service open-webui --port 8080`
   - `railway domain --service panel --port 8787`
   In the dashboard: open the service, **Settings**, **Networking**, **Public Networking**, **Generate Domain**. Set the target port to the port above if the domain was created without one. The URLs Railway prints are the ones for your project.

The deck and Ollama builds need GitHub connected to Railway for `mondesirm/shask`. If apply reports that the repo is not connected: Railway account **Settings**, **Connections**, **GitHub**, and grant this repository. Then run `railway config apply` again.

### Canvas import instead of apply

1. **New project**, empty canvas.
2. Drag `deploy/railway/docker-compose.yml` onto the canvas. Railway stages one service per Compose service, plus one volume per mounted volume.
3. Replace `change-me` and `change-me-password` in the staged variables.
4. The deck is not in that file. **+ New**, **GitHub Repo**, `mondesirm/shask`, branch `main`. In the service build settings set the Dockerfile path to `deploy/railway/panel.Dockerfile`. Variables: `PANEL_HOST=0.0.0.0`, `PANEL_LISTEN_PORT=8787`, `STACK_ROOT=/stack`.
5. Deploy the staged changes, then generate the three public domains as above.

If the importer rejects the Ollama `entrypoint`, delete that service from the staged changes and deploy Ollama from the same repo with Dockerfile path `deploy/railway/ollama.Dockerfile` and a volume mounted at `/root/.ollama`.

Managed Postgres from the canvas path: **+ New**, **Database**, **Postgres**. Point n8n at that service's `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`, and remove the imported `postgres` service so you do not keep two databases. Set `DB_POSTGRESDB_SSL_ENABLED=true` and `DB_POSTGRESDB_SSL_REJECT_UNAUTHORIZED=false` for the managed database. The Postgres image in the Compose file does not speak TLS, so that file leaves SSL off.

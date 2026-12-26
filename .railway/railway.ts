import { defineRailway, github, group, image, postgres, project, service, volume } from "railway/iac";

// Quickstart stack on Railway: n8n, Ollama CPU, Qdrant, Open WebUI, and the deck.
// Apply only to an empty project named shask. This file is the desired state of
// that project. Do not link it to a project that already has other services.
//
// GPU profiles, Docker socket mounts, and host bind mounts are not representable
// here. See docs/railway.md.

const imageTag = {
  n8n: "docker.io/n8nio/n8n:2.48.8",
  runners: "ghcr.io/n8n-io/runners:2.48.8",
  searxng: "searxng/searxng:2026.11.23-a7163d091",
  qdrant: "qdrant/qdrant:v1.20.2",
  openWebui: "ghcr.io/open-webui/open-webui:v0.14.3",
} as const;

export default defineRailway(() => {
  const db = postgres("postgres");

  const n8nData = volume("n8n-data", { sizeMB: 2048 });
  const ollamaData = volume("ollama-data", { sizeMB: 4096 });
  const qdrantData = volume("qdrant-data", { sizeMB: 2048 });
  const webuiData = volume("open-webui-data", { sizeMB: 2048 });

  const repo = github("mondesirm/shask", { branch: "main" });

  const n8n = service("n8n", {
    source: image(imageTag.n8n),
    healthcheck: "/healthz",
    healthcheckTimeout: 300,
    env: {
      DB_TYPE: "postgresdb",
      DB_POSTGRESDB_HOST: db.env.PGHOST,
      DB_POSTGRESDB_PORT: db.env.PGPORT,
      DB_POSTGRESDB_DATABASE: db.env.PGDATABASE,
      DB_POSTGRESDB_USER: db.env.PGUSER,
      DB_POSTGRESDB_PASSWORD: db.env.PGPASSWORD,
      DB_POSTGRESDB_SSL_ENABLED: "true",
      DB_POSTGRESDB_SSL_REJECT_UNAUTHORIZED: "false",
      N8N_PORT: "5678",
      N8N_PROTOCOL: "https",
      N8N_HOST: "${{RAILWAY_PUBLIC_DOMAIN}}",
      N8N_EDITOR_BASE_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
      N8N_WEBHOOK_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}/",
      N8N_ENCRYPTION_KEY: { generator: "${{secret(32)}}", isSealed: true },
      N8N_USER_MANAGEMENT_JWT_SECRET: { generator: "${{secret(32)}}", isSealed: true },
      N8N_RUNNERS_MODE: "external",
      N8N_RUNNERS_BROKER_LISTEN_ADDRESS: "0.0.0.0",
      N8N_RUNNERS_AUTH_TOKEN: { generator: "${{secret(32)}}", isSealed: true },
      N8N_DIAGNOSTICS_ENABLED: "false",
      N8N_PERSONALIZATION_ENABLED: "false",
      N8N_UNVERIFIED_PACKAGES_ENABLED: "true",
      N8N_DEFAULT_BINARY_DATA_MODE: "filesystem",
      N8N_INSTANCE_AI_SANDBOX_ENABLED: "false",
      N8N_INSTANCE_AI_SEARXNG_URL: "http://searxng.railway.internal:8080",
      OLLAMA_HOST: "ollama.railway.internal:11434",
      QDRANT_URL: "http://qdrant.railway.internal:6333",
      RAILWAY_RUN_UID: "0",
    },
    volumeMounts: {
      "/home/node/.n8n": n8nData,
    },
  });

  const runners = service("runners", {
    source: image(imageTag.runners),
    env: {
      N8N_RUNNERS_AUTH_TOKEN: n8n.env.N8N_RUNNERS_AUTH_TOKEN,
      N8N_RUNNERS_TASK_BROKER_URI: "http://n8n.railway.internal:5679",
      N8N_RUNNERS_AUTO_SHUTDOWN_TIMEOUT: "15",
    },
  });

  const searxng = service("searxng", {
    source: image(imageTag.searxng),
    healthcheck: "/",
    healthcheckTimeout: 60,
    env: {
      SEARXNG_SECRET: { generator: "${{secret(32)}}", isSealed: true },
    },
  });

  const ollama = service("ollama", {
    source: repo,
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "deploy/railway/ollama.Dockerfile",
      watchPatterns: ["deploy/railway/ollama.Dockerfile", "deploy/railway/ollama-start.sh"],
    },
    healthcheck: "/api/tags",
    healthcheckTimeout: 120,
    env: {
      OLLAMA_HOST: "0.0.0.0:11434",
    },
    volumeMounts: {
      "/root/.ollama": ollamaData,
    },
  });

  const qdrant = service("qdrant", {
    source: image(imageTag.qdrant),
    healthcheck: "/healthz",
    healthcheckTimeout: 60,
    env: {
      RAILWAY_RUN_UID: "0",
    },
    volumeMounts: {
      "/qdrant/storage": qdrantData,
    },
  });

  const openWebui = service("open-webui", {
    source: image(imageTag.openWebui),
    healthcheck: "/health",
    healthcheckTimeout: 120,
    env: {
      OLLAMA_BASE_URL: "http://ollama.railway.internal:11434",
      PORT: "8080",
      RAILWAY_RUN_UID: "0",
      WEBUI_SECRET_KEY: { generator: "${{secret(32)}}", isSealed: true },
    },
    volumeMounts: {
      "/app/backend/data": webuiData,
    },
  });

  const panel = service("panel", {
    source: repo,
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "deploy/railway/panel.Dockerfile",
      watchPatterns: ["deploy/railway/panel.Dockerfile", "deploy/railway/services.json", "templates/panel/**"],
    },
    healthcheck: "/api/state",
    healthcheckTimeout: 60,
    env: {
      PANEL_HOST: "0.0.0.0",
      PANEL_LISTEN_PORT: "8787",
      STACK_ROOT: "/stack",
    },
  });

  const stack = group("Shask", [db, n8n, runners, searxng, ollama, qdrant, openWebui, panel]);

  return project("shask", {
    resources: [stack, n8nData, ollamaData, qdrantData, webuiData],
  });
});

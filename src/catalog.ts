export const PACKAGE_NAME = 'create-shask'

export const MAX_CHAT_MODELS = 3

export const HARNESSES = [
  {
    id: 'n8n',
    label: 'n8n',
    hint: 'Low-code workflows, Postgres, task runners, and a demo import',
  },
  {
    id: 'nod',
    label: 'Nod',
    hint: 'n8n Nod assistant. Postgres, secrets, and a build helper (no public image)',
  },
  {
    id: 'hermes',
    label: 'Hermes',
    hint: 'Nous Hermes gateway, OpenAI-compatible API',
  },
] as const

export type Harness = (typeof HARNESSES)[number]['id']

export const CHAT_MODELS = [
  {
    id: 'llama3.2:3b',
    hint: '2 GB download, about 8 GB RAM. Small Llama 3.2 for chat and tools',
  },
  {
    id: 'llama3.1:8b',
    hint: '4.9 GB download, about 16 GB RAM. Proven all-rounder',
  },
  {
    id: 'qwen3:8b',
    hint: '5.2 GB download, about 16 GB RAM. Tools and a thinking mode',
  },
  {
    id: 'gemma3:4b',
    hint: '3.3 GB download, about 8 GB RAM. Efficient, and this size can read images',
  },
  {
    id: 'deepseek-r1:8b',
    hint: '5.2 GB download, about 16 GB RAM. Reasoning model, slower per token',
  },
  {
    id: 'mistral:7b',
    hint: '4.4 GB download, about 8–16 GB RAM. Fast, long-standing default',
  },
] as const

export const EMBEDDING_MODELS = [
  {
    id: 'nomic-embed-text',
    hint: '274 MB, about 2 GB RAM. Strong English retrieval',
  },
  {
    id: 'qwen3-embedding:0.6b',
    hint: 'Small Qwen3 embedding model, still light on disk',
  },
  {
    id: 'mxbai-embed-large',
    hint: 'About 670 MB. Strong English embeddings, more RAM than nomic',
  },
  {
    id: 'embeddinggemma',
    hint: '300M Google embedding model. Compact alternative',
  },
] as const

export const PROVIDERS = [
  {
    id: 'openai',
    env: 'OPENAI_API_KEY',
    label: 'OpenAI',
    hint: 'GPT models. Written as OPENAI_API_KEY',
  },
  {
    id: 'anthropic',
    env: 'ANTHROPIC_API_KEY',
    label: 'Anthropic',
    hint: 'Claude. Written as ANTHROPIC_API_KEY',
  },
  {
    id: 'google',
    env: 'GOOGLE_API_KEY',
    label: 'Google',
    hint: 'Gemini via AI Studio. Written as GOOGLE_API_KEY',
  },
  {
    id: 'openrouter',
    env: 'OPENROUTER_API_KEY',
    label: 'OpenRouter',
    hint: 'One key, many models. Written as OPENROUTER_API_KEY',
  },
  {
    id: 'groq',
    env: 'GROQ_API_KEY',
    label: 'Groq',
    hint: 'Fast hosted inference. Written as GROQ_API_KEY',
  },
  {
    id: 'mistral',
    env: 'MISTRAL_API_KEY',
    label: 'Mistral',
    hint: 'Mistral API. Written as MISTRAL_API_KEY',
  },
] as const

export type ProviderId = (typeof PROVIDERS)[number]['id']

export const GPU_MODES = [
  { id: 'cpu', label: 'CPU', hint: 'No GPU reservation. Works everywhere Docker runs' },
  { id: 'nvidia', label: 'NVIDIA', hint: 'Reserves one NVIDIA GPU. Needs the NVIDIA container toolkit' },
  { id: 'amd', label: 'AMD', hint: 'Linux ROCm image, devices /dev/kfd and /dev/dri' },
] as const

export type GpuMode = (typeof GPU_MODES)[number]['id']

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'] as const

export type PackageManager = (typeof PACKAGE_MANAGERS)[number]

export const DEFAULT_PORTS = {
  n8n: 5678,
  ollama: 11434,
  qdrant: 6333,
  hermes: 8642,
  nod: 4310,
  webui: 3000,
} as const

export type PortName = keyof typeof DEFAULT_PORTS

export const DEFAULT_BIND_ADDRESS = '127.0.0.1'

export const VERSIONS = {
  n8n: '2.48.8',
  n8nSandbox: '1.8.1',
  ollama: '0.40.17',
  ollamaRocm: '0.40.17-rocm',
  qdrant: 'v1.20.2',
  searxng: '2026.11.23-a7163d091',
  postgres: '18-alpine',
  nodPostgres: '17-alpine',
  hermes: 'latest',
  openWebui: 'main',
} as const

export const DEMO_ENCRYPTION_KEY = 'super-secret-key'

export const FLAG_DOCS = [
  ['--yes, -y', 'Accept the defaults and skip prompts'],
  ['--name <name>', 'Project name (directory name rules apply)'],
  ['--dir <path>', 'Target directory. The first positional argument is the same thing'],
  ['--force', 'Write into a non-empty directory'],
  ['--harness <list>', 'Comma-separated: n8n, nod, hermes. Repeatable. At least one'],
  ['--ollama / --no-ollama', 'Include the Ollama service. Default with --yes: yes'],
  ['--models <list>', 'Chat models to pull. Empty string pulls none. At most 3'],
  ['--gpu <cpu|nvidia|amd>', 'Ollama profile. Default: cpu'],
  ['--providers <list>', 'Provider ids, or an empty string for none. openai, anthropic, google, openrouter, groq, mistral'],
  ['--rag / --no-rag', 'Qdrant vector store. Default with --yes: yes'],
  ['--embedding <model>', 'Embedding model when Ollama and Qdrant are both on. Default: nomic-embed-text'],
  ['--webui / --no-webui', 'Open WebUI in front of Ollama. Default: no'],
  ['--bind <address>', 'Host bind for unauthenticated ports. Default: 127.0.0.1'],
  ['--port-n8n <n>', 'n8n host port. Default: 5678'],
  ['--port-ollama <n>', 'Ollama host port. Default: 11434'],
  ['--port-qdrant <n>', 'Qdrant host port. Default: 6333'],
  ['--port-hermes <n>', 'Hermes gateway host port. Default: 8642'],
  ['--port-nod <n>', 'Nod host port. Default: 4310'],
  ['--port-webui <n>', 'Open WebUI host port. Default: 3000'],
  ['--volumes / --no-volumes', 'Named Docker volumes, or bind mounts under ./data. Default: named volumes'],
  ['--pm <npm|pnpm|yarn|bun>', 'Package manager recorded for the project. Default: auto-detect'],
  ['--git / --no-git', 'git init, and commit when a git identity exists. Default with --yes: yes'],
  ['--install / --no-install', 'Run the package manager after writing files. Default: no'],
  ['--start / --no-start', 'docker compose up -d after writing files. Default: no'],
  ['--setup / --no-setup', 'After the files exist, pull Hermes and build Nod. Default: yes'],
  ['--help, -h', 'Show flags'],
  ['--version, -v', 'Print the scaffolder version'],
] as const

export function harnessIds(): Harness[] {
  return HARNESSES.map((item) => item.id)
}

export function chatModelIds(): string[] {
  return CHAT_MODELS.map((item) => item.id)
}

export function embeddingModelIds(): string[] {
  return EMBEDDING_MODELS.map((item) => item.id)
}

export function providerIds(): ProviderId[] {
  return PROVIDERS.map((item) => item.id)
}

export function providerEnv(id: string): string | undefined {
  return PROVIDERS.find((item) => item.id === id)?.env
}

/**
 * Hermes provider ids are not the prompt ids.
 * `openai` is a Hermes alias for OpenRouter, so the OpenAI API is `openai-api`.
 * Groq and Mistral are OpenAI-compatible endpoints (`provider: custom`).
 */
export const HERMES_PROVIDER_DEFAULTS: Record<
  string,
  { provider: string; model: string; baseUrl?: string; keyEnv: string }
> = {
  openai: { provider: 'openai-api', model: 'gpt-4o-mini', keyEnv: 'OPENAI_API_KEY' },
  anthropic: { provider: 'anthropic', model: 'claude-sonnet-4-5', keyEnv: 'ANTHROPIC_API_KEY' },
  google: { provider: 'gemini', model: 'gemini-2.5-flash', keyEnv: 'GOOGLE_API_KEY' },
  openrouter: { provider: 'openrouter', model: 'openai/gpt-4o-mini', keyEnv: 'OPENROUTER_API_KEY' },
  groq: {
    provider: 'custom',
    model: 'llama-3.3-70b-versatile',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyEnv: 'GROQ_API_KEY',
  },
  mistral: {
    provider: 'custom',
    model: 'mistral-small-latest',
    baseUrl: 'https://api.mistral.ai/v1',
    keyEnv: 'MISTRAL_API_KEY',
  },
}

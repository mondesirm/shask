export const PACKAGE_NAME = '@mondesirm/create-shask'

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

export const SERVE_BACKENDS = [
  { id: 'ollama', label: 'Ollama', hint: 'Default. Pulls models into the Ollama library' },
  { id: 'vllm', label: 'vLLM', hint: 'OpenAI-compatible server. Better when several people share the stack' },
] as const

export type ServeBackend = (typeof SERVE_BACKENDS)[number]['id']

/** Catalog ids mapped to Hugging Face ids that vLLM can load. */
export const VLLM_MODEL_IDS: Record<string, string> = {
  'llama3.2:3b': 'meta-llama/Llama-3.2-3B-Instruct',
  'llama3.1:8b': 'meta-llama/Llama-3.1-8B-Instruct',
  'qwen3:8b': 'Qwen/Qwen3-8B',
  'gemma3:4b': 'google/gemma-3-4b-it',
  'deepseek-r1:8b': 'deepseek-ai/DeepSeek-R1-Distill-Llama-8B',
  'mistral:7b': 'mistralai/Mistral-7B-Instruct-v0.3',
}

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'] as const

export type PackageManager = (typeof PACKAGE_MANAGERS)[number]

export const DEFAULT_PORTS = {
  n8n: 5678,
  ollama: 11434,
  vllm: 8000,
  qdrant: 6333,
  hermes: 8642,
  nod: 4310,
  webui: 3000,
  panel: 8787,
  caddy: 8080,
  searxng: 8081,
} as const

export type PortName = keyof typeof DEFAULT_PORTS

export const DEFAULT_BIND_ADDRESS = '127.0.0.1'

export const VERSIONS = {
  n8n: '2.48.8',
  n8nSandbox: '1.8.1',
  ollama: '0.40.17',
  ollamaRocm: '0.40.17-rocm',
  vllm: 'v0.36.0',
  qdrant: 'v1.20.2',
  searxng: '2026.11.23-a7163d091',
  postgres: '18-alpine',
  nodPostgres: '17-alpine',
  hermes: 'v1.1.1',
  openWebui: 'v0.14.3',
  caddy: '2.10.2-alpine',
  redis: '7.4.7-alpine',
} as const

export const DEMO_ENCRYPTION_KEY = 'super-secret-key'

export { FLAG_DOCS } from './cli-spec.js'

export function harnessIds(): Harness[] {
  return HARNESSES.map((item) => item.id)
}

export function chatModelIds(): string[] {
  return CHAT_MODELS.map((item) => item.id)
}

export function isHuggingFaceModelId(value: string): boolean {
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._/-]+$/.test(value)
}

export function vllmModelId(value: string): string {
  return VLLM_MODEL_IDS[value] ?? value
}

export function usesVllm(options: { ollama: boolean; serve?: ServeBackend }): boolean {
  return options.ollama && options.serve === 'vllm'
}

export function usesOllama(options: { ollama: boolean; serve?: ServeBackend }): boolean {
  return options.ollama && options.serve !== 'vllm'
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

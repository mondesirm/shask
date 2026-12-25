import type { GpuMode, Harness, PackageManager, PortName, ServeBackend } from './catalog.js'

export interface ProjectOptions {
  name: string
  directory: string
  force: boolean
  harnesses: Harness[]
  ollama: boolean
  /** Local model server. ollama is the default. vllm replaces Ollama when selected. */
  serve: ServeBackend
  models: string[]
  gpu: GpuMode
  providers: string[]
  /** Env name to value. Empty string means the placeholder is left blank. */
  providerKeys: Record<string, string>
  /** Hugging Face token for gated vLLM models. Copied from HF_TOKEN. Never a flag. */
  hfToken: string
  rag: boolean
  /** Null when Qdrant is off, Ollama is off, or the user skipped an embedding pull. */
  embedding: string | null
  webui: boolean
  /** Web control panel for the selected services. Default off. */
  panel: boolean
  /** Caddy reverse proxy. One host port for the selected services. Default off. */
  caddy: boolean
  /** n8n queue mode with Redis and a worker. Only valid when n8n is selected. Default off. */
  queue: boolean
  /** SearXNG search for n8n. Only valid when n8n is selected. Default on with n8n. */
  searxng: boolean
  bindAddress: string
  ports: Record<PortName, number>
  /** True uses named volumes. False uses bind mounts under ./data. */
  namedVolumes: boolean
  packageManager: PackageManager
  git: boolean
  install: boolean
  start: boolean
  /** Pull the Hermes image and build the Nod images after the files exist. */
  setup: boolean
}

export interface SecretGroup {
  keys: string[]
  /** When set, every key in the group is written as this literal instead of a random value. */
  literal?: string
  /** Nod's vault key must be 32 bytes of base64. Everything else is hex. */
  format?: 'hex' | 'base64'
}

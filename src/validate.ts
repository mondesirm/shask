import {
  CHAT_MODELS,
  DEFAULT_BIND_ADDRESS,
  DEFAULT_PORTS,
  EMBEDDING_MODELS,
  GPU_MODES,
  HARNESSES,
  MAX_CHAT_MODELS,
  PACKAGE_MANAGERS,
  PROVIDERS,
  SERVE_BACKENDS,
  isHuggingFaceModelId,
  type GpuMode,
  type Harness,
  type PackageManager,
  type PortName,
  type ServeBackend,
} from './catalog.js'

const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/

export function validateProjectName(name: string | undefined): string | undefined {
  if (!name?.trim()) return 'Enter a project name'
  if (name !== name.trim()) return 'The name cannot start or end with a space'
  if (name.includes('/') || name.includes('\\')) return 'The name is a directory name, not a path'
  if (!NAME_PATTERN.test(name)) {
    return 'Use a lowercase directory name: letters, numbers, dots, underscores, or hyphens'
  }
  if (name === 'node_modules' || name === '.git') return `"${name}" is reserved`
  return undefined
}

export function validateHarnesses(values: readonly string[] | undefined): string | undefined {
  if (!values || values.length === 0) return 'Pick at least one harness'
  const allowed = new Set<string>(HARNESSES.map((item) => item.id))
  const unknown = values.filter((value) => !allowed.has(value))
  if (unknown.length > 0) return `Unknown harness: ${unknown.join(', ')}. Use n8n, nod, hermes`
  const unique = new Set(values)
  if (unique.size !== values.length) return 'Each harness can be selected once'
  return undefined
}

export function validateModels(values: readonly string[] | undefined, serve: ServeBackend = 'ollama'): string | undefined {
  const list = values ?? []
  if (list.length > MAX_CHAT_MODELS) {
    return `Pick at most ${MAX_CHAT_MODELS} chat models (you picked ${list.length})`
  }
  const allowed = new Set<string>(CHAT_MODELS.map((item) => item.id))
  const unknown = list.filter((value) => !allowed.has(value) && !(serve === 'vllm' && isHuggingFaceModelId(value)))
  if (unknown.length > 0) {
    return serve === 'vllm'
      ? `Unknown model: ${unknown.join(', ')}. Use a catalog id or a Hugging Face id such as Qwen/Qwen3-0.6B`
      : `Unknown model: ${unknown.join(', ')}`
  }
  const unique = new Set(list)
  if (unique.size !== list.length) return 'Each model can be selected once'
  return undefined
}

export function validateEmbedding(value: string | undefined): string | undefined {
  if (!value || value === 'none') return undefined
  const allowed = new Set<string>(EMBEDDING_MODELS.map((item) => item.id))
  if (!allowed.has(value)) return `Unknown embedding model: ${value}`
  return undefined
}

export function validateProviders(values: readonly string[] | undefined): string | undefined {
  const list = values ?? []
  const allowed = new Set<string>(PROVIDERS.map((item) => item.id))
  const unknown = list.filter((value) => !allowed.has(value))
  if (unknown.length > 0) return `Unknown provider: ${unknown.join(', ')}`
  const unique = new Set(list)
  if (unique.size !== list.length) return 'Each provider can be selected once'
  return undefined
}

export function validateGpu(value: string | undefined): string | undefined {
  if (!value) return 'Pick a GPU mode'
  const allowed = new Set<string>(GPU_MODES.map((item) => item.id))
  if (!allowed.has(value)) return `Unknown GPU mode: ${value}. Use cpu, nvidia, or amd`
  return undefined
}

export function validateServe(value: string | undefined): string | undefined {
  if (!value) return 'Pick a model server'
  const allowed = new Set<string>(SERVE_BACKENDS.map((item) => item.id))
  if (!allowed.has(value)) return `Unknown model server: ${value}. Use ollama or vllm`
  return undefined
}

export function validatePackageManager(value: string | undefined): string | undefined {
  if (!value) return 'Pick a package manager'
  if (!PACKAGE_MANAGERS.includes(value as PackageManager)) {
    return `Unknown package manager: ${value}. Use npm, pnpm, yarn, or bun`
  }
  return undefined
}

export function validateBindAddress(value: string | undefined): string | undefined {
  if (!value) return 'Enter a bind address'
  if (value === 'localhost' || value === DEFAULT_BIND_ADDRESS || value === '0.0.0.0') return undefined
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value)
  if (!match) return 'Use an IPv4 address, localhost, or 0.0.0.0'
  const octets = match.slice(1).map((part) => Number(part))
  if (octets.some((octet) => octet > 255)) return 'Each octet must be 0–255'
  return undefined
}

export function validatePort(value: string | number | undefined): string | undefined {
  if (value === undefined || value === '') return 'Enter a port'
  const port = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return 'Use a TCP port from 1 to 65535'
  return undefined
}

export function validateUniquePorts(
  ports: Partial<Record<PortName, number>>,
  active: readonly PortName[],
): string | undefined {
  const seen = new Map<number, PortName>()
  for (const name of active) {
    const port = ports[name]
    if (port === undefined) continue
    const previous = seen.get(port)
    if (previous) return `${name} and ${previous} both use port ${port}`
    seen.set(port, name)
  }
  return undefined
}

export function isHarness(value: string): value is Harness {
  return HARNESSES.some((item) => item.id === value)
}

export function isGpuMode(value: string): value is GpuMode {
  return GPU_MODES.some((item) => item.id === value)
}

export function isServeBackend(value: string): value is ServeBackend {
  return SERVE_BACKENDS.some((item) => item.id === value)
}

export function activePorts(input: {
  harnesses: readonly string[]
  ollama: boolean
  serve?: ServeBackend
  rag: boolean
  webui: boolean
  panel: boolean
  caddy: boolean
  searxng: boolean
}): PortName[] {
  const names: PortName[] = []
  if (input.harnesses.includes('n8n')) names.push('n8n')
  if (input.ollama && input.serve === 'vllm') names.push('vllm')
  else if (input.ollama) names.push('ollama')
  if (input.rag) names.push('qdrant')
  if (input.harnesses.includes('hermes')) names.push('hermes')
  if (input.harnesses.includes('nod')) names.push('nod')
  if (input.webui) names.push('webui')
  if (input.panel) names.push('panel')
  if (input.caddy) names.push('caddy')
  if (input.searxng) names.push('searxng')
  return names
}

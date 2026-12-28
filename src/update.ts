import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { renderCaddyfile } from './caddy.js'
import {
  DEFAULT_BIND_ADDRESS,
  DEFAULT_PORTS,
  VERSIONS,
  type GpuMode,
  type Harness,
  type PackageManager,
  type PortName,
  type ServeBackend,
  harnessIds,
} from './catalog.js'
import { namedVolumeNames, renderCompose } from './compose.js'
import { exampleValues, renderEnv } from './envfile.js'
import { packageVersion, templatesRoot } from './paths.js'
import { createSecretValues, defaultSecret } from './secrets.js'
import type { ProjectOptions } from './types.js'

const NOD_RUNTIME_IMAGE = 'node:24.21.0-bookworm-slim'
const PANEL_NODE_IMAGE = 'node:22-bookworm-slim'

const PIN_KEYS = [
  'N8N_VERSION',
  'N8N_SANDBOX_VERSION',
  'OLLAMA_VERSION',
  'OLLAMA_ROCM_VERSION',
  'VLLM_VERSION',
  'VLLM_NVIDIA_VERSION',
  'VLLM_ROCM_VERSION',
  'QDRANT_VERSION',
  'SEARXNG_VERSION',
  'HERMES_TAG',
  'OPEN_WEBUI_TAG',
  'CADDY_VERSION',
  'REDIS_VERSION',
  'NOD_POSTGRES_IMAGE',
  'NOD_RUNTIME_IMAGE',
  'PANEL_NODE_IMAGE',
] as const

const SECRET_KEYS = new Set([
  'POSTGRES_PASSWORD',
  'N8N_RUNNERS_AUTH_TOKEN',
  'SANDBOX_API_KEYS',
  'N8N_SANDBOX_SERVICE_API_KEY',
  'SANDBOX_API_RUNNER_REGISTRATION_TOKEN',
  'SANDBOX_RUNNER_REGISTRATION_TOKEN',
  'SANDBOX_API_RUNNER_API_KEY',
  'SANDBOX_RUNNER_API_KEYS',
  'N8N_ENCRYPTION_KEY',
  'N8N_USER_MANAGEMENT_JWT_SECRET',
  'SEARXNG_SECRET',
  'REDIS_PASSWORD',
  'QUEUE_BULL_REDIS_PASSWORD',
  'API_SERVER_KEY',
  'NOD_AUTH_TOKEN',
  'NOD_VAULT_KEY',
  'NOD_POSTGRES_PASSWORD',
  'HF_TOKEN',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GOOGLE_API_KEY',
  'OPENROUTER_API_KEY',
  'GROQ_API_KEY',
  'MISTRAL_API_KEY',
])

const PORT_ENV: Record<PortName, string> = {
  n8n: 'N8N_PORT',
  ollama: 'OLLAMA_PORT',
  vllm: 'VLLM_PORT',
  qdrant: 'QDRANT_PORT',
  hermes: 'HERMES_PORT',
  nod: 'NOD_PORT',
  webui: 'OPEN_WEBUI_PORT',
  panel: 'PANEL_PORT',
  caddy: 'CADDY_PORT',
  searxng: 'SEARXNG_PORT',
}

export interface UpdateChange {
  file: string
  detail: string
}

export interface UpdateResult {
  directory: string
  changes: UpdateChange[]
  preservedSecrets: string[]
}

interface EnvEntry {
  key: string
  value: string
  raw: string
}

interface ComposeService {
  name: string
  lines: string[]
}

interface ComposeDoc {
  preamble: string[]
  services: ComposeService[]
  trailer: string[]
}

export function updateGeneratedProject(directory: string, version: string = packageVersion()): UpdateResult {
  const root = directory
  if (!existsSync(root)) throw new Error(`Directory not found: ${root}`)
  const composePath = composeFile(root)
  if (!composePath) throw new Error(`${root} is not a generated Shask project (missing Compose file)`)
  if (!existsSync(join(root, '.env'))) throw new Error(`${root} is not a generated Shask project (missing .env)`)

  const envText = readFileSync(join(root, '.env'), 'utf8')
  const env = parseEnv(envText)
  const options = readProjectOptions(root, env.map)
  const changes: UpdateChange[] = []
  const preservedSecrets = [...SECRET_KEYS].filter((key) => env.map.has(key) && env.map.get(key) !== '')

  const desiredEnv = desiredEnvValues(options, env.map, version)
  const nextEnv = mergeEnvFile(envText, desiredEnv, changes, '.env')
  if (nextEnv !== envText) {
    writeFileSync(join(root, '.env'), nextEnv)
    chmodSync(join(root, '.env'), 0o600)
  }

  const examplePath = join(root, '.env.example')
  if (existsSync(examplePath)) {
    const exampleText = readFileSync(examplePath, 'utf8')
    const exampleDesired = desiredEnvValues(options, parseEnv(exampleText).map, version, true)
    const nextExample = mergeEnvFile(exampleText, exampleDesired, changes, '.env.example')
    if (nextExample !== exampleText) writeFileSync(examplePath, nextExample)
  }

  const composeText = readFileSync(composePath, 'utf8')
  const desiredCompose = renderCompose(options, version)
  const composeChanges: UpdateChange[] = []
  const composeName = composePath.slice(root.length + 1)
  const nextCompose = mergeCompose(composeText, desiredCompose, options, composeChanges, composeName)
  if (nextCompose !== composeText) {
    writeFileSync(composePath, nextCompose)
    changes.push(...composeChanges)
  }

  applySidecarConfig(root, options, changes)

  return { directory: root, changes, preservedSecrets }
}

export function formatUpdateReport(result: UpdateResult): string {
  const lines: string[] = []
  if (result.changes.length === 0) {
    lines.push(`Already up to date: ${result.directory}`)
  } else {
    lines.push(`Updated ${result.directory}`)
    for (const change of result.changes) lines.push(`- ${change.file}: ${change.detail}`)
  }
  if (result.preservedSecrets.length > 0) {
    lines.push(`Left existing secrets unchanged: ${result.preservedSecrets.join(', ')}`)
  }
  return `${lines.join('\n')}\n`
}

function composeFile(directory: string): string | undefined {
  for (const name of ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml', 'compose.yml']) {
    const path = join(directory, name)
    if (existsSync(path)) return path
  }
  return undefined
}

function readProjectOptions(directory: string, env: Map<string, string>): ProjectOptions {
  const configPath = join(directory, 'shask.json')
  const config = existsSync(configPath)
    ? (JSON.parse(readFileSync(configPath, 'utf8')) as Record<string, unknown>)
    : {}

  const harnesses = asHarnesses(config.harnesses ?? env.get('SHASK_HARNESSES'))
  if (harnesses.length === 0) throw new Error(`${directory} is not a generated Shask project (no harnesses found)`)

  const ollama = asBool(config.ollama, env.get('OLLAMA_ENABLED') ?? env.get('VLLM_ENABLED'), true)
  const serve = asServe(config.serve ?? env.get('SHASK_SERVE'), env.get('VLLM_ENABLED'))
  const models = asStringArray(config.models ?? env.get('OLLAMA_CHAT_MODELS') ?? env.get('VLLM_CHAT_MODELS'))
  const gpu = asGpu(config.gpu ?? env.get('OLLAMA_GPU') ?? env.get('VLLM_GPU'))
  const providers = asStringArray(config.providers ?? env.get('SHASK_PROVIDERS'))
  const rag = asBool(config.rag, env.get('QDRANT_ENABLED'), false)
  const webui = asBool(config.webui, env.get('OPEN_WEBUI_ENABLED'), false)
  const panel = asBool(config.panel, env.get('PANEL_ENABLED') ?? env.get('SHASK_PANEL'), false)
  const caddy = asBool(config.caddy, env.get('CADDY_ENABLED') ?? env.get('SHASK_CADDY'), false)
  const queue = asBool(config.queue, env.get('N8N_QUEUE') ?? env.get('SHASK_QUEUE'), false)
  const searxng = asBool(
    config.searxng,
    env.get('SEARXNG_ENABLED') ?? env.get('SHASK_SEARXNG'),
    harnesses.includes('n8n'),
  )
  const namedVolumes = asBool(config.namedVolumes, env.get('SHASK_NAMED_VOLUMES'), true)
  const packageManager = asPackageManager(config.packageManager ?? env.get('SHASK_PACKAGE_MANAGER'))
  const bindAddress = String(config.bindAddress ?? env.get('BIND_ADDRESS') ?? DEFAULT_BIND_ADDRESS)
  const embeddingRaw = config.embedding ?? env.get('EMBEDDING_MODEL') ?? null
  const embedding = embeddingRaw === null || embeddingRaw === '' || embeddingRaw === 'none' ? null : String(embeddingRaw)

  const ports: Record<PortName, number> = { ...DEFAULT_PORTS }
  const configPorts = (config.ports ?? {}) as Record<string, unknown>
  for (const name of Object.keys(DEFAULT_PORTS) as PortName[]) {
    const fromEnv = env.get(PORT_ENV[name])
    const fromConfig = configPorts[name]
    const value = fromEnv ?? (fromConfig === undefined ? undefined : String(fromConfig))
    if (value && /^\d+$/.test(value)) ports[name] = Number(value)
  }

  const providerKeys: Record<string, string> = {}
  for (const key of SECRET_KEYS) {
    const value = env.get(key)
    if (value) providerKeys[key] = value
  }

  return {
    name: String(config.name ?? env.get('COMPOSE_PROJECT_NAME') ?? 'shask'),
    directory,
    force: false,
    harnesses,
    ollama: ollama || serve === 'vllm',
    serve: ollama || serve === 'vllm' ? serve : 'ollama',
    models,
    gpu,
    providers,
    providerKeys,
    hfToken: env.get('HF_TOKEN') ?? '',
    rag,
    embedding: rag && serve !== 'vllm' && ollama ? embedding : null,
    webui,
    panel,
    caddy,
    queue: queue && harnesses.includes('n8n'),
    searxng: searxng && harnesses.includes('n8n'),
    bindAddress,
    ports,
    namedVolumes,
    packageManager,
    git: false,
    install: false,
    start: false,
    setup: asBool(config.setup, env.get('SHASK_SETUP'), true),
  }
}

function desiredEnvValues(
  options: ProjectOptions,
  existing: Map<string, string>,
  version: string,
  example = false,
): Map<string, string> {
  const secrets = example ? exampleValues(options) : secretValuesForUpdate(options, existing)
  const rendered = parseEnv(renderEnv(options, secrets, version)).map
  const desired = new Map<string, string>()
  for (const [key, value] of rendered) {
    if (PIN_KEYS.includes(key as (typeof PIN_KEYS)[number])) {
      desired.set(key, currentPin(key, options) ?? value)
      continue
    }
    if (SECRET_KEYS.has(key)) {
      desired.set(key, existing.get(key) || value)
      continue
    }
    if (existing.has(key) && !shouldRefreshDerived(key, existing.get(key) ?? '', value, options)) {
      desired.set(key, existing.get(key) ?? value)
      continue
    }
    desired.set(key, value)
  }
  return desired
}

function secretValuesForUpdate(options: ProjectOptions, existing: Map<string, string>): Record<string, string> {
  const generated = createSecretValues(options, (format) => defaultSecret(format ?? 'hex'))
  const values: Record<string, string> = { ...generated }
  for (const key of SECRET_KEYS) {
    const current = existing.get(key)
    if (current) values[key] = current
  }
  if (values.REDIS_PASSWORD && !existing.get('QUEUE_BULL_REDIS_PASSWORD')) {
    values.QUEUE_BULL_REDIS_PASSWORD = values.REDIS_PASSWORD
  }
  if (values.SANDBOX_API_KEYS) values.N8N_SANDBOX_SERVICE_API_KEY = values.SANDBOX_API_KEYS
  if (values.SANDBOX_API_RUNNER_REGISTRATION_TOKEN) {
    values.SANDBOX_RUNNER_REGISTRATION_TOKEN = values.SANDBOX_API_RUNNER_REGISTRATION_TOKEN
  }
  if (values.SANDBOX_API_RUNNER_API_KEY) values.SANDBOX_RUNNER_API_KEYS = values.SANDBOX_API_RUNNER_API_KEY
  return values
}

function currentPin(key: string, options: ProjectOptions): string | undefined {
  switch (key) {
    case 'N8N_VERSION':
      return options.harnesses.includes('n8n') ? VERSIONS.n8n : undefined
    case 'N8N_SANDBOX_VERSION':
      return options.harnesses.includes('n8n') ? VERSIONS.n8nSandbox : undefined
    case 'OLLAMA_VERSION':
      return VERSIONS.ollama
    case 'OLLAMA_ROCM_VERSION':
      return VERSIONS.ollamaRocm
    case 'VLLM_VERSION':
    case 'VLLM_NVIDIA_VERSION':
    case 'VLLM_ROCM_VERSION':
      return VERSIONS.vllm
    case 'QDRANT_VERSION':
      return VERSIONS.qdrant
    case 'SEARXNG_VERSION':
      return VERSIONS.searxng
    case 'HERMES_TAG':
      return VERSIONS.hermes
    case 'OPEN_WEBUI_TAG':
      return VERSIONS.openWebui
    case 'CADDY_VERSION':
      return VERSIONS.caddy
    case 'REDIS_VERSION':
      return VERSIONS.redis
    case 'NOD_POSTGRES_IMAGE':
      return `postgres:${VERSIONS.nodPostgres}`
    case 'NOD_RUNTIME_IMAGE':
      return NOD_RUNTIME_IMAGE
    case 'PANEL_NODE_IMAGE':
      return PANEL_NODE_IMAGE
    default:
      return undefined
  }
}

function shouldRefreshDerived(key: string, current: string, desired: string, options: ProjectOptions): boolean {
  if (current === desired) return false
  if (!options.caddy) return false
  const n8nPort = options.ports.n8n
  const searxngPort = options.ports.searxng
  const stale = new Set([
    `http://localhost:${n8nPort}`,
    `http://localhost:${n8nPort}/`,
    `http://127.0.0.1:${n8nPort}`,
    `http://127.0.0.1:${n8nPort}/`,
    `http://localhost:${searxngPort}`,
    `http://localhost:${searxngPort}/`,
    '/',
    '0',
  ])
  return (
    (key === 'N8N_EDITOR_BASE_URL' ||
      key === 'N8N_WEBHOOK_URL' ||
      key === 'N8N_PATH' ||
      key === 'N8N_PROXY_HOPS' ||
      key === 'SEARXNG_BASE_URL' ||
      key === 'PANEL_BASE_PATH') &&
    stale.has(current)
  )
}

function mergeEnvFile(
  text: string,
  desired: Map<string, string>,
  changes: UpdateChange[],
  file: string,
): string {
  const parsed = parseEnv(text)
  const seen = new Set<string>()
  const lines = text.split('\n')
  const next: string[] = []

  for (const line of lines) {
    const entry = parseEnvLine(line)
    if (!entry) {
      next.push(line)
      continue
    }
    seen.add(entry.key)
    if (!desired.has(entry.key)) {
      next.push(line)
      continue
    }
    const value = desired.get(entry.key) ?? ''
    if (entry.value === value) {
      next.push(line)
      continue
    }
    if (SECRET_KEYS.has(entry.key) && entry.value !== '') {
      next.push(line)
      continue
    }
    next.push(formatEnvLine(entry.key, value))
    changes.push({
      file,
      detail: PIN_KEYS.includes(entry.key as (typeof PIN_KEYS)[number])
        ? `${entry.key} ${entry.value || '(empty)'} -> ${value}`
        : `set ${entry.key}`,
    })
  }

  const missing = [...desired.keys()].filter((key) => !seen.has(key))
  if (missing.length > 0) {
    if (next.length > 0 && next[next.length - 1] !== '') next.push('')
    next.push('# Added by update-shask so this project matches the current Shask config.')
    for (const key of missing) {
      const value = desired.get(key) ?? ''
      next.push(formatEnvLine(key, value))
      changes.push({ file, detail: SECRET_KEYS.has(key) ? `added ${key}` : `added ${key}=${value}` })
    }
  }

  let output = next.join('\n')
  if (!output.endsWith('\n')) output += '\n'
  return output
}

function mergeCompose(
  existing: string,
  desired: string,
  options: ProjectOptions,
  changes: UpdateChange[],
  file: string,
): string {
  const current = parseCompose(existing)
  const target = parseCompose(desired)
  const currentByName = new Map(current.services.map((service) => [service.name, service]))
  const desiredNames = new Set(target.services.map((service) => service.name))
  const mergedServices: ComposeService[] = []

  const preamble = mergePreamble(current.preamble, target.preamble, changes, file)
  for (const service of target.services) {
    const previous = currentByName.get(service.name)
    if (!previous) {
      mergedServices.push(service)
      changes.push({ file, detail: `added service ${service.name}` })
      continue
    }
    const merged = mergeService(previous, service, changes, file)
    mergedServices.push(merged)
  }
  for (const service of current.services) {
    if (!desiredNames.has(service.name)) mergedServices.push(service)
  }

  const trailer = mergeTrailer(current.trailer, target.trailer, options, changes, file)
  const text = renderComposeDoc({ preamble, services: mergedServices, trailer })
  const pinned = rewriteComposePins(text, options, changes, file)
  return pinned.endsWith('\n') ? pinned : `${pinned}\n`
}

function mergePreamble(
  current: string[],
  desired: string[],
  changes: UpdateChange[],
  file: string,
): string[] {
  if (!desired.some((line) => line.startsWith('x-n8n:'))) return current.length > 0 ? current : desired
  const currentAnchor = extractAnchor(current, 'x-n8n')
  const desiredAnchor = extractAnchor(desired, 'x-n8n')
  if (!desiredAnchor) return desired
  if (!currentAnchor) {
    changes.push({ file, detail: 'added n8n service anchor' })
    return desired
  }
  const mergedAnchor = mergeBlock(currentAnchor, desiredAnchor, 'n8n anchor', changes, file)
  return replaceAnchor(desired, 'x-n8n', mergedAnchor)
}

function mergeService(
  current: ComposeService,
  desired: ComposeService,
  changes: UpdateChange[],
  file: string,
): ComposeService {
  return {
    name: desired.name,
    lines: mergeBlock(current.lines, desired.lines, desired.name, changes, file),
  }
}

function mergeBlock(
  current: string[],
  desired: string[],
  label: string,
  changes: UpdateChange[],
  file: string,
): string[] {
  const currentFields = fieldsOf(current)
  const desiredFields = fieldsOf(desired)
  const lines = [...desired]
  const extras: string[] = []

  for (const [key, block] of currentFields) {
    if (!desiredFields.has(key)) extras.push(...block)
  }

  const currentEnv = envMap(currentFields.get('environment') ?? [])
  const desiredEnv = envMap(desiredFields.get('environment') ?? [])
  for (const [key, value] of currentEnv) {
    if (!desiredEnv.has(key)) {
      insertEnv(lines, key, value)
      extras.length = 0
    }
  }
  for (const key of desiredEnv.keys()) {
    if (!currentEnv.has(key)) changes.push({ file, detail: `added ${label} environment ${key}` })
  }

  const currentVolumes = listItems(currentFields.get('volumes') ?? [])
  const desiredVolumes = new Set(listItems(desiredFields.get('volumes') ?? []))
  for (const item of currentVolumes) {
    if (!desiredVolumes.has(item)) insertListItem(lines, 'volumes', item)
  }

  if (currentFields.has('image') && desiredFields.has('image')) {
    const currentImage = fieldValue(currentFields.get('image') ?? [])
    const desiredImage = fieldValue(desiredFields.get('image') ?? [])
    if (currentImage && desiredImage && currentImage !== desiredImage) {
      changes.push({ file, detail: `${label} image ${currentImage} -> ${desiredImage}` })
    }
  }

  for (const key of desiredFields.keys()) {
    if (!currentFields.has(key) && key !== 'image') {
      changes.push({ file, detail: `added ${label} ${key}` })
    }
  }

  if (extras.length > 0) {
    const trimmed = lines[lines.length - 1] === '' ? lines.slice(0, -1) : lines
    return [...trimmed, ...extras, '']
  }
  return lines
}

function mergeTrailer(
  current: string[],
  desired: string[],
  options: ProjectOptions,
  changes: UpdateChange[],
  file: string,
): string[] {
  const desiredVolumes = volumeNames(desired)
  const currentVolumes = volumeNames(current)
  const extraVolumes = currentVolumes.filter((name) => !desiredVolumes.includes(name))
  const missing = namedVolumeNames(options).filter((name) => !currentVolumes.includes(name))
  for (const name of missing) changes.push({ file, detail: `added volume ${name}` })

  const lines = [...desired]
  if (extraVolumes.length > 0) {
    if (!lines.some((line) => line === 'volumes:')) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
      lines.push('volumes:')
    }
    const insertAt = lines.findIndex((line) => line === 'networks:')
    const volumeLines = extraVolumes.map((name) => `  ${name}:`)
    if (insertAt === -1) lines.push(...volumeLines)
    else lines.splice(insertAt, 0, ...volumeLines)
  }

  const desiredNetworks = networkNames(desired)
  for (const name of networkNames(current)) {
    if (!desiredNetworks.includes(name) && !lines.includes(`  ${name}:`)) {
      if (!lines.some((line) => line === 'networks:')) {
        if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
        lines.push('networks:')
      }
      lines.push(`  ${name}:`)
    }
  }
  return lines
}

function rewriteComposePins(
  text: string,
  options: ProjectOptions,
  changes: UpdateChange[],
  file: string,
): string {
  let next = text
  const replacements: Array<[RegExp, string, string]> = []
  if (options.harnesses.includes('n8n')) {
    replacements.push(
      [/\$\{N8N_VERSION:-[^}]+\}/g, `\${N8N_VERSION:-${VERSIONS.n8n}}`, 'n8n'],
      [/\$\{N8N_SANDBOX_VERSION:-[^}]+\}/g, `\${N8N_SANDBOX_VERSION:-${VERSIONS.n8nSandbox}}`, 'sandbox'],
      [/(docker\.io\/n8nio\/n8n:)[^\s$]+/g, `$1${VERSIONS.n8n}`, 'n8n'],
      [/(ghcr\.io\/n8n-io\/runners:)[^\s$]+/g, `$1${VERSIONS.n8n}`, 'runners'],
      [/(ghcr\.io\/n8n-io\/n8n-sandbox-service-(?:api|runner-dind|sandbox):)[^\s$]+/g, `$1${VERSIONS.n8nSandbox}`, 'sandbox'],
    )
    if (options.queue) {
      replacements.push([/\$\{REDIS_VERSION:-[^}]+\}/g, `\${REDIS_VERSION:-${VERSIONS.redis}}`, 'redis'])
    }
  }
  if (options.searxng) {
    replacements.push([/\$\{SEARXNG_VERSION:-[^}]+\}/g, `\${SEARXNG_VERSION:-${VERSIONS.searxng}}`, 'searxng'])
  }
  if (options.ollama && options.serve !== 'vllm') {
    replacements.push(
      [/\$\{OLLAMA_VERSION:-[^}]+\}/g, `\${OLLAMA_VERSION:-${VERSIONS.ollama}}`, 'ollama'],
      [/\$\{OLLAMA_ROCM_VERSION:-[^}]+\}/g, `\${OLLAMA_ROCM_VERSION:-${VERSIONS.ollamaRocm}}`, 'ollama-rocm'],
    )
  }
  if (options.ollama && options.serve === 'vllm') {
    replacements.push(
      [/\$\{VLLM_VERSION:-[^}]+\}/g, `\${VLLM_VERSION:-${VERSIONS.vllm}}`, 'vllm'],
      [/\$\{VLLM_NVIDIA_VERSION:-[^}]+\}/g, `\${VLLM_NVIDIA_VERSION:-${VERSIONS.vllm}}`, 'vllm'],
      [/\$\{VLLM_ROCM_VERSION:-[^}]+\}/g, `\${VLLM_ROCM_VERSION:-${VERSIONS.vllm}}`, 'vllm'],
    )
  }
  if (options.rag) replacements.push([/\$\{QDRANT_VERSION:-[^}]+\}/g, `\${QDRANT_VERSION:-${VERSIONS.qdrant}}`, 'qdrant'])
  if (options.harnesses.includes('hermes')) {
    replacements.push([/\$\{HERMES_TAG:-[^}]+\}/g, `\${HERMES_TAG:-${VERSIONS.hermes}}`, 'hermes'])
  }
  if (options.webui) {
    replacements.push([/\$\{OPEN_WEBUI_TAG:-[^}]+\}/g, `\${OPEN_WEBUI_TAG:-${VERSIONS.openWebui}}`, 'open-webui'])
  }
  if (options.caddy) replacements.push([/\$\{CADDY_VERSION:-[^}]+\}/g, `\${CADDY_VERSION:-${VERSIONS.caddy}}`, 'caddy'])
  if (options.harnesses.includes('nod')) {
    replacements.push(
      [/\$\{NOD_POSTGRES_IMAGE:-postgres:[^}]+\}/g, `\${NOD_POSTGRES_IMAGE:-postgres:${VERSIONS.nodPostgres}}`, 'nod-postgres'],
      [/\$\{NOD_RUNTIME_IMAGE:-[^}]+\}/g, `\${NOD_RUNTIME_IMAGE:-${NOD_RUNTIME_IMAGE}}`, 'nod-runtime'],
    )
  }
  if (options.panel) {
    replacements.push([/\$\{PANEL_NODE_IMAGE:-[^}]+\}/g, `\${PANEL_NODE_IMAGE:-${PANEL_NODE_IMAGE}}`, 'panel'])
  }

  for (const [pattern, replacement, label] of replacements) {
    const updated = next.replace(pattern, replacement)
    if (updated !== next) {
      changes.push({ file, detail: `pinned ${label} image fallback` })
      next = updated
    }
  }
  return next
}

function applySidecarConfig(directory: string, options: ProjectOptions, changes: UpdateChange[]): void {
  if (options.caddy) {
    const path = join(directory, 'caddy', 'Caddyfile')
    const desired = renderCaddyfile(options)
    if (!existsSync(path)) {
      mkdirSync(join(directory, 'caddy'), { recursive: true })
      writeFileSync(path, desired)
      changes.push({ file: 'caddy/Caddyfile', detail: 'wrote Caddy routes for the enabled services' })
    } else {
      const current = readFileSync(path, 'utf8')
      const missing = missingCaddyRoutes(current, desired)
      if (missing.length > 0) {
        writeFileSync(path, mergeCaddyfile(current, desired))
        changes.push({ file: 'caddy/Caddyfile', detail: `added routes ${missing.join(', ')}` })
      }
    }
  }

  if (options.searxng) {
    const path = join(directory, 'n8n', 'searxng-settings.yml')
    const desired = readFileSync(join(templatesRoot(), 'n8n', 'searxng-settings.yml'), 'utf8')
    if (!existsSync(path)) {
      mkdirSync(join(directory, 'n8n'), { recursive: true })
      writeFileSync(path, desired)
      changes.push({ file: 'n8n/searxng-settings.yml', detail: 'wrote SearXNG settings' })
    } else {
      const current = readFileSync(path, 'utf8')
      if (!/formats:[\s\S]*json/.test(current)) {
        writeFileSync(path, desired)
        changes.push({ file: 'n8n/searxng-settings.yml', detail: 'enabled HTML and JSON search formats' })
      }
    }
  }
}

function missingCaddyRoutes(current: string, desired: string): string[] {
  const needed = [...desired.matchAll(/handle(?:_path)? \/([A-Za-z0-9_-]+)\*/g)].map((match) => match[1] ?? '')
  return needed.filter((path) => path && !current.includes(`/${path}`))
}

function mergeCaddyfile(current: string, desired: string): string {
  if (missingCaddyRoutes(current, desired).length === 0) return current
  return desired
}

function parseEnv(text: string): { map: Map<string, string>; entries: EnvEntry[] } {
  const map = new Map<string, string>()
  const entries: EnvEntry[] = []
  for (const raw of text.split('\n')) {
    const entry = parseEnvLine(raw)
    if (!entry) continue
    map.set(entry.key, entry.value)
    entries.push(entry)
  }
  return { map, entries }
}

function parseEnvLine(line: string): EnvEntry | undefined {
  const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line)
  if (!match) return undefined
  return { key: match[1] ?? '', value: unquote(match[2] ?? ''), raw: line }
}

function unquote(value: string): string {
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return value.slice(1, -1).replaceAll('\\"', '"').replaceAll('\\\\', '\\')
  }
  return value
}

function formatEnvLine(key: string, value: string): string {
  if (value === '') return `${key}=`
  if (/^[A-Za-z0-9_,./:+-]*$/.test(value)) return `${key}=${value}`
  return `${key}="${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

function parseCompose(text: string): ComposeDoc {
  const lines = text.replace(/\n$/, '').split('\n')
  const servicesIndex = lines.findIndex((line) => line === 'services:')
  if (servicesIndex === -1) return { preamble: lines, services: [], trailer: [] }
  const preamble = lines.slice(0, servicesIndex)
  const rest = lines.slice(servicesIndex + 1)
  const trailerIndex = rest.findIndex((line) => line === 'volumes:' || line === 'networks:')
  const serviceLines = trailerIndex === -1 ? rest : rest.slice(0, trailerIndex)
  const trailer = trailerIndex === -1 ? [] : rest.slice(trailerIndex)
  return { preamble, services: splitServices(serviceLines), trailer }
}

function splitServices(lines: string[]): ComposeService[] {
  const services: ComposeService[] = []
  let current: ComposeService | undefined
  for (const line of lines) {
    const match = /^  ([A-Za-z0-9._-]+):\s*$/.exec(line)
    if (match) {
      if (current) services.push(current)
      current = { name: match[1] ?? '', lines: [line] }
      continue
    }
    if (current) current.lines.push(line)
  }
  if (current) services.push(current)
  return services
}

function renderComposeDoc(doc: ComposeDoc): string {
  const lines = [...doc.preamble]
  if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
  lines.push('services:')
  for (const service of doc.services) {
    const block = trimTrailingEmpty(service.lines)
    lines.push(...block)
    lines.push('')
  }
  if (doc.trailer.length > 0) {
    if (lines[lines.length - 1] === '') lines.pop()
    lines.push('')
    lines.push(...doc.trailer)
  }
  return `${trimTrailingEmpty(lines).join('\n')}\n`
}

function extractAnchor(lines: string[], name: string): string[] | undefined {
  const start = lines.findIndex((line) => line.startsWith(`${name}:`))
  if (start === -1) return undefined
  let end = start + 1
  while (end < lines.length && (lines[end] === '' || lines[end]?.startsWith(' '))) end += 1
  return lines.slice(start, end)
}

function replaceAnchor(lines: string[], name: string, anchor: string[]): string[] {
  const start = lines.findIndex((line) => line.startsWith(`${name}:`))
  if (start === -1) return [...anchor, '', ...lines]
  let end = start + 1
  while (end < lines.length && (lines[end] === '' || lines[end]?.startsWith(' '))) end += 1
  return [...lines.slice(0, start), ...trimTrailingEmpty(anchor), '', ...lines.slice(end)]
}

function fieldsOf(lines: string[]): Map<string, string[]> {
  const fields = new Map<string, string[]>()
  let current: string | undefined
  for (const line of lines.slice(1)) {
    const match = /^    ([A-Za-z0-9_]+):/.exec(line)
    if (match) {
      current = match[1]
      fields.set(current ?? '', [line])
      continue
    }
    if (current) fields.get(current)?.push(line)
  }
  return fields
}

function envMap(lines: string[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const line of lines.slice(1)) {
    const match = /^      ([A-Za-z0-9_]+):\s*(.*)$/.exec(line)
    if (match) map.set(match[1] ?? '', match[2] ?? '')
  }
  return map
}

function insertEnv(lines: string[], key: string, value: string): void {
  const index = lines.findIndex((line) => line.startsWith('    environment:'))
  const entry = `      ${key}: ${value}`
  if (index === -1) {
    lines.push('    environment:')
    lines.push(entry)
    return
  }
  let insertAt = index + 1
  while (insertAt < lines.length && lines[insertAt]?.startsWith('      ')) insertAt += 1
  lines.splice(insertAt, 0, entry)
}

function listItems(lines: string[]): string[] {
  return lines.slice(1).map((line) => line.trim()).filter((line) => line.startsWith('- '))
}

function insertListItem(lines: string[], field: string, item: string): void {
  const index = lines.findIndex((line) => line.startsWith(`    ${field}:`))
  if (index === -1) {
    lines.push(`    ${field}:`)
    lines.push(`      ${item}`)
    return
  }
  let insertAt = index + 1
  while (insertAt < lines.length && (lines[insertAt]?.startsWith('      ') || lines[insertAt]?.startsWith('        '))) {
    insertAt += 1
  }
  lines.splice(insertAt, 0, `      ${item}`)
}

function fieldValue(lines: string[]): string {
  const match = /^    [A-Za-z0-9_]+:\s*(.*)$/.exec(lines[0] ?? '')
  return match?.[1] ?? ''
}

function volumeNames(lines: string[]): string[] {
  const start = lines.findIndex((line) => line === 'volumes:')
  if (start === -1) return []
  const names: string[] = []
  for (const line of lines.slice(start + 1)) {
    if (line === 'networks:') break
    const match = /^  ([A-Za-z0-9._-]+):\s*$/.exec(line)
    if (match) names.push(match[1] ?? '')
  }
  return names
}

function networkNames(lines: string[]): string[] {
  const start = lines.findIndex((line) => line === 'networks:')
  if (start === -1) return []
  const names: string[] = []
  for (const line of lines.slice(start + 1)) {
    const match = /^  ([A-Za-z0-9._-]+):/.exec(line)
    if (match) names.push(match[1] ?? '')
  }
  return names
}

function trimTrailingEmpty(lines: string[]): string[] {
  const next = [...lines]
  while (next.length > 0 && next[next.length - 1] === '') next.pop()
  return next
}

function asHarnesses(value: unknown): Harness[] {
  const allowed = new Set(harnessIds())
  return asStringArray(value).filter((item): item is Harness => allowed.has(item as Harness))
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function asBool(config: unknown, env: string | undefined, fallback: boolean): boolean {
  if (typeof config === 'boolean') return config
  if (env === 'true') return true
  if (env === 'false') return false
  return fallback
}

function asServe(value: unknown, vllmEnabled: string | undefined): ServeBackend {
  if (value === 'vllm' || vllmEnabled === 'true') return 'vllm'
  return 'ollama'
}

function asGpu(value: unknown): GpuMode {
  if (value === 'nvidia' || value === 'amd' || value === 'cpu') return value
  return 'cpu'
}

function asPackageManager(value: unknown): PackageManager {
  if (value === 'pnpm' || value === 'yarn' || value === 'bun' || value === 'npm') return value
  return 'npm'
}

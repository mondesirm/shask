import { parseArgs as nodeParseArgs } from 'node:util'

import type { GpuMode, PackageManager, PortName, ServeBackend } from './catalog.js'
import { CLI_OPTIONS, type CliOption } from './cli-spec.js'

export { helpText } from './help.js'

export interface Flags {
  help: boolean
  version: boolean
  yes: boolean
  force: boolean
  name?: string
  dir?: string
  positional?: string
  harness?: string[]
  ollama?: boolean
  serve?: string
  models?: string[]
  gpu?: string
  providers?: string[]
  rag?: boolean
  embedding?: string
  webui?: boolean
  panel?: boolean
  caddy?: boolean
  queue?: boolean
  searxng?: boolean
  bind?: string
  ports: Partial<Record<'n8n' | 'ollama' | 'vllm' | 'qdrant' | 'hermes' | 'nod' | 'webui' | 'panel' | 'caddy' | 'searxng', string>>
  namedVolumes?: boolean
  packageManager?: string
  git?: boolean
  install?: boolean
  start?: boolean
  setup?: boolean
  color?: boolean
}

function splitList(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined
  const parts = (Array.isArray(value) ? value : [value]).flatMap((item) => item.split(','))
  return parts.map((item) => item.trim()).filter((item) => item.length > 0)
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asOptionalBool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asStringList(value: unknown): string[] | undefined {
  if (typeof value === 'string') return splitList(value)
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return splitList(value)
  return undefined
}

/** Drop a leading terminator, and initializer words if a wrapper left them on argv. */
export function normalizeArgv(argv: string[]): string[] {
  let args = argv
  const command = args[0]
  const initializer = args[1]
  if (
    (command === 'init' || command === 'create' || command === 'innit') &&
    (initializer === '@mondesirm/shask' || initializer === 'shask')
  ) {
    args = args.slice(2)
  }
  if (args[0] === '--') args = args.slice(1)
  return args
}

export function parseBoolEnv(value: string | undefined, name: string): boolean | undefined {
  if (value === undefined) return undefined
  const text = value.trim().toLowerCase()
  if (text === '') return undefined
  if (text === '1' || text === 'true' || text === 'yes' || text === 'on') return true
  if (text === '0' || text === 'false' || text === 'no' || text === 'off') return false
  throw new Error(`Invalid ${name} value "${value}". Use true or false.`)
}

function envRaw(option: CliOption, env: NodeJS.ProcessEnv): string | undefined {
  const primary = option.env ? env[option.env] : undefined
  if (primary !== undefined && primary.trim() !== '') return primary
  const extra = option.alsoEnv ? env[option.alsoEnv] : undefined
  if (extra !== undefined && extra.trim() !== '') return extra
  if (option.kind === 'list' && option.env && env[option.env] !== undefined) return env[option.env]
  return undefined
}

function parserOptions(): NonNullable<Parameters<typeof nodeParseArgs>[0]>['options'] {
  const options: NonNullable<Parameters<typeof nodeParseArgs>[0]>['options'] = {}
  for (const option of CLI_OPTIONS) {
    options[option.name] = {
      type: option.kind === 'boolean' ? 'boolean' : 'string',
      ...(option.short ? { short: option.short } : {}),
      ...(option.kind === 'list' ? { multiple: true } : {}),
    }
  }
  return options
}

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = {}): Flags {
  let parsed: ReturnType<typeof nodeParseArgs>
  try {
    parsed = nodeParseArgs({
      args: normalizeArgv(argv),
      allowPositionals: true,
      strict: true,
      allowNegative: true,
      options: parserOptions(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(message)
  }

  if (parsed.positionals.length > 1) {
    throw new Error(`Unexpected extra argument "${parsed.positionals[1]}". Pass one directory.`)
  }

  const values = parsed.values
  const flags: Flags = {
    help: asOptionalBool(values.help) ?? false,
    version: asOptionalBool(values.version) ?? false,
    yes: asOptionalBool(values.yes) ?? false,
    force: asOptionalBool(values.force) ?? false,
    name: asString(values.name),
    dir: asString(values.dir),
    positional: parsed.positionals[0],
    harness: asStringList(values.harness),
    ollama: asOptionalBool(values.ollama),
    serve: asString(values.serve) as ServeBackend | undefined,
    models: asStringList(values.models),
    gpu: asString(values.gpu) as GpuMode | undefined,
    providers: asStringList(values.providers),
    rag: asOptionalBool(values.rag),
    embedding: asString(values.embedding),
    webui: asOptionalBool(values.webui),
    panel: asOptionalBool(values.panel),
    caddy: asOptionalBool(values.caddy),
    queue: asOptionalBool(values.queue),
    searxng: asOptionalBool(values.searxng),
    bind: asString(values.bind),
    ports: {
      n8n: asString(values['port-n8n']),
      ollama: asString(values['port-ollama']),
      vllm: asString(values['port-vllm']),
      qdrant: asString(values['port-qdrant']),
      hermes: asString(values['port-hermes']),
      nod: asString(values['port-nod']),
      webui: asString(values['port-webui']),
      panel: asString(values['port-panel']),
      caddy: asString(values['port-caddy']),
      searxng: asString(values['port-searxng']),
    },
    namedVolumes: asOptionalBool(values.volumes),
    packageManager: asString(values.pm) as PackageManager | undefined,
    git: asOptionalBool(values.git),
    install: asOptionalBool(values.install),
    start: asOptionalBool(values.start),
    setup: asOptionalBool(values.setup),
    color: asOptionalBool(values.color),
  }
  const seen = {
    help: values.help !== undefined,
    version: values.version !== undefined,
    yes: values.yes !== undefined,
    force: values.force !== undefined,
  }
  applyEnv(flags, env, seen)
  return flags
}

function applyEnv(
  flags: Flags,
  env: NodeJS.ProcessEnv,
  seen: { help: boolean; version: boolean; yes: boolean; force: boolean },
): void {
  for (const option of CLI_OPTIONS) {
    const raw = envRaw(option, env)
    if (raw === undefined) continue
    if (option.name.startsWith('port-')) {
      const port = option.name.slice('port-'.length) as PortName
      if (flags.ports[port] !== undefined) continue
      const text = raw.trim()
      if (text) flags.ports[port] = text
      continue
    }
    if (option.name === 'volumes') {
      if (flags.namedVolumes !== undefined) continue
      const parsed = parseBoolEnv(raw, option.env ?? option.name)
      if (parsed !== undefined) flags.namedVolumes = parsed
      continue
    }
    if (option.name === 'pm') {
      if (flags.packageManager !== undefined) continue
      const text = raw.trim()
      if (text) flags.packageManager = text
      continue
    }
    if (option.kind === 'boolean') {
      const key = option.name as
        | 'yes'
        | 'force'
        | 'ollama'
        | 'rag'
        | 'webui'
        | 'panel'
        | 'caddy'
        | 'queue'
        | 'searxng'
        | 'git'
        | 'install'
        | 'start'
        | 'setup'
        | 'help'
        | 'version'
        | 'color'
      if (key === 'yes' || key === 'force' || key === 'help' || key === 'version') {
        if (seen[key]) continue
      } else if (flags[key] !== undefined) {
        continue
      }
      const parsed = parseBoolEnv(raw, option.env ?? option.alsoEnv ?? option.name)
      if (parsed === undefined) continue
      flags[key] = parsed
      continue
    }
    if (option.kind === 'list') {
      const key = option.name as 'harness' | 'models' | 'providers'
      if (flags[key] !== undefined) continue
      flags[key] = raw.split(',').map((item) => item.trim()).filter((item) => item.length > 0)
      continue
    }
    const key = option.name as 'name' | 'dir' | 'gpu' | 'embedding' | 'bind' | 'serve'
    if (flags[key] !== undefined) continue
    const text = raw.trim()
    if (text) flags[key] = text
  }
}

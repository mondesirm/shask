import { parseArgs as nodeParseArgs } from 'node:util'

import type { GpuMode, Harness, PackageManager } from './catalog.js'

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
  models?: string[]
  gpu?: string
  providers?: string[]
  rag?: boolean
  embedding?: string
  webui?: boolean
  bind?: string
  ports: Partial<Record<'n8n' | 'ollama' | 'qdrant' | 'hermes' | 'nod' | 'webui', string>>
  namedVolumes?: boolean
  packageManager?: string
  git?: boolean
  install?: boolean
  start?: boolean
  setup?: boolean
}

function splitList(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined
  const parts = (Array.isArray(value) ? value : [value]).flatMap((item) => item.split(','))
  return parts.map((item) => item.trim()).filter((item) => item.length > 0)
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asOptionalBool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asStringList(value: unknown): string[] | undefined {
  if (typeof value === 'string') return splitList(value)
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return splitList(value)
  return undefined
}

export function parseArgs(argv: string[]): Flags {
  let parsed: ReturnType<typeof nodeParseArgs>
  try {
    parsed = nodeParseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      allowNegative: true,
      options: {
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
        yes: { type: 'boolean', short: 'y', default: false },
        force: { type: 'boolean', default: false },
        name: { type: 'string' },
        dir: { type: 'string' },
        harness: { type: 'string', multiple: true },
        ollama: { type: 'boolean' },
        models: { type: 'string' },
        gpu: { type: 'string' },
        providers: { type: 'string' },
        rag: { type: 'boolean' },
        embedding: { type: 'string' },
        webui: { type: 'boolean' },
        bind: { type: 'string' },
        'port-n8n': { type: 'string' },
        'port-ollama': { type: 'string' },
        'port-qdrant': { type: 'string' },
        'port-hermes': { type: 'string' },
        'port-nod': { type: 'string' },
        'port-webui': { type: 'string' },
        volumes: { type: 'boolean' },
        pm: { type: 'string' },
        git: { type: 'boolean' },
        install: { type: 'boolean' },
        start: { type: 'boolean' },
        setup: { type: 'boolean' },
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(message)
  }

  if (parsed.positionals.length > 1) {
    throw new Error(`Unexpected extra argument "${parsed.positionals[1]}". Pass one directory.`)
  }

  const values = parsed.values
  const modelsRaw = asString(values.models)
  const models = modelsRaw === undefined ? undefined : modelsRaw.split(',').map((item) => item.trim()).filter(Boolean)
  const providers = values.providers === undefined ? undefined : (asStringList(values.providers) ?? [])

  return {
    help: asBool(values.help, false),
    version: asBool(values.version, false),
    yes: asBool(values.yes, false),
    force: asBool(values.force, false),
    name: asString(values.name),
    dir: asString(values.dir),
    positional: parsed.positionals[0],
    harness: asStringList(values.harness),
    ollama: asOptionalBool(values.ollama),
    models,
    gpu: asString(values.gpu) as GpuMode | undefined,
    providers,
    rag: asOptionalBool(values.rag),
    embedding: asString(values.embedding),
    webui: asOptionalBool(values.webui),
    bind: asString(values.bind),
    ports: {
      n8n: asString(values['port-n8n']),
      ollama: asString(values['port-ollama']),
      qdrant: asString(values['port-qdrant']),
      hermes: asString(values['port-hermes']),
      nod: asString(values['port-nod']),
      webui: asString(values['port-webui']),
    },
    namedVolumes: asOptionalBool(values.volumes),
    packageManager: asString(values.pm) as PackageManager | undefined,
    git: asOptionalBool(values.git),
    install: asOptionalBool(values.install),
    start: asOptionalBool(values.start),
    setup: asOptionalBool(values.setup),
  }
}

export function helpText(): string {
  return `create-shask

Usage
  npm init shask
  npm create shask@latest my-project
  npm create shask@latest -- --yes --harness n8n,hermes

Flags
  --yes, -y                  Accept defaults and skip prompts
  --name <name>              Project name
  --dir <path>               Target directory (or pass it as the first argument)
  --force                    Write into a non-empty directory
  --harness <list>           n8n, nod, hermes (comma-separated or repeated)
  --ollama / --no-ollama     Ollama service (default with --yes: yes)
  --models <list>            Chat models to pull, at most 3. Empty pulls none
  --gpu <cpu|nvidia|amd>     Ollama profile (default: cpu)
  --providers <list>         openai, anthropic, google, openrouter, groq, mistral
  --rag / --no-rag           Qdrant (default with --yes: yes)
  --embedding <model>        Embedding pull when Ollama and Qdrant are on
  --webui / --no-webui       Open WebUI (default: no)
  --bind <address>           Bind address for unauthenticated ports (default: 127.0.0.1)
  --port-n8n <n>             Default 5678
  --port-ollama <n>          Default 11434
  --port-qdrant <n>          Default 6333
  --port-hermes <n>          Default 8642
  --port-nod <n>             Default 4310
  --port-webui <n>           Default 3000
  --volumes / --no-volumes   Named volumes, or bind mounts under ./data
  --pm <npm|pnpm|yarn|bun>   Package manager (default: auto-detect)
  --git / --no-git           git init (default with --yes: yes)
  --install / --no-install   Install after writing files (default: no)
  --start / --no-start       docker compose up -d (default: no)
  --setup / --no-setup       Pull Hermes and build Nod after writing files (default: yes)
  --help, -h                 Show this help
  --version, -v              Print the version

Keys are never accepted as flags. The prompt can ask for them, or you can edit .env later.
.env.example only ever contains empty provider placeholders.
`
}

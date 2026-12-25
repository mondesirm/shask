export type CliCategory = 'Project' | 'Stack' | 'Network' | 'Files' | 'Info'

export interface CliOption {
  category: CliCategory
  /** parseArgs long name. */
  name: string
  short?: string
  placeholder?: string
  kind: 'boolean' | 'string' | 'list'
  /** When true, help shows the --no- form. */
  negate?: boolean
  env?: string
  /** Second env var, used only when the primary one is unset. npm init -y sets npm_config_yes. */
  alsoEnv?: string
  summary: string
}

export const CLI_OPTIONS: readonly CliOption[] = [
  {
    category: 'Project',
    name: 'yes',
    short: 'y',
    kind: 'boolean',
    env: 'SHASK_YES',
    alsoEnv: 'npm_config_yes',
    summary: 'Accept defaults for any choice you did not set',
  },
  {
    category: 'Project',
    name: 'name',
    short: 'n',
    placeholder: '<name>',
    kind: 'string',
    env: 'SHASK_NAME',
    summary: 'Project name. Lowercase letters, numbers, dots, underscores, hyphens',
  },
  {
    category: 'Project',
    name: 'dir',
    short: 'd',
    placeholder: '<path>',
    kind: 'string',
    env: 'SHASK_DIR',
    summary: 'Target directory. The first positional argument sets this too',
  },
  {
    category: 'Project',
    name: 'force',
    short: 'f',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_FORCE',
    summary: 'Write into a directory that already has files',
  },
  {
    category: 'Stack',
    name: 'harness',
    short: 'H',
    placeholder: '<id>',
    kind: 'list',
    env: 'SHASK_HARNESS',
    summary: 'Harness. Repeat the flag or separate ids with commas. n8n, nod, hermes',
  },
  {
    category: 'Stack',
    name: 'ollama',
    short: 'o',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_OLLAMA',
    summary: 'Local model server. Default with --yes: yes',
  },
  {
    category: 'Stack',
    name: 'serve',
    placeholder: '<ollama|vllm>',
    kind: 'string',
    env: 'SHASK_SERVE',
    summary: 'Model server. ollama or vllm. Default with --yes: ollama',
  },
  {
    category: 'Stack',
    name: 'models',
    short: 'm',
    placeholder: '<model>',
    kind: 'list',
    env: 'SHASK_MODELS',
    summary: 'Chat model. Repeat the flag or use commas. At most 3. Empty pulls none. vLLM also accepts a Hugging Face id',
  },
  {
    category: 'Stack',
    name: 'gpu',
    short: 'G',
    placeholder: '<cpu|nvidia|amd>',
    kind: 'string',
    env: 'SHASK_GPU',
    summary: 'Hardware profile for the local model server. Default with --yes: cpu',
  },
  {
    category: 'Stack',
    name: 'providers',
    short: 'P',
    placeholder: '<id>',
    kind: 'list',
    env: 'SHASK_PROVIDERS',
    summary: 'Model provider. Repeat the flag or use commas. Empty selects none',
  },
  {
    category: 'Stack',
    name: 'rag',
    short: 'r',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_RAG',
    summary: 'Qdrant. Default with --yes: yes',
  },
  {
    category: 'Stack',
    name: 'embedding',
    short: 'e',
    placeholder: '<model>',
    kind: 'string',
    env: 'SHASK_EMBEDDING',
    summary: 'Embedding model when Ollama and Qdrant are both on. none skips it. Default with --yes: nomic-embed-text. Unused with vLLM',
  },
  {
    category: 'Stack',
    name: 'webui',
    short: 'w',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_WEBUI',
    summary: 'Open WebUI in front of the local model server. Requires that server. Default: no',
  },
  {
    category: 'Stack',
    name: 'panel',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_PANEL',
    summary: 'Shask deck: health, start, stop, and restart for the selected services. Default: no',
  },
  {
    category: 'Stack',
    name: 'caddy',
    short: 'c',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_CADDY',
    summary: 'Caddy reverse proxy. One entry point for the selected services. Default: no',
  },
  {
    category: 'Stack',
    name: 'queue',
    short: 'q',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_QUEUE',
    summary: 'n8n queue mode with Redis and a worker. Requires n8n. Default: no',
  },
  {
    category: 'Stack',
    name: 'searxng',
    short: 's',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_SEARXNG',
    summary: 'SearXNG search for n8n. Requires n8n. Default with --yes: yes',
  },
  {
    category: 'Network',
    name: 'bind',
    short: 'b',
    placeholder: '<address>',
    kind: 'string',
    env: 'SHASK_BIND',
    summary: 'Bind address for unauthenticated ports. Default: 127.0.0.1',
  },
  {
    category: 'Network',
    name: 'port-n8n',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_N8N',
    summary: 'n8n host port. Default: 5678',
  },
  {
    category: 'Network',
    name: 'port-ollama',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_OLLAMA',
    summary: 'Ollama host port. Default: 11434',
  },
  {
    category: 'Network',
    name: 'port-vllm',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_VLLM',
    summary: 'vLLM host port. Default: 8000',
  },
  {
    category: 'Network',
    name: 'port-qdrant',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_QDRANT',
    summary: 'Qdrant host port. Default: 6333',
  },
  {
    category: 'Network',
    name: 'port-hermes',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_HERMES',
    summary: 'Hermes host port. Default: 8642',
  },
  {
    category: 'Network',
    name: 'port-nod',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_NOD',
    summary: 'Nod host port. Default: 4310',
  },
  {
    category: 'Network',
    name: 'port-webui',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_WEBUI',
    summary: 'Open WebUI host port. Default: 3000',
  },
  {
    category: 'Network',
    name: 'port-panel',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_PANEL',
    summary: 'Deck host port. Default: 8787',
  },
  {
    category: 'Network',
    name: 'port-caddy',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_CADDY',
    summary: 'Caddy host port. Default: 8080',
  },
  {
    category: 'Network',
    name: 'port-searxng',
    placeholder: '<n>',
    kind: 'string',
    env: 'SHASK_PORT_SEARXNG',
    summary: 'SearXNG host port. Default: 8081',
  },
  {
    category: 'Files',
    name: 'volumes',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_VOLUMES',
    summary: 'Named Docker volumes. --no-volumes uses ./data bind mounts. Default with --yes: named volumes',
  },
  {
    category: 'Files',
    name: 'pm',
    short: 'M',
    placeholder: '<npm|pnpm|yarn|bun>',
    kind: 'string',
    env: 'SHASK_PM',
    summary: 'Package manager for the generated scripts. Default: detected, otherwise npm',
  },
  {
    category: 'Files',
    name: 'git',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_GIT',
    summary: 'git init, and a first commit when git has a name and email. Default with --yes: yes',
  },
  {
    category: 'Files',
    name: 'install',
    short: 'i',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_INSTALL',
    summary: 'Run the package manager after writing files. Default: no',
  },
  {
    category: 'Files',
    name: 'start',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_START',
    summary: 'docker compose up -d after writing files. Default: no',
  },
  {
    category: 'Files',
    name: 'setup',
    kind: 'boolean',
    negate: true,
    env: 'SHASK_SETUP',
    summary: 'Pull the Hermes image and build the Nod images. Default: yes',
  },
  {
    category: 'Info',
    name: 'help',
    short: 'h',
    kind: 'boolean',
    summary: 'Show this help',
  },
  {
    category: 'Info',
    name: 'version',
    short: 'v',
    kind: 'boolean',
    summary: 'Print the version',
  },
  {
    category: 'Info',
    name: 'color',
    kind: 'boolean',
    negate: true,
    summary: 'Colorize help. --no-color prints the same layout in plain text',
  },
]

export function flagLabel(option: CliOption): string {
  const head = option.short ? `--${option.name}, -${option.short}` : `--${option.name}`
  const withValue = option.placeholder ? `${head} ${option.placeholder}` : head
  if (option.kind === 'boolean' && option.negate) return `${withValue} / --no-${option.name}`
  return withValue
}

/** First token is the long flag, so docs checks keep looking for `--name`. */
export const FLAG_DOCS: ReadonlyArray<readonly [string, string]> = CLI_OPTIONS.map((option) => [
  flagLabel(option),
  option.summary,
])

const RESERVED_SHORTS = new Set(CLI_OPTIONS.map((option) => option.short).filter((short): short is string => Boolean(short)))

export function assertUniqueShorts(): void {
  const seen = new Set<string>()
  for (const option of CLI_OPTIONS) {
    if (!option.short) continue
    if (option.short.length !== 1) {
      throw new Error(`Short alias for --${option.name} must be one character`)
    }
    const key = option.short
    if (seen.has(key)) throw new Error(`Short alias -${key} is used more than once`)
    seen.add(key)
  }
  void RESERVED_SHORTS
}

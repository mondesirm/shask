import { basename, resolve } from 'node:path'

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
  providerEnv,
  type GpuMode,
  type Harness,
  type PackageManager,
  type PortName,
  type ServeBackend,
} from './catalog.js'
import type { Flags } from './args.js'
import { detectPackageManager, type Prereqs } from './prereqs.js'
import type { ProjectOptions } from './types.js'
import { assertOptions } from './options.js'
import { canBindPort, findBusyPorts } from './ports.js'
import {
  activePorts,
  validateBindAddress,
  validateHarnesses,
  validateModels,
  validatePort,
  validateProjectName,
  validateProviders,
  validateServe,
  validateUniquePorts,
} from './validate.js'

export class ScaffoldCancelled extends Error {
  constructor() {
    super('Scaffold cancelled.')
    this.name = 'ScaffoldCancelled'
  }
}

export interface PromptIO {
  intro(message: string): void
  outro(message: string): void
  note(message: string, title?: string): void
  cancel(message: string): void
  log: {
    info(message: string): void
    warn(message: string): void
    success(message: string): void
    error(message: string): void
  }
  text(opts: {
    message: string
    placeholder?: string
    defaultValue?: string
    initialValue?: string
    validate?: (value: string | undefined) => string | undefined
  }): Promise<string | symbol>
  confirm(opts: { message: string; initialValue?: boolean }): Promise<boolean | symbol>
  select<T extends string>(opts: {
    message: string
    options: ReadonlyArray<{ value: T; label?: string; hint?: string }>
    initialValue?: T
  }): Promise<T | symbol>
  multiselect<T extends string>(opts: {
    message: string
    options: ReadonlyArray<{ value: T; label?: string; hint?: string }>
    initialValues?: readonly T[]
    required?: boolean
    validate?: (value: readonly T[] | undefined) => string | undefined
  }): Promise<T[] | symbol>
  isCancel(value: unknown): value is symbol
  spinner?: () => { start(message: string): void; stop(message: string): void }
}

export interface FileProbe {
  exists(path: string): boolean
  isFile(path: string): boolean
  isNonEmpty(path: string): boolean
}

export interface CollectInput {
  flags: Flags
  io: PromptIO
  cwd: string
  isTTY: boolean
  prereqs: Prereqs
  probe: FileProbe
  isPortFree?: (port: number, host: string) => Promise<boolean>
  detectPm?: () => PackageManager
  env?: NodeJS.ProcessEnv
}

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message)
  return value
}

export async function collectOptions(input: CollectInput): Promise<ProjectOptions> {
  const { flags, io } = input
  const take = <T>(value: T | symbol): T => {
    if (io.isCancel(value)) {
      io.cancel('Scaffold cancelled.')
      throw new ScaffoldCancelled()
    }
    return value
  }
  const canPrompt = input.isTTY && !flags.yes
  const needFlag = (flag: string) => {
    throw new Error(`Pass ${flag} or --yes. This terminal is not interactive.`)
  }

  let name = flags.name
  if (!name && flags.positional) {
    const implied = basename(resolve(input.cwd, flags.positional))
    if (!validateProjectName(implied)) name = implied
  }
  if (!name) {
    if (flags.yes) name = 'shask-app'
    else if (!canPrompt) needFlag('--name')
    else {
      name = take(
        await io.text({
          message: 'Project name',
          placeholder: 'my-shask',
          defaultValue: 'shask-app',
          validate: validateProjectName,
        }),
      )
    }
  }
  const projectName = required(name, 'Enter a project name')
  const nameError = validateProjectName(projectName)
  if (nameError) throw new Error(nameError)

  let directoryInput = flags.dir ?? flags.positional
  if (!directoryInput) {
    if (flags.yes) directoryInput = projectName
    else if (!canPrompt) needFlag('--dir')
    else {
      directoryInput = take(
        await io.text({
          message: 'Target directory',
          initialValue: projectName,
          defaultValue: projectName,
          validate: (value) => (value && value.trim() ? undefined : 'Enter a directory'),
        }),
      )
    }
  }
  const directory = resolve(input.cwd, required(directoryInput, 'Enter a directory'))
  if (input.probe.isFile(directory)) throw new Error(`${directory} is a file`)
  if (input.probe.exists(directory) && input.probe.isNonEmpty(directory) && !flags.force) {
    if (!canPrompt) {
      throw new Error(`${directory} is not empty. Pass --force to write into it.`)
    }
    const overwrite = take(
      await io.confirm({
        message: `${directory} is not empty. Write into it?`,
        initialValue: false,
      }),
    )
    if (!overwrite) {
      io.cancel('Scaffold cancelled.')
      throw new ScaffoldCancelled()
    }
  }

  let harnesses = flags.harness
  if (harnesses === undefined) {
    if (flags.yes) harnesses = ['n8n']
    else if (!canPrompt) needFlag('--harness')
    else {
      harnesses = take(
        await io.multiselect({
          message: 'Harnesses',
          required: true,
          initialValues: ['n8n'],
          options: HARNESSES.map((item) => ({ value: item.id, label: item.label, hint: item.hint })),
          validate: (value) => validateHarnesses(value),
        }),
      )
    }
  }
  const harnessError = validateHarnesses(harnesses)
  if (harnessError) throw new Error(harnessError)
  const selectedHarnessList = required(harnesses, 'Pick at least one harness')

  let queue = false
  if (selectedHarnessList.includes('n8n')) {
    if (flags.queue !== undefined) queue = flags.queue
    else if (flags.yes) queue = false
    else if (!canPrompt) needFlag('--queue or --no-queue')
    else {
      queue = take(
        await io.confirm({
          message: 'Run n8n in queue mode with Redis and a worker?',
          initialValue: false,
        }),
      )
    }
  } else if (flags.queue) {
    throw new Error('n8n queue mode requires n8n.')
  }

  let searxng = false
  if (selectedHarnessList.includes('n8n')) {
    if (flags.searxng !== undefined) searxng = flags.searxng
    else if (flags.yes) searxng = true
    else if (!canPrompt) needFlag('--searxng or --no-searxng')
    else {
      searxng = take(
        await io.confirm({
          message: 'Add SearXNG search for n8n?',
          initialValue: true,
        }),
      )
    }
  } else if (flags.searxng) {
    throw new Error('SearXNG requires n8n.')
  }

  let ollama = flags.ollama
  if (ollama === undefined) {
    if (flags.yes) ollama = true
    else if (!canPrompt) needFlag('--ollama or --no-ollama')
    else {
      ollama = take(await io.confirm({ message: 'Run a self-hosted LLM?', initialValue: true }))
    }
  }

  let serve: ServeBackend = 'ollama'
  if (ollama) {
    if (flags.serve !== undefined) {
      const serveError = validateServe(flags.serve)
      if (serveError) throw new Error(serveError)
      serve = flags.serve as ServeBackend
    } else if (flags.yes) serve = 'ollama'
    else if (!canPrompt) needFlag('--serve')
    else {
      serve = take(
        await io.select({
          message: 'Model server',
          initialValue: 'ollama',
          options: SERVE_BACKENDS.map((item) => ({ value: item.id, label: item.label, hint: item.hint })),
        }),
      )
    }
  } else if (flags.serve !== undefined && flags.serve !== 'ollama') {
    throw new Error('--serve applies when a local model server is enabled.')
  }

  let models: string[] = []
  if (ollama) {
    if (flags.models !== undefined) models = flags.models
    else if (flags.yes) models = ['llama3.2:3b']
    else if (!canPrompt) needFlag('--models')
    else {
      models = take(
        await io.multiselect({
          message: serve === 'vllm' ? `Models to serve (1–${MAX_CHAT_MODELS})` : `Models to pull (0–${MAX_CHAT_MODELS})`,
          required: serve === 'vllm',
          initialValues: ['llama3.2:3b'],
          options: CHAT_MODELS.map((item) => ({ value: item.id, label: item.id, hint: item.hint })),
          validate: (value) => validateModels(value, serve),
        }),
      )
    }
    const modelError = validateModels(models, serve)
    if (modelError) throw new Error(modelError)
    if (serve === 'vllm' && models.length === 0) throw new Error('vLLM needs a chat model')
  } else if (flags.models && flags.models.length > 0) {
    throw new Error('Chat models require a local model server. Drop --models or allow the server.')
  }

  let gpu: GpuMode = 'cpu'
  if (ollama) {
    if (flags.gpu !== undefined) {
      if (flags.gpu !== 'cpu' && flags.gpu !== 'nvidia' && flags.gpu !== 'amd') {
        throw new Error(`Unknown GPU mode: ${flags.gpu}. Use cpu, nvidia, or amd`)
      }
      gpu = flags.gpu
    } else if (flags.yes) gpu = 'cpu'
    else if (!canPrompt) needFlag('--gpu')
    else {
      gpu = take(
        await io.select({
          message: 'Model server hardware',
          initialValue: 'cpu',
          options: GPU_MODES.map((item) => ({ value: item.id, label: item.label, hint: item.hint })),
        }),
      )
    }
  } else if (flags.gpu !== undefined) {
    throw new Error('--gpu applies when a local model server is enabled.')
  }

  let providers = flags.providers
  if (providers === undefined) {
    if (flags.yes) providers = []
    else if (!canPrompt) needFlag('--providers')
    else {
      const useProviders = take(
        await io.confirm({
          message: 'Use model provider API keys (Hermes-style gateway setup)?',
          initialValue: false,
        }),
      )
      providers = useProviders
        ? take(
            await io.multiselect({
              message: 'Providers',
              required: true,
              options: PROVIDERS.map((item) => ({ value: item.id, label: item.label, hint: item.hint })),
              validate: (value) => validateProviders(value),
            }),
          )
        : []
    }
  }
  const selectedProviders = required(providers, 'Pick providers or pass --providers')
  const providerError = validateProviders(selectedProviders)
  if (providerError) throw new Error(providerError)

  const providerKeys: Record<string, string> = {}
  const sourceEnv = input.env ?? {}
  for (const provider of selectedProviders) {
    const envName = providerEnv(provider)
    const preset = envName ? sourceEnv[envName]?.trim() : undefined
    if (envName && preset) providerKeys[envName] = preset
  }
  const missingKeys = selectedProviders.filter((provider) => {
    const envName = providerEnv(provider)
    return Boolean(envName && !providerKeys[envName])
  })
  if (missingKeys.length > 0 && canPrompt) {
    const enterNow = take(
      await io.confirm({
        message: 'Enter provider keys now? Otherwise leave placeholders and edit .env later.',
        initialValue: false,
      }),
    )
    if (enterNow) {
      io.log.info('The terminal will show what you paste. Keys are written only to .env.')
      for (const provider of missingKeys) {
        const envName = providerEnv(provider)
        if (!envName) continue
        const value = take(
          await io.text({
            message: envName,
            placeholder: 'leave blank to fill in later',
            defaultValue: '',
          }),
        )
        providerKeys[envName] = value.trim()
      }
    }
  }

  let rag = flags.rag
  if (rag === undefined) {
    if (flags.yes) rag = true
    else if (!canPrompt) needFlag('--rag or --no-rag')
    else rag = take(await io.confirm({ message: 'Add RAG with the Qdrant image?', initialValue: true }))
  }

  let embedding: string | null = null
  if (rag && ollama && serve !== 'vllm') {
    if (flags.embedding !== undefined) {
      embedding = flags.embedding === 'none' ? null : flags.embedding
    } else if (flags.yes) embedding = 'nomic-embed-text'
    else if (!canPrompt) needFlag('--embedding')
    else {
      const picked = take(
        await io.select({
          message: 'Embedding model to pull',
          initialValue: 'nomic-embed-text',
          options: [
            ...EMBEDDING_MODELS.map((item) => ({ value: item.id, label: item.id, hint: item.hint })),
            { value: 'none', label: 'None', hint: 'Start Qdrant without pulling an embedding model' },
          ],
        }),
      )
      embedding = picked === 'none' ? null : picked
    }
  } else if (flags.embedding && flags.embedding !== 'none') {
    throw new Error('--embedding requires Ollama and Qdrant.')
  }

  let webui = false
  if (ollama) {
    if (flags.webui !== undefined) webui = flags.webui
    else if (flags.yes) webui = false
    else if (!canPrompt) needFlag('--webui or --no-webui')
    else {
      webui = take(
        await io.confirm({
          message: serve === 'vllm' ? 'Add Open WebUI in front of vLLM?' : 'Add Open WebUI in front of Ollama?',
          initialValue: false,
        }),
      )
    }
  } else if (flags.webui) {
    throw new Error('Open WebUI requires a local model server.')
  }

  let panel = flags.panel
  if (panel === undefined) {
    if (flags.yes) panel = false
    else if (!canPrompt) needFlag('--panel or --no-panel')
    else {
      panel = take(
        await io.confirm({
          message: 'Add the Shask deck, a web panel for health plus start, stop, and restart?',
          initialValue: false,
        }),
      )
    }
  }

  let caddy = flags.caddy
  if (caddy === undefined) {
    if (flags.yes) caddy = false
    else if (!canPrompt) needFlag('--caddy or --no-caddy')
    else {
      caddy = take(
        await io.confirm({
          message: 'Add Caddy as one entry point for the selected services?',
          initialValue: false,
        }),
      )
    }
  }

  let bindAddress = flags.bind
  if (!bindAddress) {
    if (flags.yes) bindAddress = DEFAULT_BIND_ADDRESS
    else if (!canPrompt) needFlag('--bind')
    else {
      bindAddress = take(
        await io.text({
          message: 'Bind address for the model server, Qdrant, Hermes, Nod, Open WebUI, the deck, and Caddy',
          initialValue: DEFAULT_BIND_ADDRESS,
          defaultValue: DEFAULT_BIND_ADDRESS,
          validate: validateBindAddress,
        }),
      )
    }
  }
  const selectedBind = required(bindAddress, 'Enter a bind address')
  const bindError = validateBindAddress(selectedBind)
  if (bindError) throw new Error(bindError)

  const ports: Record<PortName, number> = { ...DEFAULT_PORTS }
  const portFlags: Array<[PortName, string | undefined]> = [
    ['n8n', flags.ports.n8n],
    ['ollama', flags.ports.ollama],
    ['vllm', flags.ports.vllm],
    ['qdrant', flags.ports.qdrant],
    ['hermes', flags.ports.hermes],
    ['nod', flags.ports.nod],
    ['webui', flags.ports.webui],
    ['panel', flags.ports.panel],
    ['caddy', flags.ports.caddy],
    ['searxng', flags.ports.searxng],
  ]
  for (const [name, value] of portFlags) {
    if (value === undefined) continue
    const portError = validatePort(value)
    if (portError) throw new Error(`--port-${name}: ${portError}`)
    ports[name] = Number(value)
  }
  const anyPortFlag = portFlags.some(([, value]) => value !== undefined)
  const selectedHarnesses = selectedHarnessList
  const useOllama = required(ollama, 'Choose whether to run Ollama')
  const useRag = required(rag, 'Choose whether to add Qdrant')
  const usePanel = required(panel, 'Choose whether to add the deck')
  const useCaddy = required(caddy, 'Choose whether to add Caddy')
  const active = activePorts({
    harnesses: selectedHarnesses,
    ollama: useOllama,
    serve,
    rag: useRag,
    webui,
    panel: usePanel,
    caddy: useCaddy,
    searxng,
  })
  if (!anyPortFlag && canPrompt) {
    const customize = take(await io.confirm({ message: 'Customize host ports?', initialValue: false }))
    if (customize) {
      for (const name of active) {
        const value = take(
          await io.text({
            message: `Port for ${name}`,
            initialValue: String(ports[name]),
            validate: validatePort,
          }),
        )
        ports[name] = Number(value)
      }
    }
  }

  const uniqueError = validateUniquePorts(ports, active)
  if (uniqueError) throw new Error(uniqueError)
  await ensureFreePorts(ports, active, selectedBind, input, io, take, canPrompt)

  let namedVolumes = flags.namedVolumes
  if (namedVolumes === undefined) {
    if (flags.yes) namedVolumes = true
    else if (!canPrompt) needFlag('--volumes or --no-volumes')
    else {
      namedVolumes = take(
        await io.confirm({
          message: 'Persist data in named Docker volumes? No uses ./data bind mounts.',
          initialValue: true,
        }),
      )
    }
  }

  const detectedPm = (input.detectPm ?? detectPackageManager)()
  let packageManager = flags.packageManager
  if (!packageManager) {
    if (flags.yes) packageManager = detectedPm
    else if (!canPrompt) needFlag('--pm')
    else {
      packageManager = take(
        await io.select({
          message: 'Package manager',
          initialValue: detectedPm,
          options: PACKAGE_MANAGERS.map((id) => ({
            value: id,
            label: id,
            hint: id === detectedPm ? 'detected' : undefined,
          })),
        }),
      )
    }
  }
  if (!PACKAGE_MANAGERS.includes(packageManager as PackageManager)) {
    throw new Error(`Unknown package manager: ${packageManager}`)
  }

  let git = flags.git
  if (git === undefined) {
    if (!input.prereqs.git) git = false
    else if (flags.yes) git = true
    else if (!canPrompt) needFlag('--git or --no-git')
    else git = take(await io.confirm({ message: 'Initialize a git repository?', initialValue: true }))
  }
  if (git && !input.prereqs.git) {
    io.log.warn('git is not installed. Skipping git init.')
    git = false
  }

  let install = flags.install
  if (install === undefined) {
    if (flags.yes) install = false
    else if (!canPrompt) needFlag('--install or --no-install')
    else install = take(await io.confirm({ message: 'Install package manager dependencies?', initialValue: false }))
  }

  let start = flags.start
  if (start === undefined) {
    if (!input.prereqs.docker || !input.prereqs.compose) {
      io.log.warn('Docker Compose was not found. The project will still be written. Start it after Docker is installed.')
    }
    if (flags.yes) start = false
    else if (!canPrompt) needFlag('--start or --no-start')
    else {
      start = take(
        await io.confirm({
          message: 'Start the stack with docker compose when scaffolding finishes?',
          initialValue: false,
        }),
      )
    }
  }

  const options: ProjectOptions = {
    name: projectName,
    directory,
    force: flags.force,
    harnesses: selectedHarnesses as Harness[],
    ollama: useOllama,
    serve: useOllama ? serve : 'ollama',
    models,
    gpu,
    providers: selectedProviders,
    providerKeys,
    hfToken: (input.env ?? {}).HF_TOKEN?.trim() ?? '',
    rag: useRag,
    embedding,
    webui,
    panel: usePanel,
    caddy: useCaddy,
    queue,
    searxng,
    bindAddress: selectedBind,
    ports,
    namedVolumes: required(namedVolumes, 'Choose how to persist data'),
    packageManager: required(packageManager, 'Pick a package manager') as PackageManager,
    git: required(git, 'Choose whether to initialize git'),
    install: required(install, 'Choose whether to install dependencies'),
    start: required(start, 'Choose whether to start the stack'),
    setup: flags.setup ?? true,
  }
  assertOptions(options)
  return options
}

async function ensureFreePorts(
  ports: Record<PortName, number>,
  active: PortName[],
  host: string,
  input: CollectInput,
  io: PromptIO,
  take: <T>(value: T | symbol) => T,
  canPrompt: boolean,
): Promise<void> {
  const isFree = input.isPortFree ?? canBindPort
  for (let attempt = 0; attempt < 5; attempt++) {
    const busy = await findBusyPorts(ports, active, host, isFree)
    if (busy.length === 0) return
    const message = busy.map((item) => `${item.name} port ${item.port} is already in use`).join('; ')
    if (!canPrompt) throw new Error(message)
    io.log.warn(message)
    for (const item of busy) {
      const value = take(
        await io.text({
          message: `Another port for ${item.name}`,
          initialValue: String(item.port + 1),
          validate: validatePort,
        }),
      )
      ports[item.name] = Number(value)
    }
    const uniqueError = validateUniquePorts(ports, active)
    if (uniqueError) throw new Error(uniqueError)
  }
  throw new Error('Could not find free ports. Pass --port-* flags to choose them.')
}

import type { PackageManager } from './catalog.js'

export function runScript(pm: PackageManager, script: string): string {
  if (pm === 'yarn') return `yarn ${script}`
  return `${pm} run ${script}`
}
import type { ProjectOptions } from './types.js'
import { publishedPorts } from './options.js'
import { pullModelList } from './envfile.js'
import { caddyRoutes } from './caddy.js'

export function renderSummary(options: ProjectOptions): string {
  const lines = [
    `Project: ${options.name}`,
    `Directory: ${options.directory}`,
    `Harnesses: ${options.harnesses.join(', ')}`,
    `Model server: ${options.ollama ? `${options.serve} ${options.gpu}` : 'off'}`,
  ]
  if (options.ollama) {
    const pulls = options.serve === 'vllm' ? options.models : pullModelList(options)
    lines.push(`Models: ${pulls.length > 0 ? pulls.join(', ') : 'none'}`)
  }
  lines.push(`Qdrant: ${options.rag ? 'on' : 'off'}`)
  if (options.embedding) lines.push(`Embedding: ${options.embedding}`)
  lines.push(`Open WebUI: ${options.webui ? 'on' : 'off'}`)
  lines.push(`Deck: ${options.panel ? 'on' : 'off'}`)
  lines.push(`Caddy: ${options.caddy ? 'on' : 'off'}`)
  lines.push(`n8n queue: ${options.queue ? 'on' : 'off'}`)
  lines.push(`SearXNG: ${options.searxng ? 'on' : 'off'}`)
  lines.push(`Providers: ${options.providers.length > 0 ? options.providers.join(', ') : 'none'}`)
  lines.push(`Volumes: ${options.namedVolumes ? 'named Docker volumes' : 'bind mounts under ./data'}`)
  lines.push(`Package manager: ${options.packageManager}`)
  const ports = publishedPorts(options)
    .map((item) => `${item.name} ${item.url}`)
    .join(', ')
  if (ports) lines.push(`Endpoints: ${ports}`)
  return lines.join('\n')
}

export function renderNextSteps(options: ProjectOptions, notes: string[]): string {
  const lines = [`cd ${options.directory}`]
  if (options.harnesses.includes('hermes') && !options.setup) {
    lines.push(`${runScript(options.packageManager, 'setup:hermes')}    # pulls the Hermes image`)
  }
  if (options.harnesses.includes('nod')) {
    if (!options.setup) {
      lines.push(`${runScript(options.packageManager, 'setup:nod')}    # clones n8n-io/nod and builds the Nod images`)
    }
    lines.push(runScript(options.packageManager, 'up:nod'))
  }
  const startsMain =
    options.harnesses.includes('n8n') ||
    options.harnesses.includes('hermes') ||
    options.ollama ||
    options.rag ||
    options.webui ||
    options.panel ||
    options.caddy ||
    options.searxng
  if (startsMain) lines.push(runScript(options.packageManager, 'up'))
  for (const endpoint of publishedPorts(options)) {
    if (endpoint.name === 'nod') continue
    const label = endpoint.name === 'panel' ? 'deck' : endpoint.name
    lines.push(`${label}: ${endpoint.url}`)
  }
  if (options.harnesses.includes('nod')) {
    lines.push(`nod: http://127.0.0.1:${options.ports.nod}/api/health (Bearer NOD_AUTH_TOKEN)`)
  }
  if (options.caddy) {
    for (const route of caddyRoutes(options)) {
      const path = route.name === 'n8n' ? `${route.url}/` : route.url
      lines.push(`${route.name} via Caddy: ${path}`)
    }
  }
  if (options.providers.length > 0) {
    const filled = options.providers.filter((id) => {
      const key = {
        openai: 'OPENAI_API_KEY',
        anthropic: 'ANTHROPIC_API_KEY',
        google: 'GOOGLE_API_KEY',
        openrouter: 'OPENROUTER_API_KEY',
        groq: 'GROQ_API_KEY',
        mistral: 'MISTRAL_API_KEY',
      }[id]
      return key ? Boolean(options.providerKeys[key]) : false
    })
    if (filled.length !== options.providers.length) {
      lines.push('Add the remaining provider keys to .env when you have them.')
    }
  }
  lines.push('.env holds generated secrets. .env.example holds placeholders. Do not commit .env.')
  for (const note of notes) lines.push(note)
  return lines.join('\n')
}

export function upScript(options: ProjectOptions): string {
  const onlyNod =
    options.harnesses.length === 1 &&
    options.harnesses[0] === 'nod' &&
    !options.ollama &&
    !options.rag &&
    !options.webui &&
    !options.panel &&
    !options.caddy &&
    !options.searxng
  if (onlyNod) return 'docker compose --profile nod up -d'
  return 'docker compose up -d'
}

export function installArgv(pm: PackageManager): string[] {
  if (pm === 'yarn') return ['yarn', 'install']
  if (pm === 'pnpm') return ['pnpm', 'install']
  if (pm === 'bun') return ['bun', 'install']
  return ['npm', 'install']
}

export function hasPublicServices(options: ProjectOptions): boolean {
  return (
    options.harnesses.includes('n8n') ||
    options.harnesses.includes('hermes') ||
    options.ollama ||
    options.rag ||
    options.webui ||
    options.panel ||
    options.caddy ||
    options.searxng
  )
}

import { composeProjectName } from './compose.js'
import type { ProjectOptions } from './types.js'

export interface DeckService {
  id: string
  label: string
  role: string
  /** Compose service names, started in this order and stopped in reverse. */
  compose: string[]
  probe: { url: string; authEnv?: string }
  publicUrl: string
}

function browserHost(bind: string): string {
  if (bind === '0.0.0.0') return '127.0.0.1'
  return bind
}

function publicUrl(bind: string, port: number): string {
  return `http://${browserHost(bind)}:${port}`
}

function ollamaService(gpu: ProjectOptions['gpu']): string {
  if (gpu === 'nvidia') return 'ollama-gpu'
  if (gpu === 'amd') return 'ollama-gpu-amd'
  return 'ollama-cpu'
}

function vllmService(gpu: ProjectOptions['gpu']): string {
  if (gpu === 'nvidia') return 'vllm-gpu'
  if (gpu === 'amd') return 'vllm-gpu-amd'
  return 'vllm-cpu'
}

/** Services the deck may health-check and start, stop, or restart. */
export function deckServices(options: ProjectOptions): DeckService[] {
  const services: DeckService[] = []
  const bind = options.bindAddress

  if (options.harnesses.includes('n8n')) {
    services.push({
      id: 'n8n',
      label: 'n8n',
      role: 'Workflows',
      compose: [
        'postgres',
        'sandbox-api',
        'sandbox-runner-1',
        ...(options.searxng ? ['searxng'] : []),
        ...(options.queue ? ['redis'] : []),
        'n8n',
        'runners',
        ...(options.queue ? ['n8n-worker'] : []),
      ],
      probe: { url: 'http://n8n:5678/healthz' },
      publicUrl: publicUrl(bind, options.ports.n8n),
    })
  }
  if (options.harnesses.includes('nod')) {
    services.push({
      id: 'nod',
      label: 'Nod',
      role: 'Assistant',
      compose: ['nod-postgres', 'runtime', 'browser', 'workspace-network', 'workspace', 'nod'],
      probe: { url: `http://nod:${options.ports.nod}/api/health`, authEnv: 'NOD_AUTH_TOKEN' },
      publicUrl: publicUrl(bind, options.ports.nod),
    })
  }
  if (options.harnesses.includes('hermes')) {
    services.push({
      id: 'hermes',
      label: 'Hermes',
      role: 'Gateway',
      compose: ['hermes'],
      probe: { url: `http://hermes:${options.ports.hermes}/health` },
      publicUrl: publicUrl(bind, options.ports.hermes),
    })
  }
  if (options.ollama && options.serve === 'vllm') {
    services.push({
      id: 'vllm',
      label: 'vLLM',
      role: 'Models',
      compose: [vllmService(options.gpu)],
      probe: { url: 'http://vllm:8000/v1/models' },
      publicUrl: publicUrl(bind, options.ports.vllm),
    })
  } else if (options.ollama) {
    services.push({
      id: 'ollama',
      label: 'Ollama',
      role: 'Models',
      compose: [ollamaService(options.gpu)],
      probe: { url: 'http://ollama:11434/api/tags' },
      publicUrl: publicUrl(bind, options.ports.ollama),
    })
  }
  if (options.rag) {
    services.push({
      id: 'qdrant',
      label: 'Qdrant',
      role: 'Vectors',
      compose: ['qdrant'],
      probe: { url: 'http://qdrant:6333/healthz' },
      publicUrl: publicUrl(bind, options.ports.qdrant),
    })
  }
  if (options.webui) {
    services.push({
      id: 'webui',
      label: 'Open WebUI',
      role: 'Chat',
      compose: ['open-webui'],
      probe: { url: 'http://open-webui:8080/health' },
      publicUrl: publicUrl(bind, options.ports.webui),
    })
  }
  if (options.caddy) {
    services.push({
      id: 'caddy',
      label: 'Caddy',
      role: 'Proxy',
      compose: ['caddy'],
      probe: { url: 'http://caddy:8080/' },
      publicUrl: publicUrl(bind, options.ports.caddy),
    })
  }
  return services
}

export function renderDeckCatalog(options: ProjectOptions): string {
  return `${JSON.stringify(
    {
      project: composeProjectName(options.name),
      services: deckServices(options),
    },
    null,
    2,
  )}\n`
}

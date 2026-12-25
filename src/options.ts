import type { PortName } from './catalog.js'
import type { ProjectOptions } from './types.js'
import {
  activePorts,
  validateBindAddress,
  validateEmbedding,
  validateGpu,
  validateHarnesses,
  validateModels,
  validatePackageManager,
  validatePort,
  validateProjectName,
  validateProviders,
  validateUniquePorts,
} from './validate.js'

export function assertOptions(options: ProjectOptions): void {
  const errors: string[] = []
  const nameError = validateProjectName(options.name)
  if (nameError) errors.push(nameError)
  const harnessError = validateHarnesses(options.harnesses)
  if (harnessError) errors.push(harnessError)

  if (options.ollama) {
    const modelError = validateModels(options.models)
    if (modelError) errors.push(modelError)
    const gpuError = validateGpu(options.gpu)
    if (gpuError) errors.push(gpuError)
  } else if (options.models.length > 0) {
    errors.push('Chat models require Ollama')
  }

  if (options.webui && !options.ollama) errors.push('Open WebUI requires Ollama')
  if (options.queue && !options.harnesses.includes('n8n')) errors.push('n8n queue mode requires n8n')
  if (options.searxng && !options.harnesses.includes('n8n')) errors.push('SearXNG requires n8n')

  const providerError = validateProviders(options.providers)
  if (providerError) errors.push(providerError)

  if (options.rag && options.ollama) {
    if (options.embedding) {
      const embeddingError = validateEmbedding(options.embedding)
      if (embeddingError) errors.push(embeddingError)
    }
  } else if (options.embedding) {
    errors.push('An embedding model requires Ollama and Qdrant')
  }

  const bindError = validateBindAddress(options.bindAddress)
  if (bindError) errors.push(bindError)

  const pmError = validatePackageManager(options.packageManager)
  if (pmError) errors.push(pmError)

  const ports = activePorts(options)
  for (const name of ports) {
    const portError = validatePort(options.ports[name])
    if (portError) errors.push(`${name}: ${portError}`)
  }
  const unique = validateUniquePorts(options.ports, ports)
  if (unique) errors.push(unique)

  if (!options.directory.trim()) errors.push('Enter a target directory')

  if (errors.length > 0) throw new Error(errors.join('\n'))
}

export function publishedPorts(options: ProjectOptions): Array<{ name: PortName; port: number; url: string }> {
  return activePorts(options).map((name) => {
    const port = options.ports[name]
    return { name, port, url: `http://127.0.0.1:${port}` }
  })
}

import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { packageRoot, packageVersion, templatesRoot } from './paths.js'
import { downCommand, renderCompose } from './compose.js'
import { renderDeckCatalog } from './panel.js'
import { exampleValues, renderEnv } from './envfile.js'
import { assertOptions } from './options.js'
import { renderProjectReadme } from './project-readme.js'
import { renderHermesConfig } from './hermes-config.js'
import { createSecretValues, renderCheckScript, renderGenSecretsScript, renderSetupHermesScript, renderSetupNodScript } from './secrets.js'
import { renderSummary, upScript } from './summary.js'
import { renderCaddyfile } from './caddy.js'
import { n8nCredentials, renderN8nCredential } from './n8n-credentials.js'
import { usesVllm, vllmModelId } from './catalog.js'
import type { ProjectOptions } from './types.js'

export interface GenerateResult {
  files: string[]
  summary: string
}

export function generateProject(
  options: ProjectOptions,
  version: string = packageVersion(),
  rng?: () => string,
): GenerateResult {
  assertOptions(options)
  const directory = options.directory
  mkdirSync(directory, { recursive: true })

  const secrets = createSecretValues(options, rng)
  const files: string[] = []

  const write = (relative: string, contents: string, mode?: number) => {
    const path = join(directory, relative)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, contents)
    if (mode !== undefined) chmodSync(path, mode)
    files.push(relative)
  }

  write('docker-compose.yml', renderCompose(options, version))
  write('.env.example', renderEnv(options, exampleValues(options), version))
  write('.env', renderEnv(options, secrets, version), 0o600)
  write('.gitignore', gitignore())
  write('README.md', renderProjectReadme(options, version))
  write('package.json', `${JSON.stringify(projectPackage(options), null, 2)}\n`)
  write('Makefile', makefile(options))
  write('shask.json', `${JSON.stringify(publicConfig(options, version), null, 2)}\n`)
  write('scripts/gen-secrets.sh', renderGenSecretsScript(), 0o755)
  write('scripts/check-endpoints.sh', renderCheckScript(options), 0o755)
  write('LICENSE', cpLicense())

  if (options.harnesses.includes('hermes')) {
    write('hermes/config.yaml', renderHermesConfig(options))
    write('scripts/setup-hermes.sh', renderSetupHermesScript(), 0o755)
  }
  if (options.harnesses.includes('nod')) {
    write('scripts/setup-nod.sh', renderSetupNodScript(), 0o755)
    write('nod/README.md', nodReadme())
  }
  if (options.harnesses.includes('n8n')) {
    cpSync(join(templatesRoot(), 'n8n', 'shared'), join(directory, 'n8n', 'shared'), { recursive: true })
    files.push('n8n/shared/')
    for (const credential of n8nCredentials(options, secrets.REDIS_PASSWORD ?? '')) {
      write(`n8n/shared/credentials/${credential.id}.json`, renderN8nCredential(credential))
    }
    if (options.searxng) {
      cpSync(join(templatesRoot(), 'n8n', 'searxng-settings.yml'), join(directory, 'n8n', 'searxng-settings.yml'))
      files.push('n8n/searxng-settings.yml')
    }
    if (usesVllm(options)) {
      write('n8n/shared/workflows/srOnR8PAY3u4RSwb.json', renderVllmDemoWorkflow(options))
    } else if (options.ollama) {
      write('n8n/shared/workflows/srOnR8PAY3u4RSwb.json', renderOllamaDemoWorkflow(options))
    }
  }
  if (options.caddy) {
    write('caddy/Caddyfile', renderCaddyfile(options))
  }
  if (options.panel) {
    write('panel/services.json', renderDeckCatalog(options))
    cpSync(join(templatesRoot(), 'panel', 'server.mjs'), join(directory, 'panel', 'server.mjs'))
    cpSync(join(templatesRoot(), 'panel', 'deck.html'), join(directory, 'panel', 'deck.html'))
    files.push('panel/server.mjs', 'panel/deck.html')
  }

  return { files, summary: renderSummary(options) }
}

function cpLicense(): string {
  return readFileSync(join(packageRoot(), 'LICENSE'), 'utf8')
}

function gitignore(): string {
  return `.env
data/
node_modules/
.nod-src/
nod/docker-proxy.mjs
*.tgz
`
}

function projectPackage(options: ProjectOptions): Record<string, unknown> {
  const scripts: Record<string, string> = {
    up: upScript(options),
    down: downCommand(),
    logs: 'docker compose logs -f',
    ps: 'docker compose ps',
    config: 'docker compose config',
    secrets: 'sh ./scripts/gen-secrets.sh',
    check: 'sh ./scripts/check-endpoints.sh',
  }
  if (options.harnesses.includes('hermes')) {
    scripts['setup:hermes'] = 'sh ./scripts/setup-hermes.sh'
  }
  if (options.harnesses.includes('nod')) {
    scripts['setup:nod'] = 'sh ./scripts/setup-nod.sh'
    scripts['up:nod'] = 'docker compose --profile nod up -d'
  }
  if (options.panel) scripts.panel = 'node panel/server.mjs'
  return {
    name: options.name,
    private: true,
    type: 'module',
    scripts,
  }
}

function makefile(options: ProjectOptions): string {
  const up = upScript(options)
  const hermes = options.harnesses.includes('hermes')
    ? `
setup-hermes:
\tsh ./scripts/setup-hermes.sh
`
    : ''
  const nod = options.harnesses.includes('nod')
    ? `
setup-nod:
\tsh ./scripts/setup-nod.sh

up-nod:
\tdocker compose --profile nod up -d
`
    : ''
  const panel = options.panel
    ? `
panel:
\tnode panel/server.mjs
`
    : ''
  const extra = `${hermes ? ' setup-hermes' : ''}${nod ? ' setup-nod up-nod' : ''}${panel ? ' panel' : ''}`
  return `.PHONY: up down logs ps config secrets check${extra}

up:
\t${up}

down:
\t${downCommand()}

logs:
\tdocker compose logs -f

ps:
\tdocker compose ps

config:
\tdocker compose config

secrets:
\tsh ./scripts/gen-secrets.sh

check:
\tsh ./scripts/check-endpoints.sh
${hermes}${nod}${panel}`
}

function nodReadme(): string {
  return `# Nod runtime files

\`scripts/setup-nod.sh\` copies \`docker-proxy.mjs\` from the n8n-io/nod checkout into this directory. Compose mounts that file into the runtime container. It is gitignored because setup regenerates it from the cloned revision.
`
}

function renderOllamaDemoWorkflow(options: ProjectOptions): string {
  const workflow = JSON.parse(
    readFileSync(join(templatesRoot(), 'n8n', 'shared', 'workflows', 'srOnR8PAY3u4RSwb.json'), 'utf8'),
  ) as {
    nodes: Array<Record<string, unknown>>
  }
  const model = options.models[0] ?? 'llama3.2:3b'
  workflow.nodes = workflow.nodes.map((node) => {
    if (node.name !== 'Ollama Chat Model') return node
    const parameters = (node.parameters ?? {}) as Record<string, unknown>
    return { ...node, parameters: { ...parameters, model } }
  })
  return `${JSON.stringify(workflow, null, 2)}\n`
}

function renderVllmDemoWorkflow(options: ProjectOptions): string {
  const workflow = JSON.parse(
    readFileSync(join(templatesRoot(), 'n8n', 'shared', 'workflows', 'srOnR8PAY3u4RSwb.json'), 'utf8'),
  ) as {
    nodes: Array<Record<string, unknown>>
    connections: Record<string, unknown>
  }
  const model = vllmModelId(options.models[0] ?? 'Qwen/Qwen3-0.6B')
  workflow.nodes = workflow.nodes.map((node) => {
    if (node.name !== 'Ollama Chat Model') return node
    return {
      ...node,
      name: 'vLLM Chat Model',
      type: '@n8n/n8n-nodes-langchain.lmChatOpenAi',
      parameters: { model, options: {} },
      credentials: {
        openAiApi: {
          id: 'xHuYe0MDGOs9IpBW',
          name: 'Local vLLM',
        },
      },
    }
  })
  const connections = workflow.connections as Record<string, unknown>
  if (connections['Ollama Chat Model']) {
    connections['vLLM Chat Model'] = connections['Ollama Chat Model']
    delete connections['Ollama Chat Model']
  }
  return `${JSON.stringify(workflow, null, 2)}\n`
}

export function publicConfig(options: ProjectOptions, version: string): Record<string, unknown> {
  return {
    createdWith: `@mondesirm/create-shask@${version}`,
    name: options.name,
    harnesses: options.harnesses,
    ollama: options.ollama,
    serve: options.ollama ? options.serve : null,
    models: options.models,
    gpu: options.ollama ? options.gpu : null,
    providers: options.providers,
    rag: options.rag,
    embedding: options.embedding,
    webui: options.webui,
    panel: options.panel,
    caddy: options.caddy,
    queue: options.queue,
    searxng: options.searxng,
    bindAddress: options.bindAddress,
    ports: options.ports,
    namedVolumes: options.namedVolumes,
    packageManager: options.packageManager,
    setup: options.setup,
  }
}

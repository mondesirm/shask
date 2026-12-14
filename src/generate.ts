import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { packageRoot, packageVersion, templatesRoot } from './paths.js'
import { renderCompose } from './compose.js'
import { exampleValues, renderEnv } from './envfile.js'
import { assertOptions } from './options.js'
import { renderProjectReadme } from './project-readme.js'
import { renderHermesConfig } from './hermes-config.js'
import { createSecretValues, renderCheckScript, renderGenSecretsScript, renderSetupHermesScript, renderSetupNodScript } from './secrets.js'
import { renderSummary, upScript } from './summary.js'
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
    cpSync(join(templatesRoot(), 'n8n', 'searxng-settings.yml'), join(directory, 'n8n', 'searxng-settings.yml'))
    files.push('n8n/shared/', 'n8n/searxng-settings.yml')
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
    down: 'docker compose --profile n8n --profile hermes --profile qdrant --profile webui --profile cpu --profile gpu-nvidia --profile gpu-amd --profile nod down',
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
  const extra = `${hermes ? ' setup-hermes' : ''}${nod ? ' setup-nod up-nod' : ''}`
  return `.PHONY: up down logs ps config secrets check${extra}

up:
\t${up}

down:
\tdocker compose --profile n8n --profile hermes --profile qdrant --profile webui --profile cpu --profile gpu-nvidia --profile gpu-amd --profile nod down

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
${hermes}${nod}`
}

function nodReadme(): string {
  return `# Nod runtime files

\`scripts/setup-nod.sh\` copies \`docker-proxy.mjs\` from the n8n-io/nod checkout into this directory. Compose mounts that file into the runtime container. It is gitignored because setup regenerates it from the cloned revision.
`
}

export function publicConfig(options: ProjectOptions, version: string): Record<string, unknown> {
  return {
    createdWith: `create-shask@${version}`,
    name: options.name,
    harnesses: options.harnesses,
    ollama: options.ollama,
    models: options.models,
    gpu: options.ollama ? options.gpu : null,
    providers: options.providers,
    rag: options.rag,
    embedding: options.embedding,
    webui: options.webui,
    bindAddress: options.bindAddress,
    ports: options.ports,
    namedVolumes: options.namedVolumes,
    packageManager: options.packageManager,
    setup: options.setup,
  }
}

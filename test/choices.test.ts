import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { generateProject } from '../src/generate.js'
import { collectOptions } from '../src/prompts.js'
import type { PromptIO } from '../src/prompts.js'
import { emptyProbe, ready, silentIo, tempDir } from './helpers.js'

function envKeys(text: string): string[] {
  return text
    .split('\n')
    .map((entry) => /^([A-Z][A-Z0-9_]*)=/.exec(entry)?.[1])
    .filter((key): key is string => Boolean(key))
}

function scripted(answers: unknown[]): PromptIO & { remaining(): number } {
  const queue = [...answers]
  const take = () => {
    if (queue.length === 0) throw new Error('unexpected prompt')
    return queue.shift()
  }
  const base = silentIo()
  return {
    ...base,
    text: async () => take() as string,
    confirm: async () => take() as boolean,
    select: async () => take() as string,
    multiselect: async () => take() as string[],
    remaining: () => queue.length,
  }
}

describe('prompt choices are kept', () => {
  it('writes every interactive answer into .env, .env.example, compose, and hermes config', async () => {
    const cwd = tempDir()
    const io = scripted([
      'my-stack',
      'my-stack',
      ['n8n', 'nod', 'hermes'],
      false,
      false,
      true,
      'ollama',
      ['llama3.2:3b', 'mistral:7b'],
      'amd',
      true,
      ['openai', 'groq'],
      false,
      true,
      'qwen3-embedding:0.6b',
      true,
      false,
      false,
      '127.0.0.1',
      false,
      false,
      'pnpm',
      false,
      false,
      false,
    ])
    const options = await collectOptions({
      flags: { help: false, version: false, yes: false, force: false, ports: {} },
      io,
      cwd,
      isTTY: true,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(io.remaining()).toBe(0)
    const directory = options.directory
    generateProject(options, '0.2.0', () => 'd'.repeat(64))

    const env = readFileSync(join(directory, '.env'), 'utf8')
    const example = readFileSync(join(directory, '.env.example'), 'utf8')
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const hermes = readFileSync(join(directory, 'hermes', 'config.yaml'), 'utf8')

    expect(envKeys(env)).toEqual(envKeys(example))
    expect(env).toContain('COMPOSE_PROJECT_NAME=my-stack')
    expect(env).toContain('SHASK_HARNESSES=n8n,nod,hermes')
    expect(env).toContain('SHASK_PACKAGE_MANAGER=pnpm')
    expect(env).toContain('SHASK_NAMED_VOLUMES=false')
    expect(env).toContain('SHASK_GIT=false')
    expect(env).toContain('SHASK_INSTALL=false')
    expect(env).toContain('SHASK_START=false')
    expect(env).toContain('SHASK_SETUP=true')
    expect(env).toContain('BIND_ADDRESS=127.0.0.1')
    expect(env).toContain('SHASK_PROVIDERS=openai,groq')
    expect(env).toContain('COMPOSE_PROFILES=n8n,hermes,gpu-amd,qdrant,webui')
    expect(env).toContain('OLLAMA_ENABLED=true')
    expect(env).toContain('OLLAMA_GPU=amd')
    expect(env).toContain('OLLAMA_CHAT_MODELS="llama3.2:3b mistral:7b"')
    expect(env).toContain('EMBEDDING_MODEL=qwen3-embedding:0.6b')
    expect(env).toContain('QDRANT_ENABLED=true')
    expect(env).toContain('OPEN_WEBUI_ENABLED=true')
    expect(env).toContain('SHASK_PANEL=false')
    expect(env).toContain('PANEL_ENABLED=false')
    expect(env).toContain('SHASK_CADDY=false')
    expect(env).toContain('SHASK_QUEUE=false')
    expect(env).toContain('SHASK_SEARXNG=false')
    expect(env).not.toMatch(/^REDIS_PASSWORD=/m)
    expect(env).not.toMatch(/^CADDY_PORT=/m)
    expect(env).not.toMatch(/^PANEL_PORT=/m)
    expect(env).toContain('NOD_PROFILE=nod')
    expect(env).toContain('N8N_POSTGRES_VOLUME=./data/postgres')
    expect(env).toContain('OPENAI_API_KEY=')
    expect(env).not.toContain('sk-')
    expect(example).toContain('OPENAI_API_KEY=')
    expect(example).not.toContain('d'.repeat(64))
    expect(compose).toContain('profiles: ["n8n"]')
    expect(compose).toContain('profiles: ["hermes"]')
    expect(compose).toContain('profiles: ["gpu-amd"]')
    expect(compose).toContain('profiles: ["qdrant"]')
    expect(compose).toContain('profiles: ["webui"]')
    expect(compose).toContain('profiles: ["nod"]')
    expect(compose).toContain('${OLLAMA_VOLUME:-ollama-data}:/root/.ollama')
    expect(compose).toContain('nod-browser')
    expect(compose).toContain('workspace:')
    expect(compose).toContain('runtime:')
    expect(compose).toContain('NOD_AUTH_TOKEN:')
    expect(compose).toContain('./nod/docker-proxy.mjs:/app/docker-proxy.mjs:ro')
    expect(compose).toContain('nousresearch/hermes-agent:${HERMES_TAG:-v1.1.1}')
    expect(compose).toContain('ghcr.io/open-webui/open-webui:${OPEN_WEBUI_TAG:-v0.14.3}')
    expect(env).toContain('HERMES_TAG=v1.1.1')
    expect(env).toContain('OPEN_WEBUI_TAG=v0.14.3')
    expect(hermes).toContain('provider: "custom"')
    expect(hermes).toContain('default: "llama3.2:3b"')
    expect(hermes).toContain('http://ollama:11434/v1')
    expect(hermes).not.toContain('OPENAI_API_KEY')
    expect(hermes).toContain('cors_origins')
    expect(compose).not.toContain('profiles: ["panel"]')
  })

  it('records negative choices and a groq model when Ollama is off', async () => {
    const cwd = tempDir()
    const io = scripted([
      'bare',
      'bare',
      ['hermes'],
      false,
      true,
      ['groq'],
      false,
      false,
      false,
      false,
      '127.0.0.1',
      false,
      true,
      'npm',
      false,
      false,
      false,
    ])
    const options = await collectOptions({
      flags: { help: false, version: false, yes: false, force: false, ports: {} },
      io,
      cwd,
      isTTY: true,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(io.remaining()).toBe(0)
    generateProject(options, '0.2.0', () => 'e'.repeat(64))
    const env = readFileSync(join(options.directory, '.env'), 'utf8')
    const hermes = readFileSync(join(options.directory, 'hermes', 'config.yaml'), 'utf8')
    const compose = readFileSync(join(options.directory, 'docker-compose.yml'), 'utf8')
    expect(env).toContain('OLLAMA_ENABLED=false')
    expect(env).not.toMatch(/^OLLAMA_GPU=/m)
    expect(env).not.toMatch(/^EMBEDDING_MODEL=/m)
    expect(env).toContain('QDRANT_ENABLED=false')
    expect(env).toContain('OPEN_WEBUI_ENABLED=false')
    expect(env).toContain('SHASK_PROVIDERS=groq')
    expect(env).toContain('GROQ_API_KEY=')
    expect(hermes).toContain('https://api.groq.com/openai/v1')
    expect(hermes).toContain('GROQ_API_KEY')
    expect(hermes).toContain('llama-3.3-70b-versatile')
    expect(compose).not.toContain('ollama-cpu:')
    expect(compose).not.toContain('qdrant:')
    expect(env).toContain('SHASK_PANEL=false')
  })

  it('writes the deck when the panel prompt is accepted', async () => {
    const cwd = tempDir()
    const io = scripted([
      'deck-app',
      'deck-app',
      ['hermes'],
      false,
      false,
      true,
      true,
      false,
      '127.0.0.1',
      false,
      true,
      'npm',
      false,
      false,
      false,
    ])
    const options = await collectOptions({
      flags: { help: false, version: false, yes: false, force: false, ports: {} },
      io,
      cwd,
      isTTY: true,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(io.remaining()).toBe(0)
    expect(options.panel).toBe(true)
    generateProject(options, '0.3.0', () => 'a'.repeat(64))
    const directory = options.directory
    const env = readFileSync(join(directory, '.env'), 'utf8')
    const example = readFileSync(join(directory, '.env.example'), 'utf8')
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const catalog = JSON.parse(readFileSync(join(directory, 'panel', 'services.json'), 'utf8')) as {
      services: Array<{ id: string; compose: string[]; probe: { authEnv?: string } }>
    }
    const pkg = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
    }
    const readme = readFileSync(join(directory, 'README.md'), 'utf8')
    expect(envKeys(env)).toEqual(envKeys(example))
    expect(env).toContain('SHASK_PANEL=true')
    expect(env).toContain('PANEL_ENABLED=true')
    expect(env).toContain('PANEL_PORT=8787')
    expect(env).toContain('COMPOSE_PROFILES=hermes,qdrant,panel')
    expect(example).toContain('PANEL_PORT=8787')
    expect(compose).toContain('profiles: ["panel"]')
    expect(compose).toContain('panel/server.mjs')
    expect(compose).not.toContain('nod-outbound')
    expect(catalog.services.map((service) => service.id)).toEqual(['hermes', 'qdrant'])
    expect(JSON.stringify(catalog)).not.toContain('a'.repeat(64))
    expect(pkg.scripts.panel).toBe('node panel/server.mjs')
    expect(readme).toContain('## Deck')
    expect(readFileSync(join(directory, 'shask.json'), 'utf8')).toContain('"panel": true')
  })
})

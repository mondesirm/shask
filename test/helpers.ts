import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach } from 'vitest'

import type { FileProbe, PromptIO } from '../src/prompts.js'
import type { Prereqs } from '../src/prereqs.js'
import type { ProjectOptions } from '../src/types.js'

export const ready: Prereqs = {
  docker: true,
  compose: true,
  git: true,
  packageManagers: { npm: true, pnpm: true, yarn: false, bun: false },
}

export function emptyProbe(): FileProbe {
  return {
    exists: () => false,
    isFile: () => false,
    isNonEmpty: () => false,
  }
}

export function silentIo(): PromptIO {
  const unexpected = async () => {
    throw new Error('unexpected prompt')
  }
  return {
    intro() {},
    outro() {},
    note() {},
    cancel() {},
    log: { info() {}, warn() {}, success() {}, error() {} },
    text: unexpected,
    confirm: unexpected,
    select: unexpected,
    multiselect: unexpected,
    isCancel: () => false,
  }
}

export function sample(overrides: Partial<ProjectOptions> = {}): ProjectOptions {
  const harnesses = overrides.harnesses ?? ['n8n']
  return {
    name: 'demo',
    directory: join(tmpdir(), 'shask-demo'),
    force: false,
    harnesses,
    ollama: true,
    serve: 'ollama',
    models: ['llama3.2:3b'],
    gpu: 'cpu',
    providers: [],
    providerKeys: {},
    hfToken: '',
    rag: true,
    embedding: 'nomic-embed-text',
    webui: false,
    panel: false,
    caddy: false,
    queue: false,
    searxng: harnesses.includes('n8n'),
    bindAddress: '127.0.0.1',
    ports: {
      n8n: 5678,
      ollama: 11434,
      vllm: 8000,
      qdrant: 6333,
      hermes: 8642,
      nod: 4310,
      webui: 3000,
      panel: 8787,
      caddy: 8080,
      searxng: 8081,
    },
    namedVolumes: true,
    packageManager: 'npm',
    git: false,
    install: false,
    start: false,
    setup: true,
    ...overrides,
  }
}

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

export function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'shask-'))
  directories.push(directory)
  return directory
}

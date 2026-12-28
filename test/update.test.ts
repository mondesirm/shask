import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { VERSIONS } from '../src/catalog.js'
import { generateProject } from '../src/generate.js'
import { updateCli } from '../src/update-cli.js'
import { updateGeneratedProject } from '../src/update.js'
import { sample, tempDir } from './helpers.js'

function read(directory: string, relative: string): string {
  return readFileSync(join(directory, relative), 'utf8')
}

function write(directory: string, relative: string, contents: string): void {
  writeFileSync(join(directory, relative), contents)
}

function ageProject(directory: string): { secret: string; extra: string } {
  const env = read(directory, '.env')
  const secret = /^POSTGRES_PASSWORD=(.*)$/m.exec(env)?.[1] ?? ''
  const extra = 'LOCAL_NOTE=keep-this-edit'
  write(
    directory,
    '.env',
    env
      .replace(/^N8N_VERSION=.*$/m, 'N8N_VERSION=2.40.0')
      .replace(/^N8N_SANDBOX_VERSION=.*$/m, 'N8N_SANDBOX_VERSION=1.0.0')
      .replace(/^OLLAMA_VERSION=.*$/m, 'OLLAMA_VERSION=0.30.0')
      .replace(/^QDRANT_VERSION=.*$/m, 'QDRANT_VERSION=v1.10.0')
      .replace(/^SEARXNG_VERSION=.*$/m, 'SEARXNG_VERSION=2025.1.1-old')
      .replace(/^CADDY_VERSION=.*$/m, 'CADDY_VERSION=2.8.0-alpine')
      .replace(/^REDIS_VERSION=.*$/m, 'REDIS_VERSION=7.2.0-alpine')
      .replace(/^N8N_PATH=.*\n/m, '')
      .replace(/^N8N_PROXY_HOPS=.*\n/m, '')
      .replace(/^N8N_INSTANCE_AI_SANDBOX_API_URL=.*\n/m, '')
      .replace(/^EXECUTIONS_MODE=.*\n/m, '')
      .replace(/^QUEUE_BULL_REDIS_HOST=.*\n/m, '')
      .replace(/^CADDY_PORT=.*\n/m, '')
      .concat(`\n${extra}\n`),
  )
  write(
    directory,
    '.env.example',
    read(directory, '.env.example')
      .replace(/^N8N_VERSION=.*$/m, 'N8N_VERSION=2.40.0')
      .replace(/^N8N_SANDBOX_VERSION=.*$/m, 'N8N_SANDBOX_VERSION=1.0.0'),
  )
  write(
    directory,
    'docker-compose.yml',
    read(directory, 'docker-compose.yml')
      .replaceAll(`\${N8N_VERSION:-${VERSIONS.n8n}}`, '${N8N_VERSION:-2.40.0}')
      .replaceAll(`\${N8N_SANDBOX_VERSION:-${VERSIONS.n8nSandbox}}`, '${N8N_SANDBOX_VERSION:-1.0.0}')
      .replaceAll(`\${CADDY_VERSION:-${VERSIONS.caddy}}`, '${CADDY_VERSION:-2.8.0-alpine}')
      .replaceAll(`\${REDIS_VERSION:-${VERSIONS.redis}}`, '${REDIS_VERSION:-7.2.0-alpine}')
      .replaceAll(`\${OLLAMA_VERSION:-${VERSIONS.ollama}}`, '${OLLAMA_VERSION:-0.30.0}')
      .replaceAll(`\${QDRANT_VERSION:-${VERSIONS.qdrant}}`, '${QDRANT_VERSION:-v1.10.0}')
      .replaceAll(`\${SEARXNG_VERSION:-${VERSIONS.searxng}}`, '${SEARXNG_VERSION:-2025.1.1-old}')
      .replace('    N8N_PATH: ${N8N_PATH:-/}\n', '')
      .replace('    N8N_PROXY_HOPS: ${N8N_PROXY_HOPS:-0}\n', '')
      .replace('  redis:\n    image: redis:${REDIS_VERSION:-7.2.0-alpine}\n', '')
      .concat('\n  custom-logger:\n    image: alpine:3.20\n    profiles: ["n8n"]\n'),
  )
  write(directory, 'caddy/Caddyfile', 'http://:8080 {\n\trespond "old" 200\n}\n')
  return { secret, extra }
}

describe('updateGeneratedProject', () => {
  it('updates pins and missing config without rewriting secrets or local edits', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        name: 'aged-stack',
        harnesses: ['n8n'],
        caddy: true,
        queue: true,
        searxng: true,
        panel: true,
      }),
      '0.3.0',
      () => 'a'.repeat(64),
    )
    const { secret, extra } = ageProject(directory)

    const result = updateGeneratedProject(directory, '0.4.0')
    const env = read(directory, '.env')
    const compose = read(directory, 'docker-compose.yml')
    const example = read(directory, '.env.example')
    const caddy = read(directory, 'caddy/Caddyfile')

    expect(result.changes.length).toBeGreaterThan(0)
    expect(env).toContain(`N8N_VERSION=${VERSIONS.n8n}`)
    expect(env).toContain(`N8N_SANDBOX_VERSION=${VERSIONS.n8nSandbox}`)
    expect(env).toContain(`OLLAMA_VERSION=${VERSIONS.ollama}`)
    expect(env).toContain(`QDRANT_VERSION=${VERSIONS.qdrant}`)
    expect(env).toContain(`SEARXNG_VERSION=${VERSIONS.searxng}`)
    expect(env).toContain(`CADDY_VERSION=${VERSIONS.caddy}`)
    expect(env).toContain(`REDIS_VERSION=${VERSIONS.redis}`)
    expect(env).toContain('N8N_PATH=/n8n/')
    expect(env).toContain('N8N_PROXY_HOPS=1')
    expect(env).toContain('N8N_INSTANCE_AI_SANDBOX_API_URL=http://sandbox-api:8080')
    expect(env).toContain('EXECUTIONS_MODE=queue')
    expect(env).toContain('QUEUE_BULL_REDIS_HOST=redis')
    expect(env).toContain('CADDY_PORT=8080')
    expect(env).toContain(`POSTGRES_PASSWORD=${secret}`)
    expect(env).toContain(extra)
    expect(example).toContain(`N8N_VERSION=${VERSIONS.n8n}`)
    expect(compose).toContain(`\${N8N_VERSION:-${VERSIONS.n8n}}`)
    expect(compose).toContain(`\${N8N_SANDBOX_VERSION:-${VERSIONS.n8nSandbox}}`)
    expect(compose).toContain(`\${CADDY_VERSION:-${VERSIONS.caddy}}`)
    expect(compose).toContain(`\${REDIS_VERSION:-${VERSIONS.redis}}`)
    expect(compose).toContain('N8N_PATH:')
    expect(compose).toContain('sandbox-api:')
    expect(compose).toContain('redis:')
    expect(compose).toContain('n8n-worker:')
    expect(compose).toContain('caddy:')
    expect(compose).toContain('custom-logger:')
    expect(caddy).toContain('/n8n')
    expect(result.preservedSecrets).toContain('POSTGRES_PASSWORD')
    expect(result.changes.some((change) => change.detail.includes('N8N_VERSION'))).toBe(true)
  })

  it('does not add queue or Caddy config when those services are off', () => {
    const directory = tempDir()
    generateProject(sample({ directory, name: 'plain-stack', queue: false, caddy: false }), '0.4.0', () => 'b'.repeat(64))
    write(directory, '.env', read(directory, '.env').replace(/^N8N_VERSION=.*$/m, 'N8N_VERSION=2.40.0'))

    updateGeneratedProject(directory, '0.4.0')
    const env = read(directory, '.env')
    const compose = read(directory, 'docker-compose.yml')
    expect(env).toContain(`N8N_VERSION=${VERSIONS.n8n}`)
    expect(env).not.toContain('EXECUTIONS_MODE=queue')
    expect(env).not.toContain('CADDY_VERSION=')
    expect(compose).not.toContain('\n  redis:')
    expect(compose).not.toContain('\n  caddy:')
  })

  it('leaves a current generated project unchanged', () => {
    const directory = tempDir()
    generateProject(
      sample({ directory, name: 'current-stack', caddy: true, queue: true, panel: true }),
      '0.4.0',
      () => 'c'.repeat(64),
    )
    const beforeEnv = read(directory, '.env')
    const beforeCompose = read(directory, 'docker-compose.yml')
    const result = updateGeneratedProject(directory, '0.4.0')
    expect(result.changes).toEqual([])
    expect(read(directory, '.env')).toBe(beforeEnv)
    expect(read(directory, 'docker-compose.yml')).toBe(beforeCompose)
  })

  it('rejects a directory that is not a generated project', () => {
    const directory = tempDir()
    expect(() => updateGeneratedProject(directory)).toThrow(/not a generated Shask project/)
  })
})

describe('update-shask CLI', () => {
  it('prints help', () => {
    const chunks: string[] = []
    const log = console.log
    console.log = (message?: unknown) => {
      chunks.push(String(message ?? ''))
    }
    try {
      expect(updateCli(['--help'])).toBe(0)
    } finally {
      console.log = log
    }
    expect(chunks.join('\n')).toContain('Usage: update-shask [directory]')
  })
})

const docker = spawnSync('docker', ['info'], { encoding: 'utf8' })
const composeRun = docker.status === 0 ? describe : describe.skip

composeRun('updated project compose config', () => {
  it('accepts docker compose config after an update', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        name: 'updated-stack',
        caddy: true,
        queue: true,
        searxng: true,
        panel: true,
      }),
      '0.3.0',
      () => 'd'.repeat(64),
    )
    ageProject(directory)
    updateGeneratedProject(directory, '0.4.0')
    const result = spawnSync('docker', ['compose', 'config'], { cwd: directory, encoding: 'utf8' })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`n8nio/n8n:${VERSIONS.n8n}`)
    expect(result.stdout).toContain('sandbox-api:')
    expect(result.stdout).toContain('redis:')
    expect(result.stdout).toContain('caddy:')
  })
})

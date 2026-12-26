import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { parseArgs } from '../src/args.js'
import { generateProject } from '../src/generate.js'
import { collectOptions } from '../src/prompts.js'
import { renderNextSteps } from '../src/summary.js'
import { emptyProbe, ready, sample, silentIo, tempDir } from './helpers.js'

function credentialNames(directory: string): string[] {
  return readdirSync(join(directory, 'n8n', 'shared', 'credentials'))
    .filter((name) => name.endsWith('.json'))
    .map((name) => {
      const parsed = JSON.parse(readFileSync(join(directory, 'n8n', 'shared', 'credentials', name), 'utf8')) as {
        name: string
      }
      return parsed.name
    })
    .sort()
}

describe('caddy, queue, searxng, and credentials', () => {
  it('defaults Caddy and queue mode off, and SearXNG on with n8n', async () => {
    const options = await collectOptions({
      flags: parseArgs(['--yes', '--no-git', '--name', 'demo', '--dir', 'demo']),
      io: silentIo(),
      cwd: tempDir(),
      isTTY: false,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(options.caddy).toBe(false)
    expect(options.queue).toBe(false)
    expect(options.searxng).toBe(true)
  })

  it('starts SearXNG on a default n8n stack and keeps Caddy and Redis off', () => {
    const directory = tempDir()
    generateProject(sample({ directory }), '0.3.0', () => 'a'.repeat(64))
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const env = readFileSync(join(directory, '.env'), 'utf8')
    expect(compose).not.toContain('\n  caddy:')
    expect(compose).not.toContain('\n  redis:')
    expect(compose).not.toContain('\n  n8n-worker:')
    expect(compose).toContain('\n  searxng:')
    expect(env).toContain('SHASK_CADDY=false')
    expect(env).toContain('SHASK_QUEUE=false')
    expect(env).toContain('COMPOSE_PROFILES=n8n,cpu,qdrant,searxng')
    expect(env).not.toMatch(/^COMPOSE_PROFILES=.*queue/m)
    expect(compose).not.toContain('n8n-worker:')
    expect(env).toContain('SHASK_SEARXNG=true')
    expect(env).not.toMatch(/^REDIS_PASSWORD=/m)
    expect(credentialNames(directory)).toEqual(['Local Ollama', 'Local Qdrant', 'Local SearXNG'])
  })

  it('writes Caddy, queue Redis, SearXNG, and the matching credentials when those choices are on', () => {
    const directory = tempDir()
    const secret = 'b'.repeat(64)
    generateProject(
      sample({
        directory,
        caddy: true,
        queue: true,
        searxng: true,
        panel: true,
      }),
      '0.3.0',
      () => secret,
    )
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const env = readFileSync(join(directory, '.env'), 'utf8')
    const caddyfile = readFileSync(join(directory, 'caddy', 'Caddyfile'), 'utf8')
    expect(compose).toContain('profiles: ["caddy"]')
    expect(compose).toContain('profiles: ["searxng"]')
    expect(compose).toContain('\n  redis:')
    expect(compose).toContain('\n  n8n-worker:')
    expect(env).toContain('SHASK_CADDY=true')
    expect(env).toContain('CADDY_PORT=8080')
    expect(env).toContain('EXECUTIONS_MODE=queue')
    expect(env).toContain(`REDIS_PASSWORD=${secret}`)
    expect(env).toContain('SHASK_SEARXNG=true')
    expect(env).toContain('SEARXNG_PORT=8081')
    expect(caddyfile).toContain('handle_path /n8n*')
    expect(caddyfile).toContain('handle_path /qdrant*')
    expect(caddyfile).toContain('handle_path /searxng*')
    expect(caddyfile).toContain('handle_path /panel*')
    expect(env).toContain('N8N_PATH=/n8n/')
    expect(env).toContain('N8N_PROXY_HOPS=1')
    expect(env).toContain('N8N_EDITOR_BASE_URL=http://localhost:8080/n8n/')
    expect(env).toContain('SEARXNG_BASE_URL=http://localhost:8080/searxng/')
    expect(env).toContain('PANEL_BASE_PATH=/panel')
    const next = renderNextSteps(
      sample({
        directory,
        caddy: true,
        queue: true,
        searxng: true,
        panel: true,
      }),
      [],
    )
    expect(next).toContain('n8n via Caddy: http://127.0.0.1:8080/n8n/')
    expect(next).toContain('panel via Caddy: http://127.0.0.1:8080/panel')
    expect(credentialNames(directory)).toEqual(['Local Ollama', 'Local Qdrant', 'Local Redis', 'Local SearXNG'])
    const redis = JSON.parse(
      readFileSync(join(directory, 'n8n', 'shared', 'credentials', 'rdIsLocalCred001.json'), 'utf8'),
    ) as { name: string; type: string }
    expect(redis).toMatchObject({ name: 'Local Redis', type: 'redis' })
  })

  it('rejects queue mode and SearXNG without n8n', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([
          '--yes',
          '--harness',
          'hermes',
          '--queue',
          '--no-ollama',
          '--no-rag',
          '--name',
          'demo',
          '--dir',
          'demo',
        ]),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/queue mode requires n8n/)
    await expect(
      collectOptions({
        flags: parseArgs([
          '--yes',
          '--harness',
          'hermes',
          '--searxng',
          '--no-ollama',
          '--no-rag',
          '--name',
          'demo',
          '--dir',
          'demo',
        ]),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/SearXNG requires n8n/)
  })

  it('rotates QUEUE_BULL_REDIS_PASSWORD together with REDIS_PASSWORD', () => {
    const directory = tempDir()
    generateProject(sample({ directory, queue: true }), '0.4.0', () => 'a'.repeat(64))
    const before = readFileSync(join(directory, '.env'), 'utf8')
    const beforeRedis = /^REDIS_PASSWORD=(.*)$/m.exec(before)?.[1]
    const beforeQueue = /^QUEUE_BULL_REDIS_PASSWORD=(.*)$/m.exec(before)?.[1]
    expect(beforeRedis).toBeTruthy()
    expect(beforeQueue).toBe(beforeRedis)
    const rotated = spawnSync('sh', ['./scripts/gen-secrets.sh'], { cwd: directory, encoding: 'utf8' })
    expect(rotated.status, rotated.stderr).toBe(0)
    const after = readFileSync(join(directory, '.env'), 'utf8')
    const afterRedis = /^REDIS_PASSWORD=(.*)$/m.exec(after)?.[1]
    const afterQueue = /^QUEUE_BULL_REDIS_PASSWORD=(.*)$/m.exec(after)?.[1]
    expect(afterRedis).toBeTruthy()
    expect(afterRedis).not.toBe(beforeRedis)
    expect(afterQueue).toBe(afterRedis)
  })

  it('omits Local Ollama and Local Qdrant when those services are off', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        ollama: false,
        models: [],
        rag: false,
        embedding: null,
        searxng: true,
      }),
      '0.4.0',
      () => 'a'.repeat(64),
    )
    expect(credentialNames(directory)).toEqual(['Local SearXNG'])
    const readme = readFileSync(join(directory, 'README.md'), 'utf8')
    expect(readme).toContain('Imported credential names: Local SearXNG.')
    expect(readme).not.toContain('Local Ollama')
    expect(readme).not.toContain('Local Qdrant')
  })

  it('parses the new flags and SHASK_* defaults', () => {
    const flags = parseArgs(['--caddy', '--queue', '--searxng', '--port-caddy', '8088', '--port-searxng', '8089'])
    expect(flags.caddy).toBe(true)
    expect(flags.queue).toBe(true)
    expect(flags.searxng).toBe(true)
    expect(flags.ports.caddy).toBe('8088')
    expect(flags.ports.searxng).toBe('8089')
    const fromEnv = parseArgs([], {
      SHASK_CADDY: 'true',
      SHASK_QUEUE: '1',
      SHASK_SEARXNG: 'yes',
      SHASK_PORT_CADDY: '18080',
    })
    expect(fromEnv.caddy).toBe(true)
    expect(fromEnv.queue).toBe(true)
    expect(fromEnv.searxng).toBe(true)
    expect(fromEnv.ports.caddy).toBe('18080')
  })
})

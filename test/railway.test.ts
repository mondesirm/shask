import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const docker = spawnSync('docker', ['info'], { encoding: 'utf8' })
const composeParse = docker.status === 0 ? it : it.skip

function text(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

function withoutComments(source: string): string {
  return source
    .split('\n')
    .filter((line) => !line.trim().startsWith('#') && !line.trim().startsWith('//'))
    .join('\n')
}

const forbidden = [
  'docker.sock',
  'gpu-nvidia',
  'gpu-amd',
  '/dev/kfd',
  '/dev/dri',
  'privileged',
  'n8n-sandbox',
  './n8n/shared',
  '.:/stack',
]

describe('railway deploy config', () => {
  it('keeps the canvas compose file free of GPU, socket, and bind mounts', () => {
    const compose = text('../deploy/railway/docker-compose.yml')
    const body = withoutComments(compose)
    for (const needle of forbidden) expect(body).not.toContain(needle)
    expect(body).toContain('ollama/ollama:0.40.17')
    expect(body).toContain('postgres.railway.internal')
    expect(body).not.toMatch(/^\s+-\s+\.\/\S+:/m)
    for (const block of body.split(/^  [a-z0-9-]+:/m).slice(1)) {
      const volumeBlock = block.split(/^\s{4}volumes:\s*$/m)[1]?.split(/^\s{4}[a-z]/m)[0] ?? ''
      const mounts = volumeBlock.match(/^\s+-\s+\S+/gm) ?? []
      expect(mounts.length).toBeLessThanOrEqual(1)
    }
  })

  it('points IaC at the CPU image, managed postgres, and the deck Dockerfile', () => {
    const iac = withoutComments(text('../.railway/railway.ts'))
    for (const needle of forbidden) expect(iac).not.toContain(needle)
    expect(iac).toContain('postgres("postgres")')
    expect(iac).toContain('deploy/railway/ollama.Dockerfile')
    expect(iac).toContain('deploy/railway/panel.Dockerfile')
    expect(iac).toContain('ollama.railway.internal:11434')
    expect(iac).toContain('N8N_INSTANCE_AI_SANDBOX_ENABLED: "false"')
    expect(iac).toContain('volume("ollama-data", { sizeMB: 4096 })')
    expect(iac).not.toContain('super-secret-key')
    expect(iac).not.toContain('change-me')
  })

  it('probes sibling services over Railway private DNS', () => {
    const catalog = JSON.parse(text('../deploy/railway/services.json')) as {
      services: Array<{ probe: { url: string } }>
    }
    expect(catalog.services.map((service) => service.probe.url)).toEqual([
      'http://n8n.railway.internal:5678/healthz',
      'http://searxng.railway.internal:8080/',
      'http://ollama.railway.internal:11434/api/tags',
      'http://qdrant.railway.internal:6333/healthz',
      'http://open-webui.railway.internal:8080/health',
    ])
    expect(catalog.services.map((service) => service.id)).toContain('searxng')
  })

  composeParse('is a compose file the CLI can parse', () => {
    const result = spawnSync(
      'docker',
      ['compose', '-f', 'deploy/railway/docker-compose.yml', 'config', '--quiet'],
      { cwd: root, encoding: 'utf8' },
    )
    expect(result.status, result.stderr).toBe(0)
  })

  it('links the readme at this version', () => {
    const readme = text('../README.md')
    expect(readme).toContain('Version 0.4.0')
    expect(readme).toContain('docs/railway.md')
    expect(readme).toContain('.railway/railway.ts')
    expect(readme).toContain('deploy/railway/docker-compose.yml')
  })

  it('documents a generic Railway path and no account-specific project', () => {
    const docs = text('../docs/railway.md')
    const readme = text('../README.md')
    for (const source of [docs, readme]) {
      expect(source).not.toContain('railway.com/project/')
      expect(source).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    }
    expect(docs).not.toContain('ssh agent@railway.new')
    expect(docs).not.toContain('ssh-keygen')
    expect(docs).toContain('ssh railway.new')
    expect(docs).toContain('https://github.com/mondesirm/shask.git')
    expect(docs).toContain('Published npm 0.3.0 does not accept --caddy')
    expect(docs).toContain('--caddy --port-caddy 8080')
    expect(docs).toContain('Caddy is the entry point on port 8080')
    expect(docs).toContain('Keep every chosen harness reachable through that proxy, along with Open WebUI and the deck.')
    expect(docs).toContain('railway init --name shask')
    expect(docs).toContain('railway link')
    expect(docs).toContain('railway config apply')
    expect(docs).toContain('railway domain --service n8n --port 5678')
  })
})

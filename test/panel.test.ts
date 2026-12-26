import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { deckServices } from '../src/panel.js'
import { createPanelServer, parseEnv } from '../templates/panel/server.mjs'
import { sample } from './helpers.js'

describe('deck catalog', () => {
  it('lists only the selected services and skips one-shot n8n containers', () => {
    const services = deckServices(
      sample({
        harnesses: ['n8n', 'nod', 'hermes'],
        ollama: true,
        gpu: 'nvidia',
        rag: true,
        webui: true,
        panel: true,
        caddy: true,
        bindAddress: '0.0.0.0',
      }),
    )
    expect(services.map((service) => service.id)).toEqual(['n8n', 'nod', 'hermes', 'ollama', 'qdrant', 'webui', 'caddy'])
    const n8n = services.find((service) => service.id === 'n8n')
    expect(n8n?.compose).toEqual(['postgres', 'sandbox-api', 'sandbox-runner-1', 'searxng', 'n8n', 'runners'])
    expect(n8n?.compose).not.toContain('sandbox-certs')
    expect(n8n?.compose).not.toContain('n8n-import')
    expect(services.find((service) => service.id === 'ollama')?.compose).toEqual(['ollama-gpu'])
    expect(services.find((service) => service.id === 'nod')?.probe.authEnv).toBe('NOD_AUTH_TOKEN')
    expect(services.find((service) => service.id === 'qdrant')?.publicUrl).toBe('http://127.0.0.1:6333')
  })

  it('parses env values without treating comments as keys', () => {
    expect(parseEnv('# note\nPANEL_PORT=8787\nAPI_SERVER_KEY="abc"\n')).toEqual({
      PANEL_PORT: '8787',
      API_SERVER_KEY: 'abc',
    })
  })
})

describe('deck server', () => {
  it('serves the page, reports health, and start-stops through the docker socket', async () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-deck-'))
    const socketPath = join(root, 'docker.sock')
    const calls: string[] = []
    let containers = [
      {
        Id: 'qdrant123',
        State: 'running',
        Labels: {
          'com.docker.compose.project': 'demo',
          'com.docker.compose.service': 'qdrant',
          'com.docker.compose.oneoff': 'False',
        },
      },
      {
        Id: 'other999',
        State: 'running',
        Labels: {
          'com.docker.compose.project': 'someone-else',
          'com.docker.compose.service': 'qdrant',
          'com.docker.compose.oneoff': 'False',
        },
      },
    ]

    const docker = createServer((req, res) => {
      const url = req.url ?? ''
      calls.push(`${req.method} ${url}`)
      if (url.startsWith('/v1.44/containers/json') || url.startsWith('/v1.43/containers/json')) {
        const filters = new URL(url, 'http://docker').searchParams.get('filters') ?? ''
        const project = filters.includes('project=demo')
        res.end(JSON.stringify(project ? containers.filter((item) => item.Labels['com.docker.compose.project'] === 'demo') : []))
        return
      }
      if (url === '/v1.44/containers/qdrant123/json' || url === '/v1.43/containers/qdrant123/json') {
        const row = containers.find((item) => item.Id === 'qdrant123')
        res.end(
          JSON.stringify({
            State: { Status: row?.State ?? 'exited', Health: { Status: row?.State === 'running' ? 'healthy' : 'unhealthy' } },
          }),
        )
        return
      }
      if (req.method === 'POST' && (url.startsWith('/v1.44/containers/qdrant123/stop') || url.startsWith('/v1.43/containers/qdrant123/stop'))) {
        containers = containers.map((item) => (item.Id === 'qdrant123' ? { ...item, State: 'exited' } : item))
        res.statusCode = 204
        res.end()
        return
      }
      if (req.method === 'POST' && (url.startsWith('/v1.44/containers/qdrant123/start') || url.startsWith('/v1.43/containers/qdrant123/start'))) {
        containers = containers.map((item) => (item.Id === 'qdrant123' ? { ...item, State: 'running' } : item))
        res.statusCode = 204
        res.end()
        return
      }
      if (req.method === 'POST' && (url.startsWith('/v1.44/containers/qdrant123/restart') || url.startsWith('/v1.43/containers/qdrant123/restart'))) {
        containers = containers.map((item) => (item.Id === 'qdrant123' ? { ...item, State: 'running' } : item))
        res.statusCode = 204
        res.end()
        return
      }
      res.statusCode = 500
      res.end(JSON.stringify({ message: 'unexpected' }))
    })

    const health = createServer((_req, res) => {
      res.statusCode = containers.find((item) => item.Id === 'qdrant123')?.State === 'running' ? 200 : 503
      res.end('ok')
    })

    await new Promise<void>((resolve) => docker.listen(socketPath, resolve))
    await new Promise<void>((resolve) => health.listen(0, '127.0.0.1', resolve))
    const healthPort = (health.address() as { port: number }).port

    writeFileSync(join(root, '.env'), 'COMPOSE_PROJECT_NAME=demo\nBIND_ADDRESS=127.0.0.1\n')
    mkdirSync(join(root, 'panel'))
    writeFileSync(
      join(root, 'panel', 'services.json'),
      JSON.stringify({
        project: 'demo',
        services: [
          {
            id: 'qdrant',
            label: 'Qdrant',
            role: 'Vectors',
            compose: ['qdrant'],
            probe: { url: `http://127.0.0.1:${healthPort}/healthz` },
            publicUrl: 'http://127.0.0.1:6333',
          },
        ],
      }),
    )

    const panel = createPanelServer({ root, dockerSocket: socketPath })
    await new Promise<void>((resolve) => panel.listen(0, '127.0.0.1', resolve))
    const port = (panel.address() as { port: number }).port
    const base = `http://127.0.0.1:${port}`

    try {
      const page = await fetch(base)
      const html = await page.text()
      expect(page.status).toBe(200)
      expect(html).toContain('Shask deck')
      expect(html).toContain('>Start</button>')
      expect(html).toContain('>Stop</button>')
      expect(html).toContain('>Restart</button>')
      expect(html).toContain('prefers-reduced-motion')

      const up = (await (await fetch(`${base}/api/state`)).json()) as {
        docker: string
        services: Array<{ id: string; probe: string; containers: Array<{ state: string; health: string | null }> }>
      }
      expect(up.docker).toBe('ok')
      expect(up.services[0]?.probe).toBe('up')
      expect(up.services[0]?.containers).toEqual([{ service: 'qdrant', state: 'running', health: 'healthy' }])

      const denied = await fetch(`${base}/api/services/qdrant/stop`, { method: 'POST' })
      expect(denied.status).toBe(403)

      const stopped = await fetch(`${base}/api/services/qdrant/stop`, {
        method: 'POST',
        headers: { 'x-shask-deck': '1' },
      })
      expect(stopped.status).toBe(200)
      const afterStop = (await (await fetch(`${base}/api/state`)).json()) as {
        services: Array<{ probe: string; containers: Array<{ state: string }> }>
      }
      expect(afterStop.services[0]?.containers[0]?.state).toBe('exited')
      expect(afterStop.services[0]?.probe).toBe('down')

      const started = await fetch(`${base}/api/services/qdrant/start`, {
        method: 'POST',
        headers: { 'x-shask-deck': '1' },
      })
      expect(started.status).toBe(200)
      const restarted = await fetch(`${base}/api/services/qdrant/restart`, {
        method: 'POST',
        headers: { 'x-shask-deck': '1' },
      })
      expect(restarted.status).toBe(200)
      expect(calls.some((call) => call.includes('/containers/qdrant123/start'))).toBe(true)
      expect(calls.some((call) => call.includes('/containers/qdrant123/restart'))).toBe(true)

      const missing = await fetch(`${base}/api/services/hermes/restart`, {
        method: 'POST',
        headers: { 'x-shask-deck': '1' },
      })
      expect(missing.status).toBe(404)
    } finally {
      panel.close()
      health.close()
      docker.close()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

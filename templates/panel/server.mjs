import { createServer } from 'node:http'
import http from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(join(here, 'deck.html'))
let apiVersion = 'v1.44'

function versioned(path) {
  return `/${apiVersion}${path}`
}

function negotiate(res) {
  if (res.status < 400) return false
  const message = dockerMessage(res.body)
  const min = /Minimum supported API version is ([0-9.]+)/.exec(message)
  if (min) {
    apiVersion = `v${min[1]}`
    return true
  }
  const max = /Maximum supported API version is ([0-9.]+)/.exec(message)
  if (max) {
    apiVersion = `v${max[1]}`
    return true
  }
  return false
}

export function parseEnv(text) {
  const values = {}
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let value = trimmed.slice(eq + 1)
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1)
    }
    values[key] = value
  }
  return values
}

function loadProjectEnv(root) {
  let parsed = {}
  try {
    parsed = parseEnv(readFileSync(join(root, '.env'), 'utf8'))
  } catch {
    parsed = {}
  }
  return { ...parsed, ...process.env }
}

function loadCatalog(root) {
  const data = JSON.parse(readFileSync(join(root, 'panel', 'services.json'), 'utf8'))
  if (!data || !Array.isArray(data.services)) {
    throw new Error('panel/services.json has no services')
  }
  return data
}

function dockerMessage(body) {
  try {
    const parsed = JSON.parse(body)
    return typeof parsed.message === 'string' ? parsed.message : ''
  } catch {
    return body.trim().slice(0, 240)
  }
}

export async function dockerRequest(socketPath, method, path, timeoutMs = 20000) {
  const first = await dockerRequestOnce(socketPath, method, versioned(path), timeoutMs)
  if (!negotiate(first)) return first
  return dockerRequestOnce(socketPath, method, versioned(path), timeoutMs)
}

function dockerRequestOnce(socketPath, method, path, timeoutMs) {
  return new Promise((resolvePromise, reject) => {
    const req = http.request({ socketPath, method, path, timeout: timeoutMs }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        resolvePromise({
          status: res.statusCode ?? 0,
          body: Buffer.concat(chunks).toString('utf8'),
        })
      })
    })
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy(new Error('Docker socket timed out'))
    })
    req.end()
  })
}

export async function listProjectContainers(socketPath, project) {
  const filters = encodeURIComponent(
    JSON.stringify({ label: [`com.docker.compose.project=${project}`] }),
  )
  const res = await dockerRequest(socketPath, 'GET', `/containers/json?all=1&filters=${filters}`)
  if (res.status < 200 || res.status >= 300) {
    throw new Error(dockerMessage(res.body) || `Docker list failed (${res.status})`)
  }
  const rows = JSON.parse(res.body)
  if (!Array.isArray(rows)) throw new Error('Docker list was not an array')
  return rows
    .filter((row) => row?.Labels?.['com.docker.compose.oneoff'] !== 'True')
    .map((row) => ({
      id: String(row.Id ?? ''),
      service: String(row.Labels?.['com.docker.compose.service'] ?? ''),
      state: String(row.State ?? 'unknown'),
    }))
    .filter((row) => row.id && row.service)
}

export async function inspectContainer(socketPath, id) {
  const res = await dockerRequest(socketPath, 'GET', `/containers/${id}/json`)
  if (res.status < 200 || res.status >= 300) return { state: 'unknown', health: null }
  const body = JSON.parse(res.body)
  return {
    state: String(body?.State?.Status ?? 'unknown'),
    health: body?.State?.Health?.Status ? String(body.State.Health.Status) : null,
  }
}

async function probeService(service, env, fetchImpl) {
  const url = service?.probe?.url
  if (!url) return 'unknown'
  const headers = {}
  const authEnv = service.probe.authEnv
  if (authEnv && env[authEnv]) headers.authorization = `Bearer ${env[authEnv]}`
  try {
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(2000) })
    return response.ok ? 'up' : 'down'
  } catch {
    return 'down'
  }
}

async function readContainers(socketPath, project) {
  const listed = await listProjectContainers(socketPath, project)
  return Promise.all(
    listed.map(async (item) => {
      const details = await inspectContainer(socketPath, item.id)
      return {
        id: item.id,
        service: item.service,
        state: details.state || item.state,
        health: details.health,
      }
    }),
  )
}

async function buildState(root, socketPath, fetchImpl) {
  const catalog = loadCatalog(root)
  const env = loadProjectEnv(root)
  const project = env.COMPOSE_PROJECT_NAME || catalog.project || 'shask'
  let docker = 'ok'
  let dockerError = ''
  let containers = []
  if (!existsSync(socketPath)) {
    docker = 'unavailable'
    dockerError = 'Docker socket is not available'
  } else {
    try {
      containers = await readContainers(socketPath, project)
    } catch (error) {
      docker = 'error'
      dockerError = error instanceof Error ? error.message : String(error)
    }
  }
  const services = await Promise.all(
    catalog.services.map(async (service) => {
      const names = new Set(service.compose ?? [])
      const mine = containers.filter((item) => names.has(item.service))
      return {
        id: service.id,
        label: service.label,
        role: service.role,
        publicUrl: service.publicUrl,
        probe: await probeService(service, env, fetchImpl),
        containers: mine.map(({ service: name, state, health }) => ({ service: name, state, health })),
      }
    }),
  )
  return { project, docker, dockerError, services }
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(payload)
}

async function runAction(root, socketPath, id, action) {
  const catalog = loadCatalog(root)
  const service = catalog.services.find((item) => item.id === id)
  if (!service) return { status: 404, body: { error: `Unknown service ${id}` } }
  if (!existsSync(socketPath)) {
    return { status: 503, body: { error: 'Docker socket is not available' } }
  }
  const env = loadProjectEnv(root)
  const project = env.COMPOSE_PROJECT_NAME || catalog.project || 'shask'
  const containers = await readContainers(socketPath, project)
  const names = service.compose ?? []
  const known = containers.filter((item) => names.includes(item.service))
  if (known.length === 0) {
    return {
      status: 409,
      body: { error: `${service.label} has no container yet. Start the stack, then try again.` },
    }
  }
  const ordered = action === 'stop' ? [...names].reverse() : [...names]
  const results = []
  for (const name of ordered) {
    const matches = containers.filter((item) => item.service === name)
    if (matches.length === 0) {
      results.push({ service: name, ok: false, error: 'no container' })
      continue
    }
    for (const match of matches) {
      const query = action === 'start' ? '' : '?t=10'
      const res = await dockerRequest(socketPath, 'POST', `/containers/${match.id}/${action}${query}`)
      const ok = res.status === 204 || res.status === 304
      results.push({
        service: name,
        ok,
        status: res.status,
        error: ok ? undefined : dockerMessage(res.body) || `Docker returned ${res.status}`,
      })
    }
  }
  const failed = results.filter((item) => !item.ok)
  return {
    status: failed.length === results.length ? 502 : 200,
    body: { ok: failed.length === 0, action, results },
  }
}

export function createPanelServer(options) {
  const root = options.root
  const socketPath = options.dockerSocket ?? process.env.DOCKER_SOCKET ?? '/var/run/docker.sock'
  const fetchImpl = options.fetchImpl ?? globalThis.fetch

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://deck.local')
      const base = (process.env.PANEL_BASE_PATH ?? '/').replace(/\/$/, '') || ''
      if (base && (url.pathname === base || url.pathname.startsWith(`${base}/`))) {
        url.pathname = url.pathname.slice(base.length) || '/'
      }
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/deck.html')) {
        send(res, 200, html, 'text/html; charset=utf-8')
        return
      }
      if (req.method === 'GET' && url.pathname === '/api/state') {
        send(res, 200, await buildState(root, socketPath, fetchImpl))
        return
      }
      const action = /^\/api\/services\/([a-z0-9-]+)\/(start|stop|restart)$/.exec(url.pathname)
      if (req.method === 'POST' && action) {
        if (req.headers['x-shask-deck'] !== '1') {
          send(res, 403, { error: 'Missing deck header' })
          return
        }
        const result = await runAction(root, socketPath, action[1], action[2])
        send(res, result.status, result.body)
        return
      }
      send(res, 404, { error: 'Not found' })
    } catch (error) {
      send(res, 500, { error: error instanceof Error ? error.message : 'Deck failed' })
    }
  })
}

export function listenPanel(options = {}) {
  const root = options.root ?? process.env.STACK_ROOT ?? join(here, '..')
  const env = loadProjectEnv(root)
  const host = options.host ?? process.env.PANEL_HOST ?? env.BIND_ADDRESS ?? '127.0.0.1'
  const port = Number(
    options.port ?? process.env.PANEL_LISTEN_PORT ?? process.env.PANEL_PORT ?? env.PANEL_PORT ?? 8787,
  )
  const server = createPanelServer({ ...options, root })
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      const address = server.address()
      const actual = typeof address === 'object' && address ? address.port : port
      console.log(`Shask deck listening on http://${host}:${actual}`)
      resolvePromise({ server, host, port: actual })
    })
  })
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (invoked) {
  listenPanel().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}

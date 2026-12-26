import type { ProjectOptions } from './types.js'

interface Route {
  path: string
  upstream: string
  /** When true, Caddy keeps the path prefix so the app can serve under it. */
  keepPrefix?: boolean
}

function routes(options: ProjectOptions): Route[] {
  const list: Route[] = []
  if (options.harnesses.includes('n8n')) list.push({ path: 'n8n', upstream: 'n8n:5678' })
  if (options.ollama && options.serve === 'vllm') list.push({ path: 'vllm', upstream: 'vllm:8000' })
  else if (options.ollama) list.push({ path: 'ollama', upstream: 'ollama:11434' })
  if (options.rag) list.push({ path: 'qdrant', upstream: 'qdrant:6333' })
  if (options.searxng) list.push({ path: 'searxng', upstream: 'searxng:8080' })
  if (options.harnesses.includes('hermes')) {
    list.push({ path: 'hermes', upstream: `hermes:${options.ports.hermes}` })
  }
  if (options.harnesses.includes('nod')) list.push({ path: 'nod', upstream: `nod:${options.ports.nod}` })
  if (options.webui) list.push({ path: 'webui', upstream: 'open-webui:8080' })
  if (options.panel) list.push({ path: 'panel', upstream: 'panel:8787' })
  return list
}

export function caddyPublicUrl(options: ProjectOptions, path: string): string {
  return `http://127.0.0.1:${options.ports.caddy}/${path}`
}

/** HTTP Caddyfile. Each selected service is on its own path. Prefixes are stripped before proxying. n8n serves under N8N_PATH. */
export function renderCaddyfile(options: ProjectOptions): string {
  const lines = [
    '{',
    '\tauto_https off',
    '\tadmin off',
    '}',
    '',
    'http://:8080 {',
    '\thandle / {',
    '\t\trespond "Shask" 200',
    '\t}',
  ]
  for (const route of routes(options)) {
    if (route.path === 'panel' || route.path === 'webui' || route.path === 'searxng') {
      lines.push(`\tredir /${route.path} /${route.path}/ 308`)
    }
    if (route.keepPrefix) {
      lines.push(`\thandle /${route.path}* {`)
      lines.push(`\t\treverse_proxy ${route.upstream}`)
      lines.push('\t}')
    } else {
      lines.push(`\thandle_path /${route.path}* {`)
      lines.push(`\t\treverse_proxy ${route.upstream}`)
      lines.push('\t}')
    }
  }
  lines.push('\thandle {')
  lines.push('\t\trespond "Not found" 404')
  lines.push('\t}')
  lines.push('}')
  lines.push('')
  return lines.join('\n')
}

export function caddyRoutes(options: ProjectOptions): Array<{ name: string; url: string }> {
  return routes(options).map((route) => ({
    name: route.path,
    url: caddyPublicUrl(options, route.path),
  }))
}

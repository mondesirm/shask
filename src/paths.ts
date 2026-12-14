import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function packageRoot(): string {
  return fileURLToPath(new URL('..', import.meta.url))
}

export function packageVersion(): string {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
  return pkg.version
}

export function templatesRoot(): string {
  return fileURLToPath(new URL('../templates/', import.meta.url))
}

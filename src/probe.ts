import { existsSync, readdirSync, statSync } from 'node:fs'

import type { FileProbe } from './prompts.js'

export function defaultFileProbe(): FileProbe {
  return {
    exists: existsSync,
    isFile(path: string): boolean {
      return existsSync(path) && statSync(path).isFile()
    },
    isNonEmpty(path: string): boolean {
      if (!existsSync(path)) return false
      if (!statSync(path).isDirectory()) return true
      return readdirSync(path).some((entry) => entry !== '.git')
    },
  }
}

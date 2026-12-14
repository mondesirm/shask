import { spawnSync } from 'node:child_process'

import type { PackageManager } from './catalog.js'
import { PACKAGE_MANAGERS } from './catalog.js'

export interface Prereqs {
  docker: boolean
  compose: boolean
  git: boolean
  packageManagers: Record<PackageManager, boolean>
}

function canRun(command: string, args: string[]): boolean {
  const result = spawnSync(command, args, { encoding: 'utf8', stdio: 'ignore' })
  return result.status === 0
}

export function detectPrereqs(): Prereqs {
  const packageManagers: Record<PackageManager, boolean> = {
    npm: false,
    pnpm: false,
    yarn: false,
    bun: false,
  }
  for (const manager of PACKAGE_MANAGERS) {
    packageManagers[manager] = canRun(manager, ['--version'])
  }
  return {
    docker: canRun('docker', ['--version']),
    compose: canRun('docker', ['compose', 'version']),
    git: canRun('git', ['--version']),
    packageManagers,
  }
}

export function detectPackageManager(env: NodeJS.ProcessEnv = process.env): PackageManager {
  const agent = env.npm_config_user_agent ?? ''
  if (agent.startsWith('pnpm')) return 'pnpm'
  if (agent.startsWith('yarn')) return 'yarn'
  if (agent.startsWith('bun')) return 'bun'
  return 'npm'
}

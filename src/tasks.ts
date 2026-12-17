import { spawnSync } from 'node:child_process'

import type { PackageManager } from './catalog.js'
import { installArgv, upScript } from './summary.js'
import type { ProjectOptions } from './types.js'

export function runCommand(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited ${result.status ?? 'unknown'}`)
  }
}

export function initializeGit(directory: string, env: NodeJS.ProcessEnv = process.env): string {
  runCommand('git', ['init', '-b', 'main'], directory, env)
  if (!gitIdentityReady(directory, env)) {
    return 'Initialized a git repository. No commit was created because git has no user.name and user.email.'
  }
  runCommand('git', ['add', '-A'], directory, env)
  runCommand('git', ['commit', '-m', 'Initial commit from @mondesirm/create-shask'], directory, env)
  return 'Initialized a git repository and created the initial commit. .env is gitignored.'
}

function gitIdentityReady(directory: string, env: NodeJS.ProcessEnv): boolean {
  if (env.GIT_AUTHOR_EMAIL && env.GIT_AUTHOR_NAME && env.GIT_COMMITTER_EMAIL && env.GIT_COMMITTER_NAME) {
    return true
  }
  const email = spawnSync('git', ['config', 'user.email'], { cwd: directory, env, encoding: 'utf8' })
  const name = spawnSync('git', ['config', 'user.name'], { cwd: directory, env, encoding: 'utf8' })
  return email.status === 0 && email.stdout.trim() !== '' && name.status === 0 && name.stdout.trim() !== ''
}

export function installDependencies(
  directory: string,
  pm: PackageManager,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const [command, ...args] = installArgv(pm)
  if (!command) throw new Error(`Unsupported package manager: ${pm}`)
  runCommand(command, args, directory, env)
}

export function startStack(directory: string, options: ProjectOptions, env: NodeJS.ProcessEnv = process.env): void {
  const argv = upScript(options).split(' ')
  const [command, ...args] = argv
  if (!command) throw new Error('Missing compose command')
  runCommand(command, args, directory, env)
}

export function setupHermes(directory: string, env: NodeJS.ProcessEnv = process.env): void {
  runCommand('sh', ['./scripts/setup-hermes.sh'], directory, env)
}

export function setupNod(directory: string, env: NodeJS.ProcessEnv = process.env): void {
  runCommand('sh', ['./scripts/setup-nod.sh'], directory, env)
}

export function startNod(directory: string, env: NodeJS.ProcessEnv = process.env): void {
  runCommand('docker', ['compose', '--profile', 'nod', 'up', '-d'], directory, env)
}

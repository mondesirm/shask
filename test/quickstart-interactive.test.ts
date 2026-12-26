import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseArgs } from '../src/args.js'

const scriptPath = fileURLToPath(new URL('../scripts/quickstart-interactive.sh', import.meta.url))
const presetPath = fileURLToPath(new URL('../scripts/quickstart.sh', import.meta.url))
const script = readFileSync(scriptPath, 'utf8')

const choiceFlags = [
  'positional',
  'name',
  'dir',
  'harness',
  'ollama',
  'serve',
  'models',
  'gpu',
  'providers',
  'rag',
  'embedding',
  'webui',
  'panel',
  'caddy',
  'queue',
  'searxng',
  'bind',
  'namedVolumes',
  'packageManager',
  'git',
  'install',
  'start',
  'setup',
] as const

describe('quickstart-interactive', () => {
  it('is executable bash and launches @mondesirm/create-shask with no preset flags', () => {
    expect(statSync(scriptPath).mode & 0o111).not.toBe(0)
    const syntax = spawnSync('/bin/bash', ['-n', scriptPath], { encoding: 'utf8' })
    expect(syntax.status, syntax.stderr).toBe(0)
    expect(script).toMatch(/^set -euo pipefail$/m)
    expect(script).toContain('git clone --depth 1 https://github.com/mondesirm/shask.git')
    expect(script).toContain('npm install')
    expect(script).toContain('npm run build')
    expect(script).toContain('node bin/create-shask.js "$@"')
    expect(script).not.toContain('SHASK_DIR')
    expect(script).not.toContain('--yes')
    expect(script).not.toContain('--harness')

    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
    expect(readme).toContain(
      'curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart.sh | bash',
    )
    expect(readme).toContain(
      'curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart-interactive.sh | bash',
    )
    expect(readme).toContain(
      'curl -fsSL https://raw.githubusercontent.com/mondesirm/shask/main/scripts/quickstart-interactive.sh | bash -s -- my-project --harness n8n',
    )
    expect(changelog).toContain('scripts/quickstart-interactive.sh')
    expect(changelog).toContain('bash -s --')
  })

  it('fails with the same messages as quickstart.sh', () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-quickstart-interactive-'))
    try {
      const missingNode = compare(root, {})
      expect(missingNode.status).not.toBe(0)
      expect(missingNode.stderr).toContain('node is not on PATH')
      expect(missingNode.stderr).toContain('Node.js 20')

      const bin = join(root, 'old-node')
      writeStub(
        mkdir(bin),
        'node',
        '#!/bin/sh\nif [ "$1" = "-v" ]; then echo v18.19.0; exit 0; fi\necho "node should not scaffold" >&2\nexit 1\n',
      )
      writeStub(bin, 'npm', '#!/bin/sh\nexit 0\n')
      writeStub(bin, 'git', '#!/bin/sh\necho "git should not run" >&2\nexit 1\n')
      writeStub(bin, 'docker', '#!/bin/sh\necho "docker should not run" >&2\nexit 1\n')
      const oldNode = compare(root, { PATH: bin })
      expect(oldNode.status).not.toBe(0)
      expect(oldNode.stderr).toContain('Node.js 20 or newer is required (found v18.19.0)')
      expect(oldNode.stderr).not.toContain('git should not run')

      const noNpm = join(root, 'no-npm')
      writeStub(mkdir(noNpm), 'node', '#!/bin/sh\necho v22.14.0\n')
      writeStub(noNpm, 'git', '#!/bin/sh\necho "git should not run" >&2\nexit 1\n')
      writeStub(noNpm, 'docker', '#!/bin/sh\necho "docker should not run" >&2\nexit 1\n')
      const missingNpm = compare(root, { PATH: noNpm })
      expect(missingNpm.status).not.toBe(0)
      expect(missingNpm.stderr).toContain('npm is not on PATH')
      expect(missingNpm.stderr).not.toContain('git should not run')

      const noGit = join(root, 'no-git')
      writeStub(mkdir(noGit), 'node', '#!/bin/sh\necho v22.14.0\n')
      writeStub(noGit, 'npm', '#!/bin/sh\nexit 0\n')
      writeStub(
        noGit,
        'docker',
        '#!/bin/sh\nif [ "$1" = "compose" ] && [ "$2" = "version" ]; then exit 0; fi\nexit 1\n',
      )
      const missingGit = compare(root, { PATH: noGit })
      expect(missingGit.status).not.toBe(0)
      expect(missingGit.stderr).toContain('git is not on PATH')

      const noCompose = join(root, 'no-compose')
      writeStub(mkdir(noCompose), 'node', '#!/bin/sh\necho v22.14.0\n')
      writeStub(noCompose, 'npm', '#!/bin/sh\nexit 0\n')
      writeStub(noCompose, 'git', '#!/bin/sh\necho "git version 2.test"\n')
      const missingCompose = compare(root, { PATH: noCompose })
      expect(missingCompose.status).not.toBe(0)
      expect(missingCompose.stderr).toContain('docker compose is not available')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('leaves choice flags unset when no arguments are passed', () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-quickstart-interactive-zero-'))
    try {
      const result = runReady(root, [])
      expect(result.status, result.stderr).toBe(0)
      const argv = readFileSync(join(root, 'log', 'node'), 'utf8').trim().split('\n')
      expect(argv).toEqual(['bin/create-shask.js'])
      const flags = parseArgs(argv.slice(1))
      expect(flags.yes).toBe(false)
      expect(flags.force).toBe(false)
      for (const key of choiceFlags) expect(flags[key], key).toBeUndefined()
      for (const port of Object.values(flags.ports)) expect(port).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('forwards caller arguments to @mondesirm/create-shask, including through bash -s', () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-quickstart-interactive-args-'))
    try {
      const direct = runReady(root, ['my-project', '--harness', 'n8n'])
      expect(direct.status, direct.stderr).toBe(0)
      expect(readFileSync(join(root, 'log', 'node'), 'utf8')).toBe('bin/create-shask.js\nmy-project\n--harness\nn8n\n')
      const directFlags = parseArgs(['my-project', '--harness', 'n8n'])
      expect(directFlags.positional).toBe('my-project')
      expect(directFlags.harness).toEqual(['n8n'])
      expect(directFlags.yes).toBe(false)
      expect(directFlags.ollama).toBeUndefined()
      expect(directFlags.start).toBeUndefined()

      const piped = runReady(root, ['my-project', '--harness', 'n8n'], { stdinScript: true })
      expect(piped.status, piped.stderr).toBe(0)
      expect(readFileSync(join(root, 'log', 'node'), 'utf8')).toBe('bin/create-shask.js\nmy-project\n--harness\nn8n\n')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

function mkdir(dir: string): string {
  mkdirSync(dir, { recursive: true })
  return dir
}

function writeStub(dir: string, name: string, body: string): void {
  const path = join(dir, name)
  writeFileSync(path, body)
  chmodSync(path, 0o755)
}

function compare(
  root: string,
  env: { PATH?: string },
): { status: number | null; stderr: string } {
  const interactive = run(scriptPath, root, [], env)
  const preset = run(presetPath, root, [], env)
  expect(interactive.status).toBe(preset.status)
  expect(interactive.stderr).toBe(preset.stderr)
  expect(interactive.stdout).toBe(preset.stdout)
  return interactive
}

function runReady(
  root: string,
  args: string[],
  options: { stdinScript?: boolean } = {},
): { status: number | null; stderr: string; stdout: string } {
  const bin = join(root, 'bin')
  const log = join(root, 'log')
  const src = join(root, 'src')
  mkdir(log)
  rmSync(src, { recursive: true, force: true })
  rmSync(join(log, 'npm'), { force: true })
  rmSync(join(log, 'git'), { force: true })
  rmSync(join(log, 'node'), { force: true })
  writeStub(
    mkdir(bin),
    'node',
    `#!/bin/sh
if [ "$1" = "-v" ]; then echo v22.14.0; exit 0; fi
if [ "$1" = "bin/create-shask.js" ]; then
  printf '%s\\n' "$@" > "${log}/node"
  exit 0
fi
echo "unexpected node: $*" >&2
exit 1
`,
  )
  writeStub(
    bin,
    'npm',
    `#!/bin/sh
printf '%s\\n' "$*" >> "${log}/npm"
exit 0
`,
  )
  writeStub(
    bin,
    'git',
    `#!/bin/sh
if [ "$1" = "clone" ]; then
  printf '%s\\n' "$*" > "${log}/git"
  last=""
  for arg in "$@"; do
    last=$arg
  done
  mkdir -p "$last"
  exit 0
fi
echo "unexpected git: $*" >&2
exit 1
`,
  )
  writeStub(
    bin,
    'docker',
    `#!/bin/sh
if [ "$1" = "compose" ] && [ "$2" = "version" ]; then
  echo "Docker Compose version v2.test"
  exit 0
fi
echo "unexpected docker: $*" >&2
exit 1
`,
  )
  const result = run(scriptPath, root, args, { PATH: `${bin}:/usr/bin:/bin`, SHASK_SRC: join(root, 'src') }, options)
  expect(readFileSync(join(log, 'git'), 'utf8')).toBe(
    'clone --depth 1 https://github.com/mondesirm/shask.git ' + join(root, 'src') + '\n',
  )
  expect(readFileSync(join(log, 'npm'), 'utf8')).toBe('install\nrun build\n')
  return result
}

function run(
  path: string,
  root: string,
  args: string[],
  env: { PATH?: string; SHASK_SRC?: string },
  options: { stdinScript?: boolean } = {},
): { status: number | null; stderr: string; stdout: string } {
  const childEnv = {
    HOME: join(root, 'home'),
    PATH: env.PATH ?? join(root, 'empty-path'),
    ...(env.SHASK_SRC ? { SHASK_SRC: env.SHASK_SRC } : {}),
  }
  const result = options.stdinScript
    ? spawnSync('/bin/bash', ['-s', '--', ...args], {
        encoding: 'utf8',
        input: readFileSync(path, 'utf8'),
        env: childEnv,
      })
    : spawnSync('/bin/bash', [path, ...args], {
        encoding: 'utf8',
        env: childEnv,
      })
  return { status: result.status, stderr: result.stderr ?? '', stdout: result.stdout ?? '' }
}

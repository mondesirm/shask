import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const scriptPath = fileURLToPath(new URL('../scripts/quickstart.sh', import.meta.url))
const script = readFileSync(scriptPath, 'utf8')
const createCommand =
  'node bin/create-shask.js "${SHASK_DIR:-$HOME/my-shask}" --yes --harness n8n --ollama --gpu cpu --rag --webui --panel --start'

function writeStub(dir: string, name: string, body: string): void {
  const path = join(dir, name)
  writeFileSync(path, body)
  chmodSync(path, 0o755)
}

describe('quickstart', () => {
  it('is executable bash and runs the documented @mondesirm/create-shask command', () => {
    expect(statSync(scriptPath).mode & 0o111).not.toBe(0)
    const syntax = spawnSync('/bin/bash', ['-n', scriptPath], { encoding: 'utf8' })
    expect(syntax.status, syntax.stderr).toBe(0)
    expect(script).toMatch(/^set -euo pipefail$/m)
    expect(script).toContain('git clone --depth 1 https://github.com/mondesirm/shask.git')
    expect(script).toContain('npm install')
    expect(script).toContain('npm run build')
    expect(script).toContain(createCommand)
  })

  it('fails clearly when node, git, or docker compose is missing, and when Node is older than 20', () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-quickstart-'))
    try {
      const missingNode = run(root, {})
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
      const oldNode = run(root, { PATH: bin })
      expect(oldNode.status).not.toBe(0)
      expect(oldNode.stderr).toContain('Node.js 20 or newer is required (found v18.19.0)')
      expect(oldNode.stderr).not.toContain('git should not run')

      const noGit = join(root, 'no-git')
      writeStub(mkdir(noGit), 'node', '#!/bin/sh\necho v22.14.0\n')
      writeStub(noGit, 'npm', '#!/bin/sh\nexit 0\n')
      writeStub(
        noGit,
        'docker',
        '#!/bin/sh\nif [ "$1" = "compose" ] && [ "$2" = "version" ]; then exit 0; fi\nexit 1\n',
      )
      const missingGit = run(root, { PATH: noGit })
      expect(missingGit.status).not.toBe(0)
      expect(missingGit.stderr).toContain('git is not on PATH')

      const noCompose = join(root, 'no-compose')
      writeStub(mkdir(noCompose), 'node', '#!/bin/sh\necho v22.14.0\n')
      writeStub(noCompose, 'npm', '#!/bin/sh\nexit 0\n')
      writeStub(noCompose, 'git', '#!/bin/sh\necho "git version 2.test"\n')
      const missingCompose = run(root, { PATH: noCompose })
      expect(missingCompose.status).not.toBe(0)
      expect(missingCompose.stderr).toContain('docker compose is not available')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('clones, builds, and passes the quickstart flags when the tools exist', () => {
    const root = mkdtempSync(join(tmpdir(), 'shask-quickstart-run-'))
    const bin = join(root, 'bin')
    const log = join(root, 'log')
    try {
      mkdir(log)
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
      const src = join(root, 'src')
      const dest = join(root, 'app')
      const result = run(root, { PATH: `${bin}:/usr/bin:/bin`, SHASK_SRC: src, SHASK_DIR: dest })
      expect(result.status, result.stderr).toBe(0)
      expect(readFileSync(join(log, 'git'), 'utf8')).toBe(
        'clone --depth 1 https://github.com/mondesirm/shask.git ' + src + '\n',
      )
      expect(readFileSync(join(log, 'npm'), 'utf8')).toBe('install\nrun build\n')
      expect(readFileSync(join(log, 'node'), 'utf8')).toBe(
        `bin/create-shask.js\n${dest}\n--yes\n--harness\nn8n\n--ollama\n--gpu\ncpu\n--rag\n--webui\n--panel\n--start\n`,
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

function mkdir(dir: string): string {
  mkdirSync(dir, { recursive: true })
  return dir
}

function run(root: string, env: NodeJS.ProcessEnv): { status: number | null; stderr: string; stdout: string } {
  const result = spawnSync('/bin/bash', [scriptPath], {
    encoding: 'utf8',
    env: {
      HOME: join(root, 'home'),
      PATH: env.PATH ?? join(root, 'empty-path'),
      ...(env.SHASK_SRC ? { SHASK_SRC: env.SHASK_SRC } : {}),
      ...(env.SHASK_DIR ? { SHASK_DIR: env.SHASK_DIR } : {}),
    },
  })
  return { status: result.status, stderr: result.stderr ?? '', stdout: result.stdout ?? '' }
}

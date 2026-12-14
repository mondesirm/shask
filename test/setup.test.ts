import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

import { generateProject } from '../src/generate.js'
import { createSecretValues } from '../src/secrets.js'
import { sample, tempDir } from './helpers.js'

function mockBin(directory: string): { dockerLog: string; gitLog: string } {
  const dockerLog = join(directory, 'docker.log')
  const gitLog = join(directory, 'git.log')
  writeFileSync(
    join(directory, 'docker'),
    `#!/bin/sh
printf '%s\\n' "$*" >> "$DOCKER_LOG"
exit 0
`,
  )
  writeFileSync(
    join(directory, 'git'),
    `#!/bin/sh
printf '%s\\n' "$*" >> "$GIT_LOG"
if [ "$1" = clone ]; then
  dest=$7
  mkdir -p "$dest/deployment/self-host" "$dest/.git"
  printf 'proxy\\n' > "$dest/deployment/self-host/docker-proxy.mjs"
  : > "$dest/deployment/self-host/Dockerfile"
  : > "$dest/Dockerfile.browser"
  : > "$dest/Dockerfile.workspace"
fi
exit 0
`,
  )
  chmodSync(join(directory, 'docker'), 0o755)
  chmodSync(join(directory, 'git'), 0o755)
  return { dockerLog, gitLog }
}

describe('harness setup scripts', () => {
  it('writes NOD_VAULT_KEY as 32 bytes of base64', () => {
    const values = createSecretValues({ harnesses: ['nod'], providers: [], providerKeys: {} })
    expect(Buffer.from(values.NOD_VAULT_KEY, 'base64')).toHaveLength(32)
    expect(values.NOD_AUTH_TOKEN).toMatch(/^[0-9a-f]{64}$/)
  })

  it('pulls Hermes and checks the generated config without a daemon', () => {
    const bin = mkdtempSync(join(tmpdir(), 'shask-bin-'))
    const project = tempDir()
    const { dockerLog } = mockBin(bin)
    generateProject(
      sample({
        directory: project,
        harnesses: ['hermes'],
        ollama: false,
        models: [],
        rag: false,
        embedding: null,
        providers: ['openai'],
      }),
      '0.2.0',
      () => 'f'.repeat(64),
    )
    const result = spawnSync('sh', ['./scripts/setup-hermes.sh'], {
      cwd: project,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, DOCKER_LOG: dockerLog },
    })
    expect(result.status, result.stderr).toBe(0)
    const log = readFileSync(dockerLog, 'utf8')
    expect(log).toContain('pull nousresearch/hermes-agent:latest')
    expect(log).toContain('hermes/config.yaml:/opt/data/config.yaml:ro')
    expect(log).toContain('--version')
    expect(log).toContain('compose --profile hermes config --quiet')
    const config = readFileSync(join(project, 'hermes', 'config.yaml'), 'utf8')
    expect(config).toContain('openai-api')
    expect(config).not.toContain('f'.repeat(64))
  })

  it('clones Nod and builds the server, browser, and workspace images', () => {
    const bin = mkdtempSync(join(tmpdir(), 'shask-bin-'))
    const project = tempDir()
    const { dockerLog, gitLog } = mockBin(bin)
    generateProject(
      sample({
        directory: project,
        harnesses: ['nod'],
        ollama: false,
        models: [],
        rag: false,
        embedding: null,
      }),
      '0.2.0',
      () => 'a'.repeat(64),
    )
    const check = readFileSync(join(project, 'scripts', 'check-endpoints.sh'), 'utf8')
    expect(check).toContain('/api/health')
    expect(check).toContain('Authorization: Bearer')
    const result = spawnSync('sh', ['./scripts/setup-nod.sh'], {
      cwd: project,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH ?? ''}`,
        DOCKER_LOG: dockerLog,
        GIT_LOG: gitLog,
      },
    })
    expect(result.status, `${result.stderr}\n${result.stdout}`).toBe(0)
    const builds = readFileSync(dockerLog, 'utf8')
    expect(readFileSync(join(project, 'scripts', 'setup-nod.sh'), 'utf8')).toContain('DOCKER_BUILDKIT=1')
    expect(builds).toContain('build -t nod-server:local')
    expect(builds).toContain('deployment/self-host/Dockerfile')
    expect(builds).toContain('build -t nod-browser:local')
    expect(builds).toContain('Dockerfile.browser')
    expect(builds).toContain('build -t nod-workspace:local')
    expect(builds).toContain('Dockerfile.workspace')
    expect(builds).toContain('compose --profile nod config --quiet')
    expect(readFileSync(gitLog, 'utf8')).toContain('https://github.com/n8n-io/nod.git')
    expect(readFileSync(join(project, 'nod', 'docker-proxy.mjs'), 'utf8')).toContain('proxy')
  })
})

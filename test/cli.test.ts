import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { helpText } from '../src/args.js'
import { BANNER_ART, BANNER_SUBHEADER } from '../src/banner.js'
import { main } from '../src/cli.js'
import { FLAG_DOCS } from '../src/catalog.js'
import { initializeGit } from '../src/tasks.js'
import { ready } from './helpers.js'

describe('docs', () => {
  it('checks the changelog and readme against package.json', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      name: string
      version: string
      bin: Record<string, string>
    }
    expect(pkg.name).toBe('@mondesirm/create-shask')
    expect(pkg.version).toBe('0.4.0')
    expect(pkg.bin['create-shask']).toBe('./bin/create-shask.js')
    expect(pkg.bin['init-shask']).toBe('./bin/create-shask.js')
    expect(pkg.bin['update-shask']).toBe('./bin/update-shask.js')
    const result = spawnSync(process.execPath, ['scripts/check-release-docs.mjs'], {
      cwd: root,
      encoding: 'utf8',
    })
    expect(result.status).toBe(0)
  })

  it('fails check:docs when README still claims the old version while documenting an Unreleased flag', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const fixture = mkdtempSync(join(tmpdir(), 'shask-docs-'))
    try {
      writeFileSync(join(fixture, 'package.json'), JSON.stringify({ version: '0.3.0' }))
      writeFileSync(
        join(fixture, 'README.md'),
        [
          '# @mondesirm/create-shask',
          '',
          'Version 0.3.0. [Changelog](CHANGELOG.md).',
          '',
          '## Usage',
          '## Options',
          '| `--caddy` / `--no-caddy` | Caddy reverse proxy |',
          '## Prerequisites',
          '## Changelog',
        ].join('\n'),
      )
      writeFileSync(
        join(fixture, 'CHANGELOG.md'),
        [
          '# Changelog',
          '',
          '## [Unreleased]',
          '',
          '### Added',
          '',
          '- Optional Caddy (`--caddy` / `--no-caddy`).',
          '',
          '## [0.3.0] - 2026-12-14',
          '',
          '[0.3.0]: https://github.com/mondesirm/shask/compare/v0.2.0...v0.3.0',
          '',
        ].join('\n'),
      )
      writeFileSync(
        join(fixture, 'CONTRIBUTING.md'),
        'Update README.md and CHANGELOG.md. Run npm version.\n',
      )
      const result = spawnSync(process.execPath, ['scripts/check-release-docs.mjs'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, CHECK_DOCS_ROOT: fixture },
      })
      expect(result.status).not.toBe(0)
      expect(result.stderr).toMatch(/0\.3\.0/)
      expect(result.stderr).toMatch(/--caddy|Unreleased/)
    } finally {
      rmSync(fixture, { recursive: true, force: true })
    }
  })

  it('mentions every flag in the readme', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    const help = helpText()
    for (const [flag] of FLAG_DOCS) {
      const name = flag.split(',')[0]?.split(' ')[0]
      expect(name, flag).toBeTruthy()
      expect(readme).toContain(name)
      expect(help).toContain(name)
    }
  })
})

describe('cli', () => {
  it('prints the version and help without scaffolding', async () => {
    const logs: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((message?: unknown) => {
      logs.push(String(message))
    })
    try {
      expect(await main(['--version'])).toBe(0)
      expect(await main(['--help'])).toBe(0)
      expect(logs.join('\n')).toContain('0.4.0')
      expect(logs.join('\n')).toContain('--harness')
      expect(logs[0]).toBe('0.4.0')
      expect(logs.join('\n')).toContain(BANNER_ART[0])
      expect(logs.join('\n')).toContain(BANNER_SUBHEADER)
    } finally {
      spy.mockRestore()
    }
  })

  it('prints the SHASK banner and Self-hosted AI Starter Kit before scaffolding', async () => {
    const logs: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((message?: unknown) => {
      logs.push(String(message))
    })
    const cwd = mkdtempSync(join(tmpdir(), 'shask-banner-'))
    try {
      const code = await main(['--yes', '--no-git', '--no-setup', '--no-start', '--name', 'demo', '--dir', 'demo'], {
        cwd,
        isTTY: false,
        isPortFree: async () => true,
        prereqs: ready,
      })
      expect(code).toBe(0)
      const output = logs.join('\n')
      expect(output.startsWith(`\n${BANNER_ART.join('\n')}\n\n${BANNER_SUBHEADER}`)).toBe(true)
      expect(output).toContain(BANNER_SUBHEADER)
      for (const line of BANNER_ART) expect(output).toContain(line)
    } finally {
      spy.mockRestore()
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it('scaffolds with --yes and does not start git', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'shask-cli-'))
    try {
      const code = await main(['--yes', '--no-git', '--name', 'demo', '--dir', 'demo'], {
        cwd,
        isTTY: false,
        isPortFree: async () => true,
        prereqs: ready,
        runGit() {
          throw new Error('git should not run')
        },
      })
      expect(code).toBe(0)
      const compose = readFileSync(join(cwd, 'demo', 'docker-compose.yml'), 'utf8')
      expect(compose).toContain('name: ${COMPOSE_PROJECT_NAME:-demo}')
      expect(readFileSync(join(cwd, 'demo', '.env'), 'utf8')).toContain('COMPOSE_PROJECT_NAME=demo')
      expect(compose).toContain('n8n:')
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it('sets up hermes and nod from the CLI without a daemon when those steps are stubbed', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'shask-cli-'))
    let hermes = 0
    let nod = 0
    let started = 0
    try {
      const code = await main(
        ['--yes', '--no-git', '--no-start', '--harness', 'hermes,nod', '--no-ollama', '--no-rag', '--name', 'demo', '--dir', 'demo'],
        {
          cwd,
          isTTY: false,
          isPortFree: async () => true,
          prereqs: ready,
          runSetupHermes() {
            hermes += 1
          },
          runSetupNod() {
            nod += 1
          },
          runStart() {
            started += 1
          },
        },
      )
      expect(code).toBe(0)
      expect(hermes).toBe(1)
      expect(nod).toBe(1)
      expect(started).toBe(0)
      expect(existsSync(join(cwd, 'demo', 'hermes', 'config.yaml'))).toBe(true)
      expect(existsSync(join(cwd, 'demo', 'scripts', 'setup-hermes.sh'))).toBe(true)
      expect(existsSync(join(cwd, 'demo', 'scripts', 'setup-nod.sh'))).toBe(true)
      const env = readFileSync(join(cwd, 'demo', '.env'), 'utf8')
      expect(env).toContain('SHASK_HARNESSES=hermes,nod')
      expect(env).toContain('OLLAMA_ENABLED=false')
      expect(env).toContain('QDRANT_ENABLED=false')
      expect(env).toContain('API_SERVER_ENABLED=true')
      expect(env).toContain('NOD_PROFILE=nod')
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it('skips harness setup when --no-setup is set', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'shask-cli-'))
    try {
      const code = await main(
        [
          '--yes',
          '--no-git',
          '--no-start',
          '--no-setup',
          '--harness',
          'hermes',
          '--no-ollama',
          '--no-rag',
          '--name',
          'demo',
          '--dir',
          'demo',
        ],
        {
          cwd,
          isTTY: false,
          isPortFree: async () => true,
          prereqs: ready,
          runSetupHermes() {
            throw new Error('setup should not run')
          },
        },
      )
      expect(code).toBe(0)
      expect(readFileSync(join(cwd, 'demo', '.env'), 'utf8')).toContain('SHASK_SETUP=false')
      expect(existsSync(join(cwd, 'demo', 'scripts', 'setup-hermes.sh'))).toBe(true)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })
})

describe('git', () => {
  it('commits generated files and leaves .env untracked', () => {
    const home = mkdtempSync(join(tmpdir(), 'shask-home-'))
    const project = mkdtempSync(join(tmpdir(), 'shask-git-'))
    writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Test User\n\temail = test@example.com\n')
    const env = {
      ...process.env,
      HOME: home,
      GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
      GIT_CONFIG_SYSTEM: '/dev/null',
    }
    try {
      writeFileSync(join(project, 'README.md'), '# demo\n')
      writeFileSync(join(project, '.gitignore'), '.env\n')
      writeFileSync(join(project, '.env'), 'OPENAI_API_KEY=test-key-value\n')
      const message = initializeGit(project, env)
      expect(message).toContain('initial commit')
      const tracked = spawnSync('git', ['ls-files'], { cwd: project, env, encoding: 'utf8' })
      expect(tracked.stdout).toContain('README.md')
      expect(tracked.stdout).not.toContain('.env')
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(project, { recursive: true, force: true })
    }
  })
})

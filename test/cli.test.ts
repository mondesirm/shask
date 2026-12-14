import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { helpText } from '../src/args.js'
import { main } from '../src/cli.js'
import { FLAG_DOCS } from '../src/catalog.js'
import { initializeGit } from '../src/tasks.js'
import { ready } from './helpers.js'

describe('docs', () => {
  it('checks the changelog and readme against package.json', () => {
    const result = spawnSync(process.execPath, ['scripts/check-release-docs.mjs'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      encoding: 'utf8',
    })
    expect(result.status).toBe(0)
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
      expect(logs.join('\n')).toContain('0.1.0')
      expect(logs.join('\n')).toContain('--harness')
    } finally {
      spy.mockRestore()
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
      expect(compose).toContain('name: demo')
      expect(compose).toContain('n8n:')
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

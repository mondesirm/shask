import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { helpText } from '../src/args.js'
import { parseArgs } from '../src/args.js'
import { CLI_OPTIONS, assertUniqueShorts, flagLabel } from '../src/cli-spec.js'
import { collectOptions } from '../src/prompts.js'
import { helpUsesColor } from '../src/help.js'
import { main } from '../src/cli.js'
import { emptyProbe, ready, silentIo, tempDir } from './helpers.js'

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/g, '')
}

describe('non-interactive prefill', () => {
  it('keeps short aliases unique', () => {
    expect(() => assertUniqueShorts()).not.toThrow()
  })

  it('parses short aliases, repeated lists, and a leading npm separator', () => {
    const flags = parseArgs([
      'init',
      '@mondesirm/shask',
      '--',
      '-y',
      '-n',
      'deck',
      '-d',
      'deck',
      '-H',
      'n8n',
      '-H',
      'hermes',
      '-m',
      'llama3.2:3b',
      '-m',
      'mistral:7b',
      '-P',
      'openai',
      '-P',
      'groq',
      '--no-ollama',
      '--no-rag',
      '--panel',
      '-b',
      '127.0.0.1',
      '-M',
      'pnpm',
      '--no-git',
      '--no-install',
      '--no-start',
      '--no-setup',
    ])
    expect(flags).toMatchObject({
      yes: true,
      name: 'deck',
      dir: 'deck',
      harness: ['n8n', 'hermes'],
      models: ['llama3.2:3b', 'mistral:7b'],
      providers: ['openai', 'groq'],
      ollama: false,
      rag: false,
      panel: true,
      bind: '127.0.0.1',
      packageManager: 'pnpm',
      git: false,
      install: false,
      start: false,
      setup: false,
    })
  })

  it('accepts comma lists and an empty model list', () => {
    const flags = parseArgs(['--models', 'llama3.2:3b,qwen3:8b', '--providers', '', '--harness', 'n8n,nod'])
    expect(flags.models).toEqual(['llama3.2:3b', 'qwen3:8b'])
    expect(flags.providers).toEqual([])
    expect(flags.harness).toEqual(['n8n', 'nod'])
  })

  it('fills unset choices from SHASK_* and lets a flag win', () => {
    const flags = parseArgs(['--no-panel'], {
      SHASK_NAME: 'from-env',
      SHASK_HARNESS: 'hermes, nod',
      SHASK_OLLAMA: 'false',
      SHASK_RAG: '0',
      SHASK_PANEL: 'true',
      SHASK_PORT_HERMES: '9999',
      SHASK_YES: '1',
      SHASK_MODELS: '',
      SHASK_PROVIDERS: '',
    })
    expect(flags.name).toBe('from-env')
    expect(flags.harness).toEqual(['hermes', 'nod'])
    expect(flags.ollama).toBe(false)
    expect(flags.rag).toBe(false)
    expect(flags.panel).toBe(false)
    expect(flags.ports.hermes).toBe('9999')
    expect(flags.yes).toBe(true)
    expect(flags.models).toEqual([])
    expect(flags.providers).toEqual([])
  })

  it('treats npm init -y as --yes without turning other npm config into choices', () => {
    const flags = parseArgs([], { npm_config_yes: 'true', npm_config_harness: 'true' })
    expect(flags.yes).toBe(true)
    expect(flags.harness).toBeUndefined()
  })

  it('keeps an explicit --no-yes ahead of SHASK_YES', () => {
    expect(parseArgs(['--no-yes'], { SHASK_YES: 'true' }).yes).toBe(false)
  })

  it('rejects a boolean env value it cannot read', () => {
    expect(() => parseArgs([], { SHASK_OLLAMA: 'maybe' })).toThrow(/SHASK_OLLAMA/)
  })

  it('copies provider keys from the environment and skips the key prompt', async () => {
    const options = await collectOptions({
      flags: parseArgs([
        '--yes',
        '--no-git',
        '--name',
        'demo',
        '--dir',
        'demo',
        '--providers',
        'openai',
        '--no-panel',
      ]),
      io: silentIo(),
      cwd: tempDir(),
      isTTY: false,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
      env: { OPENAI_API_KEY: 'from-env-key' },
    })
    expect(options.providerKeys.OPENAI_API_KEY).toBe('from-env-key')
    expect(options.panel).toBe(false)
  })
})

describe('help layout', () => {
  it('uses categories, lists every alias and env name, and stays aligned without color', () => {
    const plain = helpText({ color: false, version: '0.3.0' })
    const colored = helpText({ color: true, version: '0.3.0' })
    expect(plain).not.toContain('\u001b')
    expect(colored).toContain('\u001b[')
    expect(stripAnsi(colored)).toBe(plain)
    for (const heading of ['Usage', 'Project', 'Stack', 'Network', 'Files', 'Info', 'Provider keys']) {
      expect(plain).toContain(heading)
    }
    expect(plain).toContain('███████╗██╗  ██╗ █████╗ ███████╗██╗  ██╗')
    expect(plain).toContain('Self-hosted AI Starter Kit')
    expect(plain.indexOf('Self-hosted AI Starter Kit')).toBeGreaterThan(plain.indexOf('███████╗██╗  ██╗ █████╗ ███████╗██╗  ██╗'))
    expect(plain).toContain('npm init @mondesirm/shask --')
    expect(plain).toContain('npx @mondesirm/create-shask')
    expect(plain).toContain('npm innit @mondesirm/shask')
    expect(plain).not.toContain('npx create-shask')
    expect(plain).not.toContain('npm init shask')
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    for (const option of CLI_OPTIONS) {
      expect(plain).toContain(`--${option.name}`)
      expect(readme).toContain(`--${option.name}`)
      if (option.short) {
        expect(plain).toContain(`-${option.short}`)
        expect(readme).toContain(`-${option.short}`)
      }
      if (option.env) {
        expect(plain).toContain(option.env)
        expect(readme).toContain(option.env)
      }
      expect(plain).toContain(flagLabel(option).slice(0, 8))
    }
    expect(plain).toContain('OPENAI_API_KEY')
    expect(plain).toContain('Keys are not flags')
  })

  it('follows the color flag, NO_COLOR, and the terminal', async () => {
    expect(helpUsesColor({ colorFlag: true, env: { NO_COLOR: '1' }, isTTY: false })).toBe(true)
    expect(helpUsesColor({ colorFlag: false, env: {}, isTTY: true })).toBe(false)
    expect(helpUsesColor({ env: { NO_COLOR: '1' }, isTTY: true })).toBe(false)
    expect(helpUsesColor({ env: {}, isTTY: true })).toBe(true)
    expect(helpUsesColor({ env: { FORCE_COLOR: '0' }, isTTY: true })).toBe(false)

    const logs: string[] = []
    const spy = { log: console.log }
    console.log = (message?: unknown) => {
      logs.push(String(message))
    }
    try {
      expect(await main(['--help', '--color'], { env: {}, isTTY: false })).toBe(0)
      expect(logs.at(-1)).toContain('\u001b[')
      expect(await main(['--help', '--no-color'], { env: {}, isTTY: true })).toBe(0)
      expect(logs.at(-1)).not.toContain('\u001b')
    } finally {
      console.log = spy.log
    }
  })
})

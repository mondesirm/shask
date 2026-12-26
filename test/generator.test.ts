import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { parseArgs } from '../src/args.js'
import { generateProject } from '../src/generate.js'
import { collectOptions, ScaffoldCancelled } from '../src/prompts.js'
import { emptyProbe, ready, sample, silentIo, tempDir } from './helpers.js'

describe('parseArgs', () => {
  it('parses repeated harnesses, negated booleans, and an empty model list', () => {
    const flags = parseArgs([
      '--harness',
      'n8n,hermes',
      '--harness',
      'nod',
      '--no-ollama',
      '--no-rag',
      '--models',
      '',
      '--providers',
      '',
      'my-app',
    ])
    expect(flags.harness).toEqual(['n8n', 'hermes', 'nod'])
    expect(flags.ollama).toBe(false)
    expect(flags.rag).toBe(false)
    expect(flags.models).toEqual([])
    expect(flags.providers).toEqual([])
    expect(flags.positional).toBe('my-app')
    expect(flags.panel).toBeUndefined()
  })

  it('parses the deck flag and its port', () => {
    const on = parseArgs(['--panel', '--port-panel', '9000'])
    expect(on.panel).toBe(true)
    expect(on.ports.panel).toBe('9000')
    expect(parseArgs(['--no-panel']).panel).toBe(false)
  })

  it('rejects an unknown flag', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/nope/)
  })
})

describe('collectOptions', () => {
  it('uses defaults for --yes without prompting', async () => {
    const cwd = tempDir()
    const options = await collectOptions({
      flags: parseArgs(['--yes', '--no-git', '--name', 'demo', '--dir', 'demo']),
      io: silentIo(),
      cwd,
      isTTY: false,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(options).toMatchObject({
      name: 'demo',
      harnesses: ['n8n'],
      ollama: true,
      serve: 'ollama',
      models: ['llama3.2:3b'],
      gpu: 'cpu',
      rag: true,
      embedding: 'nomic-embed-text',
      webui: false,
      panel: false,
      caddy: false,
      queue: false,
      searxng: true,
      namedVolumes: true,
      git: false,
      install: false,
      start: false,
    })
    expect(options.directory).toBe(join(cwd, 'demo'))
  })

  it('requires an explicit deck choice when the terminal is not interactive', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([
          '--name',
          'demo',
          '--dir',
          'demo',
          '--harness',
          'hermes',
          '--no-ollama',
          '--providers',
          '',
          '--no-rag',
          '--bind',
          '127.0.0.1',
          '--volumes',
          '--pm',
          'npm',
          '--no-git',
          '--no-install',
          '--no-start',
        ]),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/--panel/)
  })

  it('rejects more than three chat models', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([
          '--yes',
          '--models',
          'llama3.2:3b,llama3.1:8b,qwen3:8b,gemma3:4b',
          '--name',
          'demo',
          '--dir',
          'demo',
        ]),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/at most 3/)
  })

  it('rejects a busy default port when prompts are off', async () => {
    await expect(
      collectOptions({
        flags: parseArgs(['--yes', '--name', 'demo', '--dir', 'demo']),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async (port) => port !== 5678,
      }),
    ).rejects.toThrow(/5678/)
  })

  it('cancels before writing when the first prompt is cancelled', async () => {
    const token = Symbol('cancel')
    const io = silentIo()
    let cancelled = false
    io.text = async () => token
    io.isCancel = (value) => value === token
    io.cancel = () => {
      cancelled = true
    }
    await expect(
      collectOptions({
        flags: parseArgs([]),
        io,
        cwd: tempDir(),
        isTTY: true,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toBeInstanceOf(ScaffoldCancelled)
    expect(cancelled).toBe(true)
  })

  it('requires flags when there is no terminal and no --yes', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([]),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/--yes/)
  })
})

describe('generateProject', () => {
  it('writes a stack, keeps provider keys out of the example, and pairs sandbox secrets', () => {
    const directory = tempDir()
    const secret = 'a'.repeat(64)
    const options = sample({
      directory,
      harnesses: ['n8n', 'hermes'],
      providers: ['openai'],
      providerKeys: { OPENAI_API_KEY: 'test-key-value' },
      webui: true,
      gpu: 'nvidia',
    })
    generateProject(options, '0.1.0', () => secret)

    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    expect(compose).toContain('n8n:')
    expect(compose).toContain('hermes:')
    expect(compose).toContain('qdrant:')
    expect(compose).toContain('open-webui:')
    expect(compose).toContain('driver: nvidia')
    expect(compose).toContain('profiles: ["gpu-amd"]')
    expect(compose).not.toContain('nod:')
    expect(compose).not.toContain('\n  caddy:')

    const env = readFileSync(join(directory, '.env'), 'utf8')
    const example = readFileSync(join(directory, '.env.example'), 'utf8')
    expect(env).toContain(`OPENAI_API_KEY=test-key-value`)
    expect(example).toContain('OPENAI_API_KEY=')
    expect(example).not.toContain('test-key-value')
    expect(env).toContain(secret)
    expect(example).not.toContain(secret)
    expect(example).toContain('N8N_ENCRYPTION_KEY=super-secret-key')

    const sandboxKey = env.match(/^SANDBOX_API_KEYS=(.+)$/m)?.[1]
    expect(sandboxKey).toBe(secret)
    expect(env).toContain(`N8N_SANDBOX_SERVICE_API_KEY=${sandboxKey}`)
    expect(statSync(join(directory, '.env')).mode & 0o777).toBe(0o600)
    expect(readFileSync(join(directory, 'n8n', 'shared', 'workflows', 'srOnR8PAY3u4RSwb.json'), 'utf8')).toContain(
      'Demo workflow',
    )
    const config = JSON.parse(readFileSync(join(directory, 'shask.json'), 'utf8')) as { providers: string[] }
    expect(JSON.stringify(config)).not.toContain('test-key-value')
    expect(config.providers).toEqual(['openai'])
  })

  it('points the demo workflow at the chat model the stack pulls', () => {
    const directory = tempDir()
    generateProject(sample({ directory, models: ['llama3.2:3b'] }), '0.4.0', () => 'a'.repeat(64))
    const workflow = JSON.parse(
      readFileSync(join(directory, 'n8n', 'shared', 'workflows', 'srOnR8PAY3u4RSwb.json'), 'utf8'),
    ) as { nodes: Array<{ name: string; parameters?: { model?: string } }> }
    const env = readFileSync(join(directory, '.env'), 'utf8')
    const pulled = /^OLLAMA_PULL_MODELS=(.*)$/m.exec(env)?.[1]?.replaceAll('"', '').split(' ')[0]
    const demo = workflow.nodes.find((node) => node.name === 'Ollama Chat Model')?.parameters?.model
    expect(demo).toBe('llama3.2:3b')
    expect(demo).toBe(pulled)

    const other = tempDir()
    generateProject(sample({ directory: other, models: ['qwen3:8b'] }), '0.4.0', () => 'a'.repeat(64))
    const otherWorkflow = JSON.parse(
      readFileSync(join(other, 'n8n', 'shared', 'workflows', 'srOnR8PAY3u4RSwb.json'), 'utf8'),
    ) as { nodes: Array<{ name: string; parameters?: { model?: string } }> }
    const otherEnv = readFileSync(join(other, '.env'), 'utf8')
    const otherPulled = /^OLLAMA_PULL_MODELS=(.*)$/m.exec(otherEnv)?.[1]?.replaceAll('"', '').split(' ')[0]
    const otherDemo = otherWorkflow.nodes.find((node) => node.name === 'Ollama Chat Model')?.parameters?.model
    expect(otherDemo).toBe('qwen3:8b')
    expect(otherDemo).toBe(otherPulled)
  })

  it('omits unselected services from the compose file and the project readme', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        harnesses: ['hermes'],
        ollama: false,
        models: [],
        rag: false,
        embedding: null,
      }),
      '0.1.0',
      () => 'b'.repeat(64),
    )
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const readme = readFileSync(join(directory, 'README.md'), 'utf8')
    expect(compose).toContain('hermes:')
    expect(compose).not.toContain('n8n:')
    expect(compose).not.toContain('qdrant:')
    expect(compose).not.toContain('ollama-cpu:')
    expect(readme).toContain('Hermes')
    expect(readme).not.toContain('5678')
    expect(readme).not.toContain('## n8n')
  })

  it('uses bind mounts when named volumes are off and allows zero chat models', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        namedVolumes: false,
        models: [],
        embedding: null,
      }),
      '0.1.0',
      () => 'c'.repeat(64),
    )
    const compose = readFileSync(join(directory, 'docker-compose.yml'), 'utf8')
    const env = readFileSync(join(directory, '.env'), 'utf8')
    expect(compose).toContain('${OLLAMA_VOLUME:-ollama-data}:/root/.ollama')
    expect(compose).toContain('${N8N_POSTGRES_VOLUME:-pg-data}:/var/lib/postgresql/data')
    expect(env).toContain('OLLAMA_VOLUME=./data/ollama')
    expect(env).toContain('N8N_POSTGRES_VOLUME=./data/postgres')
    expect(env).toContain('SHASK_NAMED_VOLUMES=false')
    expect(compose).not.toContain('\n  ollama-data:')
    expect(env).toMatch(/^OLLAMA_PULL_MODELS=\s*$/m)
  })
})

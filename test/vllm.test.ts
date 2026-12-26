import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { parseArgs } from '../src/args.js'
import { generateProject } from '../src/generate.js'
import { collectOptions } from '../src/prompts.js'
import { emptyProbe, ready, sample, silentIo, tempDir } from './helpers.js'

describe('vLLM serving option', () => {
  it('keeps Ollama as the --yes default', async () => {
    const options = await collectOptions({
      flags: parseArgs(['--yes', '--no-git', '--name', 'demo', '--dir', 'demo']),
      io: silentIo(),
      cwd: tempDir(),
      isTTY: false,
      prereqs: ready,
      probe: emptyProbe(),
      isPortFree: async () => true,
    })
    expect(options.serve).toBe('ollama')
    expect(options.gpu).toBe('cpu')
    expect(options.ollama).toBe(true)
  })

  it('selects vLLM from --serve and SHASK_SERVE, and lets the flag win', async () => {
    expect(parseArgs(['--serve', 'vllm']).serve).toBe('vllm')
    expect(parseArgs([], { SHASK_SERVE: 'vllm' }).serve).toBe('vllm')
    expect(parseArgs(['--serve', 'ollama'], { SHASK_SERVE: 'vllm' }).serve).toBe('ollama')
    const options = await collectOptions({
      flags: parseArgs([
        '--yes',
        '--serve',
        'vllm',
        '--models',
        'Qwen/Qwen3-0.6B',
        '--no-git',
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
      env: { HF_TOKEN: 'hf-from-env' },
    })
    expect(options.serve).toBe('vllm')
    expect(options.gpu).toBe('cpu')
    expect(options.embedding).toBeNull()
    expect(options.hfToken).toBe('hf-from-env')
    expect(options.ports.vllm).toBe(8000)
  })

  it('writes vLLM services and leaves the default Ollama path unchanged', () => {
    const ollamaDir = tempDir()
    generateProject(sample({ directory: ollamaDir }), '0.3.0', () => 'a'.repeat(64))
    const ollamaCompose = readFileSync(join(ollamaDir, 'docker-compose.yml'), 'utf8')
    const ollamaEnv = readFileSync(join(ollamaDir, '.env'), 'utf8')
    expect(ollamaCompose).toContain('ollama-cpu:')
    expect(ollamaCompose).not.toContain('vllm-cpu:')
    expect(ollamaEnv).toContain('SHASK_SERVE=ollama')
    expect(ollamaEnv).toContain('OLLAMA_ENABLED=true')
    expect(ollamaEnv).toContain('VLLM_ENABLED=false')

    const vllmDir = tempDir()
    generateProject(
      sample({
        directory: vllmDir,
        serve: 'vllm',
        models: ['llama3.2:3b'],
        embedding: null,
        hfToken: 'hf-secret-token',
      }),
      '0.3.0',
      () => 'b'.repeat(64),
    )
    const compose = readFileSync(join(vllmDir, 'docker-compose.yml'), 'utf8')
    const env = readFileSync(join(vllmDir, '.env'), 'utf8')
    const example = readFileSync(join(vllmDir, '.env.example'), 'utf8')
    const readme = readFileSync(join(vllmDir, 'README.md'), 'utf8')
    expect(compose).toContain('vllm-cpu:')
    expect(compose).toContain('--kv-cache-memory-bytes')
    expect(compose).toContain('${VLLM_KV_CACHE_MEMORY:-1G}')
    expect(compose).toContain('vllm/vllm-openai-cpu:')
    expect(compose).toContain('vllm/vllm-openai:')
    expect(compose).toContain('vllm/vllm-openai-rocm:')
    expect(compose).toContain('profiles: ["gpu-nvidia"]')
    expect(compose).not.toContain('ollama-cpu:')
    expect(env).toContain('SHASK_SERVE=vllm')
    expect(env).toContain('VLLM_ENABLED=true')
    expect(env).toContain('OLLAMA_ENABLED=false')
    expect(env).toContain('VLLM_MODEL=meta-llama/Llama-3.2-3B-Instruct')
    expect(env).toContain('VLLM_PORT=8000')
    expect(env).toContain('VLLM_KV_CACHE_MEMORY=1G')
    expect(env).toContain('HF_TOKEN=hf-secret-token')
    expect(example).toContain('HF_TOKEN=')
    expect(example).not.toContain('hf-secret-token')
    expect(readme).toContain('vLLM')
    expect(readme).toContain('Local vLLM')
    expect(readme).toContain('Local SearXNG')
    expect(JSON.parse(readFileSync(join(vllmDir, 'shask.json'), 'utf8'))).toMatchObject({ serve: 'vllm' })
  })

  it('rejects vLLM without a local model server or without a model', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([
          '--yes',
          '--no-ollama',
          '--serve',
          'vllm',
          '--no-rag',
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
    ).rejects.toThrow(/--serve applies/)
    await expect(
      collectOptions({
        flags: parseArgs(['--yes', '--serve', 'vllm', '--models', '', '--name', 'demo', '--dir', 'demo']),
        io: silentIo(),
        cwd: tempDir(),
        isTTY: false,
        prereqs: ready,
        probe: emptyProbe(),
        isPortFree: async () => true,
      }),
    ).rejects.toThrow(/vLLM needs a chat model/)
  })

  it('rejects more than one chat model when serving vLLM', async () => {
    await expect(
      collectOptions({
        flags: parseArgs([
          '--yes',
          '--serve',
          'vllm',
          '--models',
          'llama3.2:3b,qwen3:8b',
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
    ).rejects.toThrow(/vLLM serves one chat model/)
  })
})

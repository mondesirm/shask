import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

import { generateProject } from '../src/generate.js'
import { sample, tempDir } from './helpers.js'

const docker = spawnSync('docker', ['info'], { encoding: 'utf8' })
const run = docker.status === 0 ? describe : describe.skip

run('docker compose config', () => {
  it('accepts a generated project, including the nod profile', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        name: 'ci-stack',
        harnesses: ['n8n', 'hermes', 'nod'],
        webui: true,
        panel: true,
        caddy: true,
        queue: true,
        searxng: true,
        gpu: 'cpu',
        providers: ['openai'],
        namedVolumes: true,
      }),
      '0.2.0',
      () => 'c'.repeat(64),
    )
    const selected = spawnSync('docker', ['compose', 'config'], {
      cwd: directory,
      encoding: 'utf8',
    })
    expect(selected.status, selected.stderr).toBe(0)
    expect(selected.stdout).toContain('n8n:')
    expect(selected.stdout).toContain('hermes:')
    expect(selected.stdout).toContain('qdrant:')
    expect(selected.stdout).toContain('open-webui:')
    expect(selected.stdout).toContain('panel:')
    expect(selected.stdout).toContain('caddy:')
    expect(selected.stdout).toContain('redis:')
    expect(selected.stdout).toContain('searxng:')
    expect(selected.stdout).not.toContain('\n  nod:')

    const result = spawnSync(
      'docker',
      ['compose', '--profile', 'n8n', '--profile', 'hermes', '--profile', 'cpu', '--profile', 'qdrant', '--profile', 'webui', '--profile', 'caddy', '--profile', 'searxng', '--profile', 'nod', 'config'],
      { cwd: directory, encoding: 'utf8' },
    )
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('hermes:')
    expect(result.stdout).toContain('nod:')
    expect(result.stdout).toContain('browser:')
    expect(result.stdout).toContain('workspace:')
    expect(result.stdout).toContain('runtime:')
    expect(result.stdout).toContain('redis:')
    expect(result.stdout).toContain('n8n-worker:')
    expect(result.stdout).toContain('name: ci-stack')
  })

  it('accepts a default generated project without Redis', () => {
    const directory = tempDir()
    generateProject(sample({ directory, name: 'ci-default', queue: false }), '0.3.0', () => 'd'.repeat(64))
    const result = spawnSync('docker', ['compose', 'config', '--quiet'], {
      cwd: directory,
      encoding: 'utf8',
    })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toBe('')
    const listed = spawnSync('docker', ['compose', 'config'], { cwd: directory, encoding: 'utf8' })
    expect(listed.stdout).toContain('ollama-cpu:')
    expect(listed.stdout).not.toContain('vllm-cpu:')
  })

  it('accepts a vLLM generated project on the CPU profile', () => {
    const directory = tempDir()
    generateProject(
      sample({
        directory,
        name: 'ci-vllm',
        serve: 'vllm',
        models: ['Qwen/Qwen3-0.6B'],
        embedding: null,
      }),
      '0.3.0',
      () => 'e'.repeat(64),
    )
    const result = spawnSync('docker', ['compose', 'config'], {
      cwd: directory,
      encoding: 'utf8',
    })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('vllm-cpu:')
    expect(result.stdout).toContain('kv-cache-memory-bytes')
    expect(result.stdout).not.toContain('ollama-cpu:')
  })
})

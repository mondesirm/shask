import { createCipheriv, createHash, randomBytes } from 'node:crypto'

import { DEMO_ENCRYPTION_KEY } from './catalog.js'
import type { ProjectOptions } from './types.js'

export interface N8nCredentialFile {
  createdAt: string
  updatedAt: string
  id: string
  name: string
  data: string
  type: string
  nodesAccess: Array<{ nodeType: string; date: string }>
}

const STAMP = '2024-02-23T16:27:55.918Z'

/** Same salted AES-256-CBC format n8n writes for credential data. */
export function encryptN8nCredential(payload: Record<string, unknown>, key: string = DEMO_ENCRYPTION_KEY): string {
  const salt = randomBytes(8)
  const password = Buffer.concat([Buffer.from(key, 'binary'), salt])
  const hash1 = createHash('md5').update(password).digest()
  const hash2 = createHash('md5').update(Buffer.concat([hash1, password])).digest()
  const iv = createHash('md5').update(Buffer.concat([hash2, password])).digest()
  const derivedKey = Buffer.concat([hash1, hash2])
  const cipher = createCipheriv('aes-256-cbc', derivedKey, iv)
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return Buffer.concat([Buffer.from('Salted__'), salt, encrypted]).toString('base64')
}

function credential(
  id: string,
  name: string,
  type: string,
  payload: Record<string, unknown>,
  nodesAccess: N8nCredentialFile['nodesAccess'],
): N8nCredentialFile {
  return {
    createdAt: STAMP,
    updatedAt: STAMP,
    id,
    name,
    data: encryptN8nCredential(payload),
    type,
    nodesAccess,
  }
}

export function n8nCredentials(
  options: Pick<ProjectOptions, 'harnesses' | 'searxng' | 'queue' | 'ollama' | 'serve' | 'rag'>,
  redisPassword: string,
): N8nCredentialFile[] {
  if (!options.harnesses.includes('n8n')) return []
  const files: N8nCredentialFile[] = []
  if (options.ollama && options.serve === 'vllm') {
    files.push(
      credential(
        'xHuYe0MDGOs9IpBW',
        'Local vLLM',
        'openAiApi',
        { apiKey: 'none', url: 'http://vllm:8000/v1' },
        [{ nodeType: '@n8n/n8n-nodes-langchain.lmChatOpenAi', date: '2024-02-23T16:26:58.927Z' }],
      ),
    )
  } else if (options.ollama) {
    files.push(
      credential(
        'xHuYe0MDGOs9IpBW',
        'Local Ollama',
        'ollamaApi',
        { baseUrl: 'http://ollama:11434' },
        [
          { nodeType: '@n8n/n8n-nodes-langchain.lmChatOllama', date: '2024-02-23T16:26:58.927Z' },
          { nodeType: '@n8n/n8n-nodes-langchain.lmOllama', date: '2024-02-23T16:26:58.927Z' },
        ],
      ),
    )
  }
  if (options.rag) {
    files.push(
      credential(
        'sFfERYppMeBnFNeA',
        'Local Qdrant',
        'qdrantApi',
        { qdrantUrl: 'http://qdrant:6333/' },
        [{ nodeType: '@n8n/n8n-nodes-langchain.vectorStoreQdrant', date: STAMP }],
      ),
    )
  }
  if (options.searxng) {
    files.push(
      credential(
        'sxNgLocalCred001',
        'Local SearXNG',
        'searXngApi',
        { apiUrl: 'http://searxng:8080' },
        [{ nodeType: '@n8n/n8n-nodes-langchain.toolSearXng', date: STAMP }],
      ),
    )
  }
  if (options.queue) {
    files.push(
      credential(
        'rdIsLocalCred001',
        'Local Redis',
        'redis',
        { password: redisPassword, user: '', host: 'redis', port: 6379, database: 0, ssl: false },
        [{ nodeType: 'n8n-nodes-base.redis', date: STAMP }],
      ),
    )
  }
  return files
}

export function renderN8nCredential(file: N8nCredentialFile): string {
  return `${JSON.stringify(file, null, 2)}\n`
}

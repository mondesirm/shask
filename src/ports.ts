import { createServer } from 'node:net'

import type { PortName } from './catalog.js'

export async function canBindPort(port: number, host: string): Promise<boolean> {
  const listenHost = host === 'localhost' ? '127.0.0.1' : host
  return new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.listen(port, listenHost, () => {
      server.close(() => resolve(true))
    })
  })
}

export async function findBusyPorts(
  ports: Partial<Record<PortName, number>>,
  active: readonly PortName[],
  host: string,
  isFree: (port: number, host: string) => Promise<boolean> = canBindPort,
): Promise<Array<{ name: PortName; port: number }>> {
  const busy: Array<{ name: PortName; port: number }> = []
  for (const name of active) {
    const port = ports[name]
    if (port === undefined) continue
    const free = await isFree(port, host)
    if (!free) busy.push({ name, port })
  }
  return busy
}

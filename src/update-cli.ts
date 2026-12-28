import { resolve } from 'node:path'

import { formatUpdateReport, updateGeneratedProject } from './update.js'

export function updateCli(argv: string[]): number {
  if (argv.includes('-h') || argv.includes('--help')) {
    console.log(`Usage: update-shask [directory]

Update an existing generated Shask project to the image pins and config
the current scaffolder emits. Secrets and unrelated .env keys stay in place.

  directory    Generated project directory. Defaults to the current directory.
  -h, --help   Show this help.
`)
    return 0
  }
  const unknown = argv.find((arg) => arg.startsWith('-'))
  if (unknown) {
    console.error(`Unknown option: ${unknown}`)
    return 1
  }
  const directory = resolve(argv[0] ?? process.cwd())
  try {
    const result = updateGeneratedProject(directory)
    process.stdout.write(formatUpdateReport(result))
    return 0
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    return 1
  }
}

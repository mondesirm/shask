import { PACKAGE_NAME } from './catalog.js'
import { helpText, parseArgs } from './args.js'
import { generateProject } from './generate.js'
import { packageVersion } from './paths.js'
import { defaultFileProbe } from './probe.js'
import { createClackPromptIO, type PromptIO } from './clack-io.js'
import { collectOptions, ScaffoldCancelled, type CollectInput } from './prompts.js'
import { detectPrereqs } from './prereqs.js'
import { renderNextSteps, renderSummary } from './summary.js'
import { hasPublicServices } from './summary.js'
import { initializeGit, installDependencies, startStack } from './tasks.js'
import type { ProjectOptions } from './types.js'

export interface CliDeps {
  io?: PromptIO
  cwd?: string
  isTTY?: boolean
  env?: NodeJS.ProcessEnv
  runGit?: (directory: string) => string
  runInstall?: (directory: string, options: ProjectOptions) => void
  runStart?: (directory: string, options: ProjectOptions) => void
  prereqs?: CollectInput['prereqs']
  probe?: CollectInput['probe']
  isPortFree?: CollectInput['isPortFree']
}

export async function main(argv: string[], deps: CliDeps = {}): Promise<number> {
  let flags
  try {
    flags = parseArgs(argv)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    return 1
  }
  if (flags.help) {
    console.log(helpText())
    return 0
  }
  if (flags.version) {
    console.log(packageVersion())
    return 0
  }

  const io = deps.io ?? createClackPromptIO()
  io.intro(`${PACKAGE_NAME} ${packageVersion()}`)
  try {
    const prereqs = deps.prereqs ?? detectPrereqs()
    const options = await collectOptions({
      flags,
      io,
      cwd: deps.cwd ?? process.cwd(),
      isTTY: deps.isTTY ?? Boolean(process.stdin.isTTY && process.stdout.isTTY),
      prereqs,
      probe: deps.probe ?? defaultFileProbe(),
      isPortFree: deps.isPortFree,
    })
    const spin = io.spinner?.()
    spin?.start('Writing project files')
    const written = generateProject(options)
    spin?.stop(`Wrote ${written.files.length} files`)
    io.note(renderSummary(options), 'Summary')

    const notes: string[] = []
    let failed = false
    if (options.git) {
      try {
        const message = (deps.runGit ?? ((directory: string) => initializeGit(directory, deps.env)))(options.directory)
        notes.push(message)
      } catch (error) {
        failed = true
        notes.push(`git init failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (options.install) {
      try {
        if (deps.runInstall) deps.runInstall(options.directory, options)
        else installDependencies(options.directory, options.packageManager, deps.env)
        notes.push(`Installed dependencies with ${options.packageManager}.`)
      } catch (error) {
        failed = true
        notes.push(`Dependency install failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (options.start) {
      if (!prereqs.docker || !prereqs.compose) {
        failed = true
        notes.push('Docker Compose is not available, so the stack was not started.')
      } else if (!hasPublicServices(options)) {
        notes.push('Nod has no public image, so it was not started. Run npm run prepare:nod, then npm run up.')
      } else {
        try {
          if (deps.runStart) deps.runStart(options.directory, options)
          else startStack(options.directory, options, deps.env)
          notes.push('Started docker compose.')
        } catch (error) {
          failed = true
          notes.push(`docker compose up failed: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    io.outro(renderNextSteps(options, notes))
    return failed ? 1 : 0
  } catch (error) {
    if (error instanceof ScaffoldCancelled) return 0
    const message = error instanceof Error ? error.message : String(error)
    io.log.error(message)
    return 1
  }
}

export { createClackPromptIO }

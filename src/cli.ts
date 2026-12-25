import { renderBanner } from './banner.js'
import { PACKAGE_NAME } from './catalog.js'
import { helpText, helpUsesColor } from './help.js'
import { parseArgs } from './args.js'
import { generateProject } from './generate.js'
import { packageVersion } from './paths.js'
import { defaultFileProbe } from './probe.js'
import { createClackPromptIO, type PromptIO } from './clack-io.js'
import { collectOptions, ScaffoldCancelled, type CollectInput } from './prompts.js'
import { detectPrereqs } from './prereqs.js'
import { renderNextSteps, renderSummary } from './summary.js'
import { hasPublicServices } from './summary.js'
import { initializeGit, installDependencies, setupHermes, setupNod, startNod, startStack } from './tasks.js'
import type { ProjectOptions } from './types.js'

export interface CliDeps {
  io?: PromptIO
  cwd?: string
  isTTY?: boolean
  env?: NodeJS.ProcessEnv
  runGit?: (directory: string) => string
  runInstall?: (directory: string, options: ProjectOptions) => void
  runSetupHermes?: (directory: string, options: ProjectOptions) => void
  runSetupNod?: (directory: string, options: ProjectOptions) => void
  runStart?: (directory: string, options: ProjectOptions) => void
  prereqs?: CollectInput['prereqs']
  probe?: CollectInput['probe']
  isPortFree?: CollectInput['isPortFree']
}

export async function main(argv: string[], deps: CliDeps = {}): Promise<number> {
  const env = deps.env ?? process.env
  let flags
  try {
    flags = parseArgs(argv, env)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    return 1
  }
  if (flags.help) {
    const tty = deps.isTTY ?? Boolean(process.stdout.isTTY)
    console.log(helpText({ color: helpUsesColor({ colorFlag: flags.color, env, isTTY: tty }) }))
    return 0
  }
  if (flags.version) {
    console.log(packageVersion())
    return 0
  }

  const io = deps.io ?? createClackPromptIO()
  const tty = deps.isTTY ?? Boolean(process.stdout.isTTY)
  console.log(renderBanner({ color: helpUsesColor({ colorFlag: flags.color, env, isTTY: tty }) }).trimEnd())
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
      env,
    })
    const spin = io.spinner?.()
    spin?.start('Writing project files')
    const written = generateProject(options)
    spin?.stop(`Wrote ${written.files.length} files`)
    io.note(renderSummary(options), 'Summary')

    const notes: string[] = []
    let failed = false
    let nodReady = false
    if (options.setup && options.harnesses.includes('hermes')) {
      try {
        if (deps.runSetupHermes) deps.runSetupHermes(options.directory, options)
        else setupHermes(options.directory, deps.env)
        notes.push('Installed the Hermes image and checked hermes/config.yaml.')
      } catch (error) {
        failed = true
        notes.push(`Hermes setup failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (options.setup && options.harnesses.includes('nod')) {
      try {
        if (deps.runSetupNod) deps.runSetupNod(options.directory, options)
        else setupNod(options.directory, deps.env)
        nodReady = true
        notes.push('Built the Nod server, browser, and workspace images.')
      } catch (error) {
        failed = true
        notes.push(`Nod setup failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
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
      } else {
        if (hasPublicServices(options)) {
          try {
            if (deps.runStart) deps.runStart(options.directory, options)
            else startStack(options.directory, options, deps.env)
            notes.push('Started docker compose.')
          } catch (error) {
            failed = true
            notes.push(`docker compose up failed: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        if (options.harnesses.includes('nod')) {
          if (!nodReady) {
            notes.push('Nod was not started. Run the Nod setup, then npm run up:nod.')
          } else {
            try {
              if (deps.runStart) deps.runStart(options.directory, options)
              else startNod(options.directory, deps.env)
              notes.push('Started Nod with the nod profile.')
            } catch (error) {
              failed = true
              notes.push(`Nod compose up failed: ${error instanceof Error ? error.message : String(error)}`)
            }
          }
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

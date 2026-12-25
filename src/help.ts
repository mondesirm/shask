import { renderBanner } from './banner.js'
import { CLI_OPTIONS, flagLabel, type CliCategory } from './cli-spec.js'
import { providerEnv, PROVIDERS } from './catalog.js'
import { packageVersion } from './paths.js'

const CATEGORIES: CliCategory[] = ['Project', 'Stack', 'Network', 'Files', 'Info']

export function helpUsesColor(input: {
  colorFlag?: boolean
  env: NodeJS.ProcessEnv
  isTTY: boolean
}): boolean {
  if (input.colorFlag === true) return true
  if (input.colorFlag === false) return false
  if (typeof input.env.NO_COLOR === 'string' && input.env.NO_COLOR !== '') return false
  if (input.env.FORCE_COLOR === '0') return false
  if (input.env.FORCE_COLOR === '1' || input.env.FORCE_COLOR === '2' || input.env.FORCE_COLOR === '3') return true
  return input.isTTY
}

function paint(text: string, code: string, color: boolean): string {
  if (!color || text.length === 0) return text
  return `\u001b[${code}m${text}\u001b[0m`
}

export function helpText(options?: { color?: boolean; version?: string }): string {
  const color = options?.color ?? false
  const version = options?.version ?? packageVersion()
  const labels = CLI_OPTIONS.map((option) => flagLabel(option))
  const width = Math.max(...labels.map((label) => label.length))
  const lines: string[] = []

  lines.push(renderBanner({ color }).trimEnd())
  lines.push('')
  lines.push(paint(`@mondesirm/create-shask ${version}`, '1', color))
  lines.push('')
  lines.push('Scaffold a local Shask stack. npm init @mondesirm/shask and npx @mondesirm/create-shask run this program.')
  lines.push('')
  lines.push(paint('Usage', '1;36', color))
  lines.push('  npm init @mondesirm/shask')
  lines.push('  npm init @mondesirm/shask -- --yes --harness n8n --panel')
  lines.push('  npm create @mondesirm/shask -- -y -H n8n -H hermes')
  lines.push('  npm innit @mondesirm/shask -- --yes --harness n8n')
  lines.push('  npx @mondesirm/create-shask my-project --yes')
  lines.push('')
  lines.push('  npm init, npm create, and npm innit are the same npm command. npm looks up')
  lines.push('  @mondesirm/create-shask. Put flags after -- so npm forwards them.')
  lines.push('  npx @mondesirm/create-shask takes flags directly. npm init @mondesirm/shask -y')
  lines.push('  sets npm\'s own yes; this program treats that as --yes as well. A flag wins')
  lines.push('  over SHASK_*. --yes fills whatever is still unset. A short alias turns a')
  lines.push('  boolean on. Turn it off with the long --no- form.')
  lines.push('')

  for (const category of CATEGORIES) {
    lines.push(paint(category, '1;36', color))
    for (const option of CLI_OPTIONS) {
      if (option.category !== category) continue
      const label = flagLabel(option).padEnd(width)
      const detail = option.env ? `${option.summary}  ${option.env}` : option.summary
      lines.push(`  ${paint(label, '1', color)}  ${detail}`)
    }
    lines.push('')
  }

  lines.push(paint('Provider keys', '1;36', color))
  const keyNames = PROVIDERS.map((provider) => providerEnv(provider.id)).filter((name): name is string => Boolean(name))
  lines.push('  Keys are not flags, so they stay out of shell history. Set ' + keyNames.join(', ') + '.')
  lines.push('  @mondesirm/create-shask copies the ones for the providers you selected into .env.')
  lines.push('  .env.example keeps those values empty.')
  lines.push('  HF_TOKEN is also an env var, not a flag. vLLM copies it into .env for gated Hugging Face models.')
  lines.push('')
  return lines.join('\n')
}

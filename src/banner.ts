export const BANNER_SUBHEADER = 'Self-hosted AI Starter Kit'

/** ANSI Shadow SHASK mark. Same figlet face as the skills TUI, original letters. */
export const BANNER_ART = [
  '███████╗██╗  ██╗ █████╗ ███████╗██╗  ██╗',
  '██╔════╝██║  ██║██╔══██╗██╔════╝██║ ██╔╝',
  '███████╗███████║███████║███████╗█████╔╝',
  '╚════██║██╔══██║██╔══██║╚════██║██╔═██╗',
  '███████║██║  ██║██║  ██║███████║██║  ██╗',
  '╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝',
] as const

const RESET = '\u001b[0m'
const DIM = '\u001b[38;5;102m'
const GRAYS = [
  '\u001b[38;5;250m',
  '\u001b[38;5;248m',
  '\u001b[38;5;245m',
  '\u001b[38;5;243m',
  '\u001b[38;5;240m',
  '\u001b[38;5;238m',
] as const

export function renderBanner(options?: { color?: boolean }): string {
  const color = options?.color ?? false
  const lines: string[] = ['']
  for (const [index, line] of BANNER_ART.entries()) {
    lines.push(color ? `${GRAYS[index]}${line}${RESET}` : line)
  }
  lines.push('')
  lines.push(color ? `${DIM}${BANNER_SUBHEADER}${RESET}` : BANNER_SUBHEADER)
  lines.push('')
  return lines.join('\n')
}

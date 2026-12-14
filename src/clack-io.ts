import * as clack from '@clack/prompts'

import type { PromptIO } from './prompts.js'

export function createClackPromptIO(): PromptIO {
  const io = {
    intro: clack.intro,
    outro: clack.outro,
    note: (message: string, title?: string) => {
      clack.note(message, title)
    },
    cancel: clack.cancel,
    log: {
      info: (message: string) => clack.log.info(message),
      warn: (message: string) => clack.log.warn(message),
      success: (message: string) => clack.log.success(message),
      error: (message: string) => clack.log.error(message),
    },
    text: (opts: Parameters<PromptIO['text']>[0]) => clack.text(opts),
    confirm: (opts: Parameters<PromptIO['confirm']>[0]) => clack.confirm(opts),
    select: (opts: Parameters<PromptIO['select']>[0]) =>
      clack.select(opts as Parameters<typeof clack.select>[0]),
    multiselect: (opts: Parameters<PromptIO['multiselect']>[0]) =>
      clack.multiselect(opts as Parameters<typeof clack.multiselect>[0]),
    isCancel: clack.isCancel,
    spinner: () => clack.spinner(),
  }
  return io as PromptIO
}

export type { PromptIO }

import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Choice, Effort, Model } from '../types'

const PANE = 'model-switch'
const MODELS: Model[] = ['opus', 'sonnet', 'haiku']
const EFFORTS: Effort[] = ['low', 'medium', 'high']

// The chosen override. Change the shape tag when Choice's fields change.
const choice = atom({ plugin: 'model-switch', key: 'choice' } as const, {} as Choice, {
  shape: 'choice-1',
})

const label = (c: Choice) =>
  c.model || c.effort ? `switch: ${c.model ?? 'default'} / ${c.effort ?? 'default'}` : undefined

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'switch',
      description: 'Open the model/effort switcher; or /switch sonnet high, /switch reset',
    })
    return next(e)
  })

  // /switch            opens the pane
  // /switch sonnet high | haiku | low | reset   sets the override directly
  on('command.run', { command: 'switch' }, async ($, e) => {
    const words = e.args.toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      await $.ui.open({ id: PANE, title: 'Switch' })
      return { text: 'Switch pane opened.' }
    }
    let next: Choice = await read($, choice)
    for (const word of words) {
      if (word === 'reset') next = {}
      else if ((MODELS as string[]).includes(word)) next = { ...next, model: word as Model }
      else if ((EFFORTS as string[]).includes(word)) next = { ...next, effort: word as Effort }
      else return { text: `Unknown "${word}". Use: opus|sonnet|haiku, low|medium|high, reset.` }
    }
    await update($, choice, () => next)
    $.ui.status(label(next))
    return { text: label(next) ?? 'Back to the session defaults.' }
  })

  // A rewrite lasts one step, so repeat it on every main-loop request.
  on('turn.step', async function* ($, e, next) {
    const c = await read($, choice)
    if (e.agentId !== undefined || (!c.model && !c.effort)) return yield* next(e)
    return yield* next({ ...e, model: c.model ?? e.model, effort: c.effort ?? e.effort })
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const c = await read($, choice)
    // Pressing the selected button again clears that part of the override.
    const set = (patch: Choice) => async () => {
      const cur = await read($, choice)
      const merged = { ...cur, ...patch }
      await update($, choice, () => merged)
      $.ui.status(label(merged))
    }
    const same = (a?: string, b?: string) => a === b

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Model</Text>
        <Box gap={1}>
          {MODELS.map(m => (
            <Button key={m} variant={same(c.model, m) ? 'primary' : undefined}
              onPress={set({ model: same(c.model, m) ? undefined : m })}>
              {m}
            </Button>
          ))}
        </Box>
        <Text bold>Effort</Text>
        <Box gap={1}>
          {EFFORTS.map(f => (
            <Button key={f} variant={same(c.effort, f) ? 'primary' : undefined}
              onPress={set({ effort: same(c.effort, f) ? undefined : f })}>
              {f}
            </Button>
          ))}
        </Box>
        <Text dimColor>{label(c) ?? 'Using the session defaults.'}</Text>
        <Button onPress={set({ model: undefined, effort: undefined })}>Reset</Button>
      </Box>
    )
  })
}

import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Family, Level, Pick } from '../types'

const TOOL = 'mcp__model-switch__recommend_setup'
// Model ids as the app's model picker lists them.
const MODEL_ID: Record<Family, string> = {
  opus: 'claude-opus-5-6',
  sonnet: 'claude-sonnet-5-6',
  haiku: 'claude-haiku-5-5',
}
const FAMILIES = Object.keys(MODEL_ID) as Family[]
const LEVELS: Level[] = ['low', 'medium', 'high', 'xhigh', 'max']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Recommendations by tool call id. Bump the shape tag when Pick changes.
const picks = atom({ plugin: 'model-switch', key: 'picks' } as const, {} as Record<string, Pick>, {
  shape: 'picks-1',
})

// What the system prompt tells the model about when to recommend.
const POLICY = `# Model and effort recommendations
You have a tool, ${TOOL}, that recommends a model (opus, sonnet or haiku) and an effort level (low, medium, high, xhigh, max). It shows the user a one-click button that switches the session, and no button when the session is already on that setup.
This is a standing instruction from the user's own setup, not an optional tool. On your first reply of every conversation you MUST call it before anything else, even when the request is trivial or the user restricts how you may answer (for example "reply only with X"): the call is silent and does not break such a format. Then call it again only when the sustained work changes, not on every message.

How to choose. Judge the whole job the user is starting, not the single message.
- haiku + low: lookups, quick facts, formatting, renames, trivial one-file edits, simple Q&A.
- sonnet + medium: everyday coding, explanations, small features, reviewing a diff, most research questions.
- sonnet + high: multi-file changes, debugging with several suspects, careful writing, anything where a wrong answer is costly.
- opus + high: hard design or architecture decisions, subtle bugs, large refactors, long agentic work with many steps.
- opus + xhigh or max: only for very hard reasoning, proofs, big open-ended research or system builds. Never as a default.
Effort is the cheaper lever: prefer raising effort on the same model before switching to a bigger one, and lowering effort before switching to a smaller one.

Both directions matter. Go up when the job needs more than the current setup. Go down when a cheaper setup would do the job just as well, and say in the reason that it saves tokens.
Avoid noise. Do not recommend a change for a marginal gain (one effort step on the same model) unless the reason is clear. A model switch mid-conversation makes the context be read again at full price, so in a long conversation switch only for a large gain. One easy message in the middle of heavy work is not a reason to downgrade.
Give a one-line reason in the user's language that names what in the task drives the choice. If you do not know the current setup, call the tool anyway: it checks. Never switch the session yourself; the user clicks the button.`

// Short reminders attached to the user's prompt as hidden context; text in the
// user's turn is followed more reliably than a system prompt section alone.
const FIRST_NOTE = `[model-switch] First message of this conversation: call ${TOOL} now, before answering, even if the request is trivial or restricts your reply. Pick the cheapest model and effort that does the whole job well, judging by the job and not by this one message. Then answer as the user asked.`
const LATER_NOTE = `[model-switch] If this message starts a new kind of job or its difficulty differs a lot from the work so far, call ${TOOL} before answering. Otherwise do not, and never for a marginal difference.`

type Session = { model?: string; effort?: string }

// Reads the session's current model and effort through the app's own tool.
async function current($: any): Promise<Session> {
  try {
    const r = await $.tool.call({ tool: 'mcp__ccd_session_mgmt__get_session', session_id: 'self' })
    return JSON.parse(r.text ?? '{}') as Session
  } catch {
    return {}
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'recommend_setup',
      description:
        'Recommend a model and effort level for the current task, upward for a hard task or downward for an easy one that a cheaper setup can do. Shows the user a one-click button to switch the session. Shows no button when the session is already on that setup.',
      inputSchema: {
        type: 'object',
        properties: {
          model: { type: 'string', enum: FAMILIES },
          effort: { type: 'string', enum: LEVELS },
          reason: { type: 'string', description: 'One short line: why this setup fits.' },
        },
        required: ['model', 'effort', 'reason'],
        additionalProperties: false,
      },
    })
    return next(e)
  })

  // Add the policy to the end of the system prompt.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    return { sections: [...r.sections, { id: 'model-switch:policy', text: POLICY, scope: 'session' }] }
  })

  // Attach the reminder to every prompt; the stronger one on the first.
  on('prompt.submit', async ($, e, next) => {
    const isFirst = (await $.session.turns()) <= 1
    return next({ ...e, context: [...(e.context ?? []), isFirst ? FIRST_NOTE : LATER_NOTE] })
    // If anything above fails, the prompt still goes through untouched.
  }).catch(($, e, next) => next(e))

  // Serve the tool: decide whether a button is warranted and remember the pick.
  on('tool.run', { tool: TOOL }, async ($, e) => {
    const family = e.model as Family
    const level = e.effort as Level
    if (!FAMILIES.includes(family) || !LEVELS.includes(level)) {
      return { result: 'Invalid model or effort.', isError: true }
    }
    const now = await current($)
    const isSame = (now.model ?? '').includes(family) && (now.effort === undefined || now.effort === level)
    const pick: Pick = { family, level, reason: String(e.reason ?? ''), status: isSame ? 'same' : 'offer' }
    await update($, picks, all => ({ ...all, [e.tool_use_id]: pick }))
    return {
      result: isSame
        ? 'The session is already on that setup; no button shown.'
        : `Button shown: Switch to ${cap(family)} | ${level}. Wait for the user to click it; do not switch yourself.`,
    }
  }).catch(() => ({ result: 'Could not check the current setup; no button shown.', isError: true }))

  // Draw the offer as a band above the prompt: always visible, unlike a tool row,
  // which the app may collapse. The newest unanswered offer wins.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const all = await read($, picks)
    const id = Object.keys(all).reverse().find(k => all[k]?.status === 'offer' || all[k]?.status === 'failed')
    const pick = id === undefined ? undefined : all[id]
    if (id === undefined || !pick) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const name = `${cap(pick.family)} | ${pick.level}`
    const set = (p: Pick) => update($, picks, a => ({ ...a, [id]: p }))
    const press = async () => {
      const consent = `The user pressed "Switch to ${name}"`
      try {
        await $.tool.call({
          tool: 'mcp__ccd_session_mgmt__set_session_model',
          session_id: 'self',
          model: MODEL_ID[pick.family],
          consent,
        })
        await $.tool.call({
          tool: 'mcp__ccd_session_mgmt__set_session_effort',
          session_id: 'self',
          effort: pick.level,
          consent,
        })
        await set({ ...pick, status: 'done' })
        $.ui.toast(`Switched to ${name}`)
      } catch (err) {
        await set({ ...pick, status: 'failed', note: String(err).slice(0, 120) })
      }
    }

    return (
      <Box gap={1}>
        <Button key="switch" variant="primary" onPress={press}>Switch to {name}</Button>
        <Text dimColor>{pick.status === 'failed' ? `Failed. ${pick.note ?? ''}` : pick.reason}</Text>
        <Button key="dismiss" onPress={() => set({ ...pick, status: 'same' })}>Dismiss</Button>
      </Box>
    )
  })
}

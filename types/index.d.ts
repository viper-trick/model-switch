export type Family = 'opus' | 'sonnet' | 'haiku'
export type Level = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

// One recommendation the model made, keyed by the tool call that carried it.
export type Pick = {
  family: Family
  level: Level
  reason: string
  // offer: button shown; done/failed: after a press; same: already on this setup
  status: 'offer' | 'done' | 'failed' | 'same'
  note?: string
}

declare module 'claude-code' {
  interface PluginState {
    'model-switch': { picks: Shaped<Record<string, Pick>> }
  }
}

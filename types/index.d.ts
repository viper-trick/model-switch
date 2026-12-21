export type Model = 'opus' | 'sonnet' | 'haiku'
export type Effort = 'low' | 'medium' | 'high'
// undefined means "keep the session's own value"
export type Choice = { model?: Model; effort?: Effort }

declare module 'claude-code' {
  interface PluginState {
    'model-switch': { choice: Shaped<Choice> }
  }
}

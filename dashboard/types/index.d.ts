// One line of the to-do file that is a checklist item.
export type Todo = { line: number; isDone: boolean; text: string }

declare module 'claude-code' {
  interface PluginState {
    dashboard: { rev: number }
  }
}

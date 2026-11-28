// How one turn's prompt was judged, and whether its requests were rerouted.
export type Verdict = { isEasy: boolean; why: string; isRouted?: boolean }

declare module 'claude-code' {
  interface PluginState {
    'model-saver': { isOn: boolean }
  }
}

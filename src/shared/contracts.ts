/**
 * 定义进程间共享的数据类型、请求和事件契约。
 */
export type Settings = {
  theme: 'system' | 'light' | 'dark'
  compact: boolean
  tray: boolean
  shortcut: boolean
}
export type Info = {
  electron: string
  node: string
  chrome: string
  platform: string
  arch: string
  version: string
  env: string
  dark: boolean
  shortcut: boolean
  settings: Settings
}
export type Task = {
  id: string
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'error'
  progress: number
}
export type Update = {
  status:
    | 'idle'
    | 'disabled'
    | 'checking'
    | 'latest'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'cancelled'
    | 'installing'
    | 'error'
  version?: string
  notes?: string
  percent?: number
  speed?: number
  received?: number
  total?: number
  message?: string
}
export type RecordLine = { time: string; level: 'info' | 'warn' | 'error'; text: string }
export type Requests = {
  'system:info': () => Info
  'system:file': () => { name: string; text: string } | null
  'system:copy': (text: string) => void
  'system:paste': () => string
  'system:site': () => void
  'system:logs': () => void
  'settings:set': (settings: Settings) => Info
  'counter:get': () => number
  'counter:increment': () => number
  'counter:decrement': () => number
  'counter:reset': () => number
  'window:hide': () => void
  'window:new': () => void
  'ipc:echo': (text: string) => string
  'logs:list': () => RecordLine[]
  'task:start': (fail?: boolean) => string
  'task:cancel': (id: string) => void
  'task:state': () => Task
  'update:check': () => void
  'update:download': () => void
  'update:cancel': () => void
  'update:install': () => void
  'update:state': () => Update
}
export type Events = {
  'counter:changed': number
  'system:changed': Info
  'task:changed': Task
  'update:changed': Update
  log: RecordLine
  navigate: 'update'
  warning: string
}
export type Reply<T> = { ok: true; value: T } | { ok: false; code: string; message: string }

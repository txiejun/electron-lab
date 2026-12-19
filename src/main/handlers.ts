/**
 * 将 IPC 请求通道映射到桌面服务，校验和错误处理由 IPC 层统一完成。
 */
import { clipboard, shell } from 'electron'
import { dirname } from 'node:path'
import { readFileDialog } from './services/system'
import type { Handlers } from './ipc'
import type { AppLogger } from './services/logger'
import type { createPreferences } from './services/preferences'
import type { createCounter } from './services/counter'
import type { windowFactory } from './windows'
import type { tasks } from './services/task'
import type { updates } from './services/updater'

interface Services {
  log: AppLogger
  preferences: ReturnType<typeof createPreferences>
  counter: ReturnType<typeof createCounter>
  desktop: ReturnType<typeof windowFactory>
  task: ReturnType<typeof tasks>
  update: ReturnType<typeof updates>
}

export function createHandlers({
  log,
  preferences,
  counter,
  desktop,
  task,
  update
}: Services): Handlers {
  return {
    'system:info': preferences.info,
    'system:file': readFileDialog,
    'system:copy': (text) => clipboard.writeText(text),
    'system:paste': async () => (await clipboard.readText()).slice(0, 4096),
    'system:logs': async () => {
      if (await shell.openPath(dirname(log.file()))) throw Error()
    },
    'system:site': () => shell.openExternal('https://www.electronjs.org/'),
    'settings:set': preferences.save,
    'counter:get': counter.get,
    'counter:increment': () => counter.change(1),
    'counter:decrement': () => counter.change(-1),
    'counter:reset': () => counter.change(0),
    'window:new': desktop.openNew,
    'window:hide': desktop.hide,
    'logs:list': () => [...log.lines],
    'ipc:echo': (s) => s,
    'task:start': task.start,
    'task:cancel': task.cancel,
    'task:state': task.state,
    'update:check': update.check,
    'update:download': update.download,
    'update:install': update.install,
    'update:cancel': update.cancel,
    'update:state': update.state
  }
}

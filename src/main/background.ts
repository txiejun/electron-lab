/**
 * 连接后台任务、更新状态与窗口广播，管理自动检查更新的定时器。
 */
import { app, type BrowserWindow } from 'electron'
import updater from 'electron-updater'
import { tasks } from './services/task'
import { updates } from './services/updater'
import type { Emit } from './windows'
import type { AppLogger } from './services/logger'

export function startTasks(emit: Emit, log: AppLogger) {
  return tasks((t) => {
    emit('task:changed', t)
    if (t.status !== 'running' || !t.progress) log.write('任务 ' + t.status)
  })
}

export function startUpdates(
  env: string,
  emit: Emit,
  log: AppLogger,
  installing: (on: boolean) => void
) {
  let lastUpdate = ''
  return updates(
    updater.autoUpdater,
    env,
    (u) => {
      emit('update:changed', u)
      if (u.status !== lastUpdate) {
        lastUpdate = u.status
        log.write('更新 ' + u.status, u.status === 'error' ? 'error' : 'info')
      }
    },
    installing
  )
}

export function scheduleUpdates(main: BrowserWindow, update: ReturnType<typeof updates>) {
  const check = () => {
    if (['idle', 'latest', 'error'].includes(update.state().status)) void update.check()
  }
  let timer: NodeJS.Timeout, interval: NodeJS.Timeout
  main.webContents.once('did-finish-load', () => {
    if (app.isPackaged) {
      timer = setTimeout(check, 10000)
      interval = setInterval(check, 21600000)
    }
  })
  return () => {
    clearTimeout(timer)
    clearInterval(interval)
  }
}

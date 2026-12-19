/**
 * 区分正常退出、系统关机和安装更新，统一管理应用退出事件。
 */
import { app, powerMonitor } from 'electron'
import type { Exit } from './services/policy'

export function createLifecycle() {
  let exit: Exit = 'running'
  const shutdown = () => {
    exit = 'system-shutdown'
  }
  function quit() {
    exit = 'quitting'
    app.quit()
  }
  function installing(on: boolean) {
    exit = on ? 'installing-update' : 'running'
  }
  function bind(show: () => void, cleanup: () => void) {
    app.on('activate', show)
    app.on('second-instance', show)
    app.on('before-quit', () => {
      if (exit === 'running') exit = 'quitting'
    })
    if (process.platform !== 'win32') powerMonitor.on('shutdown', shutdown)
    app.once('will-quit', cleanup)
  }
  return { exitState: () => exit, shutdown, quit, installing, bind }
}

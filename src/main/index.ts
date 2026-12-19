/**
 * 主进程启动入口，按 Electron 生命周期依次初始化应用和桌面服务。
 */
import { app, globalShortcut } from 'electron'
import { configureProfile } from './profile'
import { declareScheme, registerProtocol } from './protocol'
import { createLifecycle } from './lifecycle'
import { restoreState } from './services/store'
import { createWindowRegistry, windowFactory } from './windows'
import { startLogging } from './services/logger'
import { startTasks, startUpdates, scheduleUpdates } from './background'
import { createPreferences } from './services/preferences'
import { createCounter } from './services/counter'
import { createHandlers } from './handlers'
import { registerIpc } from './ipc'
import { createTray } from './tray'

async function main() {
  // 1. 先确定用户目录，确保同一环境的实例共用一把锁。
  const { name, env, entry } = configureProfile()
  declareScheme()
  if (!app.requestSingleInstanceLock()) return app.quit()

  // 2. 默认会话就绪后，安装资源处理器和权限策略。
  await app.whenReady()
  registerProtocol()

  // 3. 恢复配置，建立窗口广播和日志通道。
  const state = restoreState()
  const { windows, emit } = createWindowRegistry(entry)
  const log = startLogging(emit, state.previous)
  state.store.set('version', app.getVersion())

  // 4. 安装更新时需要绕过关闭到托盘的逻辑。
  const lifecycle = createLifecycle()
  const task = startTasks(emit, log)
  const update = startUpdates(env, emit, log, lifecycle.installing)

  // 5. 准备窗口操作，关闭时读取最新设置。
  const desktop = windowFactory({
    entry,
    windows,
    log,
    loadBounds: () => state.store.get('bounds'),
    saveBounds: (bounds) => state.store.set('bounds', bounds),
    exitState: lifecycle.exitState,
    closeToTray: () => state.prefs.tray,
    shutdown: lifecycle.shutdown,
    quit: lifecycle.quit
  })
  const preferences = createPreferences(env, state, emit, log, desktop.toggle)
  const counter = createCounter(state, emit, log, (count) => tray.refresh(count))

  // 6. 页面加载前注册请求处理器，托盘和页面共用计数服务。
  const handlers = createHandlers({ log, preferences, counter, desktop, task, update })
  registerIpc({ entry, name, windows, log, show: desktop.show }, handlers)
  const tray = createTray(name, {
    show: desktop.show,
    hide: desktop.hide,
    toggle: desktop.toggle,
    change: counter.change,
    checkUpdates: () => {
      desktop.showUpdates()
      void update.check()
    },
    quit: lifecycle.quit
  })
  tray.refresh(counter.get())

  // 7. 先应用主题，再创建主窗口，避免首帧背景色不一致。
  preferences.apply()
  const mainWindow = desktop.openMain()
  const stopUpdates = scheduleUpdates(mainWindow, update)

  // 8. 绑定唤醒、关机和退出清理逻辑。
  lifecycle.bind(desktop.show, () => {
    stopUpdates()
    globalShortcut.unregisterAll()
    task.cancel()
    tray.destroy()
    log.write('退出 ' + lifecycle.exitState())
  })
}

main().catch((error) => {
  console.error(error)
  app.exit(1)
})

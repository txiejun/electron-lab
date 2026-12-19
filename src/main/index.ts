/**
 * 主进程启动入口，按 Electron 生命周期依次初始化应用和桌面服务。
 */
import { app, globalShortcut } from 'electron'
import { configureProfile } from './profile'
import { declareScheme, registerProtocol } from './protocol'
import { createLifecycle } from './lifecycle'
import { restoreState } from './services/store'
import { createWindowRegistry, windowFactory } from './windows'
import { startLogging, type AppLogger } from './services/logger'
import { startTasks, startUpdates, scheduleUpdates } from './background'
import { createPreferences } from './services/preferences'
import { createCounter } from './services/counter'
import { createHandlers } from './handlers'
import { registerIpc } from './ipc'
import { createTray } from './tray'

async function main() {
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started) + ' ms'
  let stage = '1/8 初始化应用环境'
  let startupLog: AppLogger | undefined
  function begin(next: string) {
    stage = next
    startupLog?.write(`[启动] ${stage} · +${elapsed()}`)
  }

  try {
    // 1. 先确定用户目录，确保同一环境的实例共用一把锁。
    const { name, env, entry } = configureProfile()
    declareScheme()
    if (!app.requestSingleInstanceLock()) {
      console.info('[启动] 已有实例运行，退出当前实例')
      return app.quit()
    }

    // 确定用户目录并取得锁后再写日志，避免多个实例同时轮转日志文件。
    const { windows, emit } = createWindowRegistry(entry)
    const log = startLogging(emit)
    startupLog = log
    begin(
      `1/8 ${name} v${app.getVersion()} · ${env} · Electron ${process.versions.electron} · ${process.platform}/${process.arch}`
    )

    begin('2/8 等待 Electron 就绪并注册资源协议')
    await app.whenReady()
    registerProtocol()

    begin('3/8 恢复本地配置')
    const state = restoreState()
    if (state.previous && state.previous !== app.getVersion())
      log.write(`版本变更 ${state.previous} → ${app.getVersion()}`)
    state.store.set('version', app.getVersion())

    begin('4/8 初始化后台任务和更新服务')
    const lifecycle = createLifecycle()
    const task = startTasks(emit, log)
    const update = startUpdates(env, emit, log, lifecycle.installing)

    begin('5/8 准备窗口、偏好设置和计数服务')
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

    begin('6/8 注册 IPC 并创建托盘')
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

    begin('7/8 应用偏好设置并打开主窗口')
    preferences.apply()
    const mainWindow = desktop.openMain()
    mainWindow.webContents.once('did-finish-load', () => {
      log.write(`[启动] 主窗口页面加载完成 · +${elapsed()}`)
    })
    const stopUpdates = scheduleUpdates(mainWindow, update)

    begin('8/8 绑定应用生命周期事件')
    lifecycle.bind(desktop.show, () => {
      stopUpdates()
      globalShortcut.unregisterAll()
      task.cancel()
      tray.destroy()
      log.write('退出 ' + lifecycle.exitState())
    })
    log.write(`[启动] 主进程初始化完成 · +${elapsed()}`)
  } catch (error) {
    // 异常原文可能包含本地路径或用户数据，仅记录阶段和异常类别。
    const kind =
      error instanceof TypeError ? 'TypeError' : error instanceof SyntaxError ? 'SyntaxError' : 'Error'
    const message = `[启动] 失败 · ${stage} · ${kind} · +${elapsed()}`
    try {
      if (startupLog) startupLog.write(message, 'error')
      else console.error(message)
    } finally {
      app.exit(1)
    }
  }
}

void main()

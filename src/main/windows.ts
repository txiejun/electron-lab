/**
 * 创建受限窗口，处理位置恢复、关闭到托盘和渲染进程崩溃。
 */
import { BrowserWindow, dialog, nativeTheme, screen } from 'electron'
import { join } from 'node:path'
import { trusted, shouldHide, type Exit } from './services/policy'
import type { Events } from '../shared/contracts'
import type { logger } from './services/logger'

// 广播前重新核对窗口和当前页面，避免把事件发往已离开的页面。
export function createWindowRegistry(entry: string) {
  const windows = new Set<BrowserWindow>()
  function emit<K extends keyof Events>(key: K, value: Events[K]) {
    for (const w of windows)
      if (
        !w.isDestroyed() &&
        !w.webContents.isDestroyed() &&
        w.webContents.getURL() &&
        trusted(w.webContents.getURL(), entry)
      )
        w.webContents.send(key, value)
  }
  return { windows, emit }
}
export type Emit = ReturnType<typeof createWindowRegistry>['emit']

interface WindowOptions {
  entry: string
  windows: Set<BrowserWindow>
  log: ReturnType<typeof logger>
  loadBounds: () => Electron.Rectangle | undefined
  saveBounds: (bounds: Electron.Rectangle) => void
  exitState: () => Exit
  closeToTray: () => boolean
  shutdown: () => void
  quit: () => void
}
export function windowFactory(options: WindowOptions) {
  const { entry, windows, log, quit, exitState } = options
  let main: BrowserWindow | undefined
  function show() {
    if (!main || main.isDestroyed()) return
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
  }
  function toggle() {
    if (main?.isVisible() && !main.isMinimized()) main.hide()
    else show()
  }

  function create(primary = false) {
    const bounds = primary ? options.loadBounds() : undefined
    // 显示器布局可能已变化，将旧坐标限制在当前工作区内。
    const display = (bounds ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay()).workArea
    const width = Math.min(display.width, bounds?.width ?? 1100),
      height = Math.min(display.height, bounds?.height ?? 742)
    const pos = bounds
      ? {
          x: Math.max(display.x, Math.min(display.x + display.width - width, bounds.x)),
          y: Math.max(display.y, Math.min(display.y + display.height - height, bounds.y))
        }
      : {}
    const w = new BrowserWindow({
      width,
      height,
      ...pos,
      minWidth: 820,
      minHeight: 580,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#14171e' : '#f6f8fc',
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/index.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true
      }
    })
    windows.add(w)
    // closed 触发时原生窗口已销毁，提前保存编号。
    const label = (primary ? '主窗口' : '辅助窗口') + ' #' + w.id
    log.write(label + ' 创建')
    w.on('show', () => log.write(label + ' show · 显示'))
    w.on('hide', () => log.write(label + ' hide · 隐藏'))
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e, url) => {
      if (!trusted(url, entry)) e.preventDefault()
    })
    w.once('ready-to-show', () => w.show())
    w.on('query-session-end', () => {
      options.shutdown()
    })
    w.on('close', (event) => {
      log.write(label + ' close · 请求关闭')
      if (!primary) return
      options.saveBounds(w.getNormalBounds())
      if (shouldHide(exitState(), options.closeToTray())) {
        event.preventDefault()
        log.write(label + ' 保留窗口并隐藏至托盘')
        w.hide()
      } else if (exitState() === 'running') {
        event.preventDefault()
        quit()
      }
    })
    w.on('closed', () => {
      windows.delete(w)
      log.write(label + ' closed · 已销毁')
    })
    let failures = 0
    w.webContents.on('render-process-gone', async (_e, details) => {
      log.write('渲染进程退出 ' + details.reason, 'error')
      if (exitState() !== 'running' || w.isDestroyed()) return
      if (++failures <= 2) {
        const res = await dialog.showMessageBox(w, {
          message: '页面已停止运行',
          buttons: ['重新加载', '退出应用']
        })
        if (!res.response && !w.isDestroyed()) {
          w.reload()
          return
        }
      }
      quit()
    })
    void w.loadURL(entry)
    return w
  }

  return {
    openMain() {
      main = create(true)
      return main
    },
    openNew() {
      create()
    },
    show,
    toggle,
    hide: () => main?.hide(),
    showUpdates() {
      show()
      main?.webContents.send('navigate', 'update')
    }
  }
}

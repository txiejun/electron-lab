// Bootstrap Electron and coordinate windows, desktop services and IPC.
import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  globalShortcut,
  clipboard,
  Notification,
  screen,
  shell,
  ipcMain,
  dialog,
  nativeTheme,
  protocol,
  session,
  powerMonitor,
  nativeImage
} from 'electron'
import Store from 'electron-store'
import updater from 'electron-updater'
import { readFile } from 'node:fs/promises'
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { tasks } from './services/task'
import { updates } from './services/updater'
import { logger } from './services/logger'
import { readFileDialog } from './services/system'
import { settings, schemas, notify, resource, trusted, shouldHide, type Exit } from './services/policy'
import type { Events, Requests, Info, Settings } from '../shared/contracts'

const meta = JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'))
const env: string = app.isPackaged ? meta.channel : 'dev'
const name: string = app.isPackaged
  ? meta.productName
  : process.env.ELECTRON_TEST
    ? 'Electron Lab E2E'
    : 'Electron Lab Dev'
app.setName(name)
// Keep existing profiles in place so settings and the single-instance lock survive the rename.
const dataRoot = app.getPath('appData')
const legacy = join(dataRoot, name.replace('Electron Lab', 'ElectronHello').replace(/ (Beta|Test)$/, '$1'))
const profile = join(dataRoot, name)
app.setPath('userData', !existsSync(profile) && existsSync(legacy) ? legacy : profile)
app.setPath('sessionData', app.getPath('userData'))
app.setAppUserModelId(meta.applicationId || 'com.example.electronhello.dev')
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
])
const entry =
  !app.isPackaged && process.env.ELECTRON_RENDERER_URL
    ? new URL(process.env.ELECTRON_RENDERER_URL).href
    : 'app://desktop/'
if (!app.requestSingleInstanceLock()) app.quit()
else
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })

function start() {
  protocol.handle('app', async (req) => {
    const path = resource(req.url)
    if (!path) return new Response(null, { status: 403 })
    const nonce = randomBytes(20).toString('base64')
    const mime: Record<string, string> = {
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.html': 'text/html',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.woff2': 'font/woff2'
    }
    const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'`
    try {
      const data = await readFile(join(import.meta.dirname, '../renderer', path))
      return new Response(
        path === 'index.html' ? data.toString().replace('CSP_NONCE', nonce) : new Uint8Array(data),
        { headers: { 'Content-Type': mime[extname(path)], 'Content-Security-Policy': csp } }
      )
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  const store = new Store<{
    counter: number
    settings: Settings
    bounds: Electron.Rectangle
    version: string
  }>()
  const previous = store.get('version')
  // Keep the pre-upgrade configuration before writing a new schema or version.
  if (previous && previous !== app.getVersion()) copyFileSync(store.path, store.path + '.previous')
  const defaults: Settings = { theme: 'system', tray: true, compact: false, shortcut: true }
  const saved = settings.safeParse({ ...defaults, ...store.get('settings') })
  let prefs: Settings = saved.success ? saved.data : defaults
  let count = Number.isSafeInteger(store.get('counter')) ? store.get('counter') : 0
  let exit: Exit = 'running'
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
  const log = logger((line) => emit('log', line))
  log.write(
    previous && previous !== app.getVersion()
      ? `版本变更 ${previous} → ${app.getVersion()}`
      : '启动 ' + app.getVersion()
  )
  store.set('version', app.getVersion())
  process.on('unhandledRejection', () => log.write('未处理的异步异常', 'error'))
  process.on('uncaughtExceptionMonitor', () => log.write('未捕获的异常', 'error'))
  const task = tasks((t) => {
    emit('task:changed', t)
    if (t.status !== 'running' || !t.progress) log.write('任务 ' + t.status)
  })
  let lastUpdate = ''
  const update = updates(
    updater.autoUpdater,
    env,
    (u) => {
      emit('update:changed', u)
      if (u.status !== lastUpdate) {
        lastUpdate = u.status
        log.write('更新 ' + u.status, u.status === 'error' ? 'error' : 'info')
      }
    },
    (on) => {
      exit = on ? 'installing-update' : 'running'
    }
  )
  function show() {
    if (main.isDestroyed()) return
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
  }
  function toggle() {
    if (main.isVisible() && !main.isMinimized()) main.hide()
    else show()
  }
  const key = 'CommandOrControl+Shift+H'
  function info(): Info {
    return {
      electron: process.versions.electron!,
      node: process.versions.node,
      chrome: process.versions.chrome!,
      arch: process.arch,
      platform: process.platform,
      version: app.getVersion(),
      env,
      dark: nativeTheme.shouldUseDarkColors,
      settings: prefs,
      shortcut: globalShortcut.isRegistered(key)
    }
  }
  function apply() {
    nativeTheme.themeSource = prefs.theme
    if (prefs.shortcut && !globalShortcut.isRegistered(key)) {
      try {
        if (!globalShortcut.register(key, toggle)) log.write('快捷键冲突', 'warn')
      } catch {
        log.write('快捷键不可用', 'warn')
      }
    } else if (!prefs.shortcut) globalShortcut.unregister(key)
    emit('system:changed', info())
    return info()
  }
  nativeTheme.on('updated', () => emit('system:changed', info()))
  function create(primary = false) {
    const bounds = primary ? store.get('bounds') : undefined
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
    // Capture the ID before closed, when the native window is no longer available.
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
      exit = 'system-shutdown'
    })
    w.on('close', (event) => {
      log.write(label + ' close · 请求关闭')
      if (!primary) return
      store.set('bounds', w.getNormalBounds())
      if (shouldHide(exit, prefs.tray)) {
        event.preventDefault()
        log.write(label + ' 保留窗口并隐藏至托盘')
        w.hide()
      } else if (exit === 'running') {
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
      if (exit !== 'running' || w.isDestroyed()) return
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
  function quit() {
    exit = 'quitting'
    app.quit()
  }
  function change(delta: number) {
    const next = delta === 0 ? 0 : count + delta
    store.set('counter', next)
    count = next
    menu()
    emit('counter:changed', count)
    log.write('Main → Renderer   counter:changed')
    return count
  }
  function menu() {
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '显示主窗口', click: show },
        { label: '隐藏主窗口', click: () => main.hide() },
        { type: 'separator' },
        { label: '当前计数  ' + count, enabled: false },
        { label: '计数 +1', click: () => change(1) },
        { label: '重置计数', click: () => change(0) },
        { type: 'separator' },
        {
          label: '检查更新',
          click: () => {
            show()
            main.webContents.send('navigate', 'update')
            void update.check()
          }
        },
        { label: '关于应用', click: () => app.showAboutPanel() },
        { label: '退出应用', click: quit }
      ])
    )
  }
  const handlers: {
    [K in keyof Requests]: (
      ...args: Parameters<Requests[K]>
    ) => ReturnType<Requests[K]> | Promise<ReturnType<Requests[K]>>
  } = {
    'system:info': info,
    'system:file': readFileDialog,
    'system:copy': (text) => clipboard.writeText(text),
    'system:paste': async () => (await clipboard.readText()).slice(0, 4096),
    'system:logs': async () => {
      if (await shell.openPath(dirname(log.file()))) throw Error()
    },
    'system:site': () => shell.openExternal('https://www.electronjs.org/'),
    'settings:set': (value) => {
      store.set('settings', value)
      prefs = value
      return apply()
    },
    'counter:get': () => count,
    'counter:increment': () => change(1),
    'counter:decrement': () => change(-1),
    'counter:reset': () => change(0),
    'window:new': () => {
      create()
    },
    'window:hide': () => main.hide(),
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
  function allowed(e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
    const frame = e.senderFrame
    return (
      !!frame &&
      frame === e.sender.mainFrame &&
      [...windows].some((w) => w.webContents === e.sender) &&
      trusted(frame.url, entry)
    )
  }
  for (const channel of Object.keys(handlers) as (keyof Requests)[]) {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (e, ...args) => {
      if (!allowed(e) || !schemas[channel].safeParse(args).success) {
        log.write('拒绝请求 ' + channel, 'warn')
        return { ok: false, code: 'INVALID', message: '请求来源或参数无效' }
      }
      const start = performance.now()
      try {
        const value = await Reflect.apply(handlers[channel], null, args)
        if (channel !== 'logs:list')
          log.write(`Renderer → Main   ${channel}   ${Math.round(performance.now() - start)} ms`)
        return { ok: true, value }
      } catch {
        log.write('调用失败 ' + channel, 'error')
        return {
          ok: false,
          code: 'FAILED',
          message:
            channel === 'system:file'
              ? '请选取 2 MiB 以内的 UTF-8 文本文件'
              : '操作失败，请检查系统权限或运行日志'
        }
      }
    })
  }
  const mac = process.platform === 'darwin'
  ipcMain.on('system:notify', (event, text) => {
    if (!allowed(event)) return
    const warn = (message: string) => {
      log.write('system:notify · ' + message, 'warn')
      if (!event.sender.isDestroyed() && allowed(event)) event.reply('warning', message)
    }
    const body = notify.safeParse(text)
    if (!body.success) return warn('通知内容应为 1 至 240 个字符')
    if (!Notification.isSupported()) return warn('系统不支持通知')
    const failed = () =>
      warn(
        mac
          ? '通知发送失败，请在「系统设置 → 通知」中允许 ' + name + ' 发送通知'
          : '通知发送失败，请检查系统通知权限'
      )
    try {
      const n = new Notification({ title: 'Electron Lab', body: body.data })
      n.once('click', show)
      n.once('failed', failed)
      n.once('show', () => log.write('system:notify · 系统已接收通知'))
      n.show()
      log.write('Renderer → Main   system:notify')
    } catch {
      failed()
    }
  })
  const icon = nativeImage.createFromPath(
    join(
      app.isPackaged ? process.resourcesPath : app.getAppPath() + '/resources',
      'tray',
      mac ? 'trayTemplate.png' : 'tray.png'
    )
  )
  if (mac) icon.setTemplateImage(true)
  const tray = new Tray(icon)
  tray.setToolTip(name)
  menu()
  if (!mac) tray.on('click', toggle)
  apply()
  const main = create(true)
  app.on('activate', show)
  app.on('second-instance', show)
  app.on('before-quit', () => {
    if (exit === 'running') exit = 'quitting'
  })
  if (process.platform !== 'win32')
    powerMonitor.on('shutdown', () => {
      exit = 'system-shutdown'
    })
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
  app.on('will-quit', () => {
    clearTimeout(timer)
    clearInterval(interval)
    globalShortcut.unregisterAll()
    task.cancel()
    tray.destroy()
    log.write('退出 ' + exit)
  })
}
